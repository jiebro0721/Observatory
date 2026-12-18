import assert from 'node:assert/strict'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { Catalog } from '../server/catalog.js'
import { consumeCitations } from '../server/citations.js'
import { imageRef } from '../server/attachment-ref.js'
import { attachmentDigest } from '../server/materials.js'
import { fixture, message } from './observatory-host.js'

const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
const file = (text='Original') => ({name:'原文.txt',mime:'text/plain',data:Buffer.from(text).toString('base64')})
const item = {type:'document',file:file(),image}
const count = db => db.prepare('SELECT count(*) AS n FROM attachments').get().n

function inspect(path, fn) {
  const db = new DatabaseSync(path, {readOnly:true})
  try { return fn(db) } finally { db.close() }
}

test('1 MB 只存一次，批量标注、历史和回收站只带摘要，整库备份独立恢复', t => {
  const {desk, edit} = fixture(t), root = desk.catalog.root
  const {id} = desk.create({title:'测试'}), source = file(Buffer.alloc(1_000_000, 42))
  const saved = edit(id,'materials.save',{item:{type:'document',file:source}})
  const {id:key, file:{blob}} = saved.records[0]
  assert.match(blob,/^[a-f0-9]{64}$/)
  const mirror = join(root,'projects',id,'project.json')
  const size = statSync(mirror).size
  for (const tag of ['一','二','三']) edit(id,'materials.batch',{operation:'tag',ids:[key],tag})
  const view = desk.action({action:'view',project:id})
  assert.ok(JSON.stringify(view).length < 16000)
  assert.ok(size < 6000 && statSync(mirror).size - size < 3000)
  const record = JSON.parse(readFileSync(mirror)).records[0]
  assert.equal(record.history.length,3)
  for (const r of [record,...record.history]) assert.deepEqual(r.file,{name:source.name,mime:source.mime,blob})
  edit(id,'materials.batch',{operation:'delete',ids:[key]})
  assert.equal(desk.get(id).trash[0].file.blob,blob)
  const {path} = desk.action({action:'backup'})
  assert.equal(inspect(path,count),1)
  const fresh = join(root,'restore')
  mkdirSync(fresh)
  copyFileSync(path,join(fresh,'catalog.sqlite'))
  const db = new Catalog(fresh)
  try {
    assert.equal(db.get(id).trash[0].history[1].file.blob,blob)
    assert.ok(db.attachment(id,blob) === source.data)
  } finally { db.close() }
  edit(id,'materials.batch',{operation:'restore',ids:[key]})
  assert.ok(desk.action({action:'attachment',project:id,blob}) === source.data)
})

test('文档与内嵌图片仅按已授权的整条、字段或单条工具读取展开，其他字段不外带', async t => {
  const {desk,edit,session} = fixture(t), chat = session('甲')
  const {project} = await chat.queue('new 资料测试')
  const [record] = edit(project,'materials.save',{item}).records
  const {id:recordId,version} = record
  assert.ok(imageRef(record.image))
  const list = await chat.call('read')
  assert.ok(!('file' in list.records[0]) && !('image' in list.records[0]))
  const {records:[full]} = await chat.call('read',{record:recordId})
  assert.deepEqual(full.file,item.file)
  assert.equal(full.image,image)
  const tokens = desk.action({action:'citations',project,sessionId:chat.id,
    refs:[undefined,'title','image','file'].map(field=>({recordId,version,widgetId:'library',field}))})
  assert.doesNotMatch(JSON.stringify(tokens),/ob-image|base64/)
  const values = consumeCitations(desk,chat.id,message(tokens.map(({text})=>'> '+text).join('\n'))).map(q=>q.value)
  assert.deepEqual(values[0].file,item.file)
  assert.equal(values[0].image,image)
  assert.deepEqual(values.slice(1),[record.title,image,item.file])
  const patch = data => edit(project,'materials.save',{item:{id:recordId,...data}}).records[0]
  assert.equal(patch({title:'新标题'}).image,record.image)
  assert.equal(patch({type:'text',image:''}).file,undefined)
  const restored = edit(project,'materials.revert',{id:recordId,version}).records[0]
  assert.deepEqual(restored.file,record.file)
  assert.equal(restored.image,record.image)
  assert.equal(restored.title,record.title)
})

test('重传完全相同的原件不挤掉历史；改名才生成新版本并复用原件', t => {
  const {desk,edit} = fixture(t), {id} = desk.create({title:'测试'})
  const save = item => edit(id,'materials.save',{item}).records[0]
  const first = save(item)
  for (let i=0;i<12;i++) assert.deepEqual(save({...item,id:first.id}),first)
  const renamed = save({id:first.id,file:{...item.file,name:'重命名.txt'}})
  assert.equal(renamed.version,2)
  assert.equal(renamed.history.length,1)
  assert.equal(renamed.file.blob,first.file.blob)
  assert.equal(renamed.history[0].file.name,first.file.name)
})

test('相同内容跨工程只存一份，不接受传入的引用，也不能靠别的工程摘要读取', t => {
  const {desk,edit} = fixture(t), root = desk.catalog.root, path = join(root,'catalog.sqlite')
  const a = desk.create({title:'A'}).id, b = desk.create({title:'B'}).id
  const save = (id, fields) => edit(id,'materials.save',{item:fields}).records[0]
  const record = save(a,item), blob = record.file.blob
  const read = project => desk.action({action:'attachment',project,blob})
  assert.throws(()=>read(b),/附件/)
  assert.throws(()=>save(b,{type:'image',image:record.image}))
  assert.throws(()=>save(b,{type:'document',file:record.file}))
  assert.throws(()=>save(a,{id:record.id,file:record.file}))
  assert.throws(()=>desk.action({action:'attachment',project:a,blob:'?'}),/附件/)
  const shared = save(b,{type:'document',file:{...item.file,name:'同文.txt'}})
  assert.equal(shared.file.blob,blob)
  assert.equal(read(b),item.file.data)
  assert.equal(inspect(path,count),2)
  // First version remains pinned while middle versions roll out of history.
  for (let i=0;i<15;i++) save(a,{id:record.id,file:file('内容'+i)})
  const latest = desk.get(a).records[0]
  assert.equal(inspect(path,count),latest.history.length+2)
  assert.equal(read(a),item.file.data)
  desk.save({...desk.get(a),records:[]})
  assert.throws(()=>read(a),/附件/)
  assert.equal(inspect(path,count),1)
  assert.equal(read(b),item.file.data)
})

function legacy(t) {
  const parent=resolve(tmpdir()), root=mkdtempSync(join(parent,'ob-upgrade-'))
  const sql=new DatabaseSync(join(root,'catalog.sqlite'))
  const old={id:'a'.repeat(32),code:'ABCDEF',title:'旧库',goal:'保留',created:1,updated:3,revision:7,
    records:[{id:'r',...item,history:[{...item,version:1}]}],trash:[{id:'t',file:file('deleted'),image:'https://example.org/a.png'}]}
  t.after(()=>{sql.close();assert.equal(dirname(root),parent);rmSync(root,{recursive:true,maxRetries:3})})
  sql.exec(`CREATE TABLE projects (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, document TEXT NOT NULL) STRICT;
    CREATE TABLE bindings (session TEXT PRIMARY KEY, project TEXT NOT NULL REFERENCES projects(id)) STRICT;
    CREATE TABLE library (id INTEGER PRIMARY KEY, document TEXT NOT NULL) STRICT;
    INSERT INTO library VALUES (1, '{"revision":0,"components":[],"templates":[],"preferences":{}}');
    PRAGMA application_id=0x4f425356; PRAGMA user_version=1;`)
  sql.prepare('INSERT INTO projects VALUES (?,?,?)').run(old.id,old.code,JSON.stringify(old))
  sql.prepare('INSERT INTO bindings VALUES (?,?)').run('session',old.id)
  const mirror=join(root,'projects',old.id,'project.json')
  mkdirSync(dirname(mirror),{recursive:true})
  writeFileSync(mirror,JSON.stringify(old))
  return {root,sql,old,mirror,backups:join(root,'backups')}
}

test('升级前快照可单独读出旧数据；升级保留版本、时间、绑定、历史与回收站，远程图片不转换', t => {
  const {root,sql,old,mirror,backups}=legacy(t)
  const db=new Catalog(root)
  try {
    const saved=db.get(old.id), current=saved.records[0]
    assert.equal(count(sql),3)
    assert.deepEqual(JSON.parse(readFileSync(mirror)),saved)
    assert.deepEqual({...saved,records:old.records,trash:old.trash},old)
    assert.deepEqual(current.file,current.history[0].file)
    assert.equal(db.attachment(old.id,current.file.blob),item.file.data)
    assert.equal(db.attachment(old.id,imageRef(current.image).blob),image.split(',')[1])
    assert.equal(db.attachment(old.id,saved.trash[0].file.blob),old.trash[0].file.data)
    assert.equal(saved.trash[0].image,old.trash[0].image)
    assert.equal(db.bound('session'),old.id)
    inspect(join(backups,readdirSync(backups)[0]),copy=>{
      assert.equal(copy.prepare('PRAGMA user_version').get().user_version,1)
      assert.deepEqual(JSON.parse(copy.prepare('SELECT document FROM projects').get().document),old)
      assert.equal(copy.prepare('SELECT project FROM bindings').get().project,old.id)
    })
    const previous=readdirSync(backups)
    sql.prepare('DELETE FROM project_attachments WHERE project=? AND digest=?').run(old.id,current.file.blob)
    assert.throws(()=>db.backup(),/损坏/)
    sql.prepare('INSERT INTO project_attachments VALUES (?,?)').run(old.id,current.file.blob)
    sql.exec("UPDATE attachments SET bytes=x'01'")
    assert.throws(()=>db.attachment(old.id,current.file.blob),/损坏/)
    assert.throws(()=>db.backup(),/损坏/)
    assert.deepEqual(readdirSync(backups),previous)
  } finally {db.close()}
})

test('旧库内含未经转换的摘要引用，即使有相同内容的原件也必须回滚',t=>{
  const {root,sql,old}=legacy(t)
  const raw={...old,records:[...old.records,{id:'bad',file:{name:'bad.txt',mime:'text/plain',blob:attachmentDigest(Buffer.from('Original'))}}]}
  sql.prepare('UPDATE projects SET document=?').run(JSON.stringify(raw))
  assert.throws(()=>new Catalog(root),/损坏/)
  assert.equal(sql.prepare('PRAGMA user_version').get().user_version,1)
  assert.deepEqual(JSON.parse(sql.prepare('SELECT document FROM projects').get().document),raw)
})

for (const stage of ['副本版本超前','无法备份','转换时写入失败']) test(`升级中止：${stage}，旧库与副本保持原状`,t=>{
  const {root,sql,old,mirror,backups}=legacy(t)
  if (stage==='副本版本超前') writeFileSync(mirror,JSON.stringify({...old,schema:99}))
  if (stage==='无法备份') writeFileSync(backups,'保留')
  if (stage==='转换时写入失败') sql.exec("CREATE TRIGGER stop BEFORE UPDATE ON projects BEGIN SELECT RAISE(ABORT,'fail'); END")
  const bytes=readFileSync(mirror)
  assert.throws(()=>new Catalog(root))
  assert.equal(sql.prepare('PRAGMA user_version').get().user_version,1)
  assert.equal(sql.prepare("SELECT name FROM sqlite_schema WHERE name='attachments'").get(),undefined)
  assert.equal(sql.prepare('SELECT document FROM projects').get().document,JSON.stringify(old))
  assert.deepEqual(readFileSync(mirror),bytes)
  if (stage==='转换时写入失败') assert.equal(readdirSync(backups).length,1)
})
