import assert from 'node:assert/strict'
import fs, { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { Catalog } from '../server/catalog.js'

const project = { id: 'a'.repeat(32), code: 'A12345', title: '甲', goal: '记录', revision: 1, created: 1, updated: 1 }

function profile(t) {
  const parent = resolve(tmpdir())
  const root = mkdtempSync(join(parent, 'observatory-sync-'))
  const file = join(root, 'catalog.sqlite')
  const sql = new DatabaseSync(file)
  const handles = []
  t.after(() => {
    for (const catalog of handles) catalog.close()
    sql.close()
    assert.equal(dirname(root), parent)
    rmSync(root, { recursive: true, maxRetries: 3 })
  })
  function open() {
    const catalog = new Catalog(root)
    handles.push(catalog)
    return catalog
  }
  const projectFile = join(root, 'projects', project.id, 'project.json')
  const libraryFile = join(root, 'library', 'library.json')
  return { root, file, sql, open, projectFile, libraryFile }
}

function retained(file, reason) {
  return readdirSync(dirname(file)).filter(name => name.startsWith(`${basename(file)}.${reason}-`))
    .map(name => join(dirname(file), name))
}

test('v1 仅升级一次并留独立快照，反复读令牌和重开都不写库，旧令牌失效', t => {
  const { root, file, sql, open } = profile(t)
  sql.exec(`
    CREATE TABLE projects (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, document TEXT NOT NULL) STRICT;
    CREATE TABLE bindings (session TEXT PRIMARY KEY, project TEXT NOT NULL REFERENCES projects(id)) STRICT;
    CREATE INDEX by_project ON bindings(project);
    CREATE TABLE library (id INTEGER PRIMARY KEY CHECK (id = 1), document TEXT NOT NULL) STRICT;
    INSERT INTO library VALUES (1, '{"revision":0,"components":[],"templates":[],"preferences":{}}');
    PRAGMA application_id = 0x4f425356;
    PRAGMA user_version = 1;`)
  sql.prepare('INSERT INTO projects VALUES (?, ?, ?)').run(project.id, project.code, JSON.stringify(project))
  const db = open()
  assert.equal(sql.prepare('PRAGMA user_version').get().user_version, 2)
  const backups = join(root, 'backups'), [name] = readdirSync(backups)
  assert.match(name, /^catalog-v1-before-upgrade-.*\.sqlite$/)
  const saved = new DatabaseSync(join(backups, name), { readOnly:true })
  try {
    assert.equal(saved.prepare('PRAGMA user_version').get().user_version, 1)
    assert.equal(saved.prepare('SELECT document FROM projects').get().document, JSON.stringify(project))
  } finally { saved.close() }
  const original = readFileSync(file)
  const files = () => readdirSync(root, { recursive: true }).sort().map(name =>
    [name, statSync(join(root, name), { bigint: true }).mtimeNs])
  const before = files()
  const token = db.syncToken()
  assert.equal(typeof token, 'string')
  assert.ok(token.length > 0 && token.length < 64)
  for (let i = 0; i < 10; i++) assert.equal(db.syncToken(), token)
  assert.deepEqual(files(), before)
  db.close()
  const reopened = open()
  assert.notEqual(reopened.syncToken(), token)
  assert.deepEqual(reopened.get(project.id), project)
  assert.deepEqual(readFileSync(file), original)
  assert.deepEqual(readdirSync(backups), [name])
})

test('工程、库和绑定每次提交都更新本连接与另一连接的令牌，查询和备份保持不变', t => {
  const { open } = profile(t)
  const db = open(), observer = open()
  const second = { ...project, id: 'b'.repeat(32), code: 'B12345' }
  const tokens = () => [db.syncToken(), observer.syncToken()]
  for (const write of [
    () => db.create(project),
    () => db.create(second),
    () => db.save({ ...second, title: '乙' }, 1),
    () => db.saveLibrary({ ...db.library(), preferences: { view: 'grid' } }, 0),
    () => db.bind('聊天', project.id),
    () => db.bind('聊天', second.id),
    () => db.bind('聊天', null),
    () => db.bind('聊天', project.id),
    () => db.unbindProject(project.id),
    () => db.bind('聊天', project.id),
    () => db.save({ ...project, archived: true }, 1),
  ]) {
    const before = tokens()
    write()
    observer.bound('聊天')
    const after = tokens()
    assert.notEqual(after[0], before[0])
    assert.notEqual(after[1], before[1])
    assert.deepEqual(tokens(), after)
  }
  const before = tokens()
  db.list()
  db.get(project.id)
  db.library()
  db.sessions(project.id)
  db.backup()
  assert.deepEqual(tokens(), before)
})

test('版本冲突、副本写入失败和 COMMIT 本身失败都不更新令牌', t => {
  const { root, sql, open } = profile(t)
  const db = open()
  db.create(project)
  db.bind('聊天', project.id)
  // A deferred constraint allows the INSERT to succeed and fail only at COMMIT.
  sql.exec(`
    CREATE TABLE deferred_check (id TEXT REFERENCES projects(id) DEFERRABLE INITIALLY DEFERRED);
    CREATE TRIGGER reject_binding AFTER INSERT ON bindings BEGIN
      INSERT INTO deferred_check VALUES ('missing');
    END;`)
  const before = db.syncToken()
  assert.throws(() => db.save(project, 0), { code: 'REVISION_CONFLICT' })
  assert.throws(() => db.saveLibrary(db.library(), 9), { code: 'REVISION_CONFLICT' })
  writeFileSync(join(root, 'projects', project.id, 'project.json'), '{"schema":99}')
  assert.throws(() => db.save({ ...project, archived: true }, 1), /版本/)
  assert.throws(() => db.bind('另一个聊天', project.id), /FOREIGN KEY/)
  assert.deepEqual(db.get(project.id), project)
  assert.deepEqual(db.sessions(project.id), ['聊天'])
  assert.equal(db.syncToken(), before)
})

test('外部未提交和回滚的修改不可见，读取令牌无需解析工程或个人库', t => {
  const { sql, open } = profile(t)
  const db = open()
  db.create(project)
  const before = db.syncToken()
  const change = `UPDATE projects SET document='invalid'; UPDATE library SET document='invalid'`
  sql.exec(`BEGIN; ${change}`)
  assert.equal(db.syncToken(), before)
  sql.exec('ROLLBACK')
  assert.equal(db.syncToken(), before)
  sql.exec(change)
  const after = db.syncToken()
  assert.notEqual(after, before)
  assert.throws(() => db.list(), SyntaxError)
  assert.throws(() => db.library(), SyntaxError)
  assert.equal(db.syncToken(), after)
})

test('外部升级索引版本或更改应用标识后，读取令牌也拒绝未知格式并保留原库', t => {
  const { file, sql, open } = profile(t)
  const db = open()
  db.syncToken()
  for (const change of ['PRAGMA user_version=99', 'PRAGMA user_version=1; PRAGMA application_id=123']) {
    sql.exec(change)
    const original = readFileSync(file)
    assert.throws(() => db.syncToken(), /未知工程索引格式版本/)
    assert.deepEqual(readFileSync(file), original)
  }
})

test('重开从主库恢复损坏的工程和个人库，逐字节另存每次损坏的副本', t => {
  const { file, projectFile, libraryFile, open } = profile(t)
  const db = open()
  db.create(project)
  const library = db.saveLibrary({ ...db.library(), preferences: { view: 'list' } }, 0)
  const original = readFileSync(file)
  const broken = Buffer.from(JSON.stringify(project))
  broken[broken.indexOf('甲')] = 0xff // Invalid UTF-8 inside a JSON string.
  writeFileSync(projectFile, broken)
  writeFileSync(libraryFile, '{"revision":')
  const token = db.syncToken()
  assert.throws(() => db.save(project, 1), /副本损坏/)
  assert.equal(db.syncToken(), token)
  assert.deepEqual(readFileSync(projectFile), broken)
  db.close()

  const recovered = open()
  assert.deepEqual(recovered.get(project.id), project)
  assert.deepEqual(recovered.library(), library)
  assert.deepEqual(JSON.parse(readFileSync(projectFile)), project)
  assert.deepEqual(JSON.parse(readFileSync(libraryFile)), library)
  const [first] = retained(projectFile, 'damaged')
  assert.deepEqual(readFileSync(first), broken)
  assert.equal(readFileSync(retained(libraryFile, 'damaged')[0], 'utf8'), '{"revision":')
  recovered.close()

  writeFileSync(projectFile, '{"revision":1}')
  open().close()
  open().close()
  const copies = retained(projectFile, 'damaged')
  assert.equal(copies.length, 2)
  assert.deepEqual(readFileSync(first), broken)
  assert.equal(readFileSync(copies.find(path => path !== first), 'utf8'), '{"revision":1}')
  assert.equal(retained(libraryFile, 'damaged').length, 1)
  assert.deepEqual(readFileSync(file), original)
})

test('同格式超前副本另存 newer，未知格式阻止整批修复并保留原路径', t => {
  const { projectFile, libraryFile, open } = profile(t)
  const db = open()
  db.create(project)
  const library = db.saveLibrary(db.library(), 0)
  const future = JSON.stringify({ ...project, revision: 2, title: '未提交的文字' })
  writeFileSync(projectFile, future)
  assert.throws(() => db.save(project, 1), /版本超前/)
  db.close()
  open().close()
  assert.equal(readFileSync(retained(projectFile, 'newer')[0], 'utf8'), future)
  assert.deepEqual(JSON.parse(readFileSync(projectFile)), project)

  writeFileSync(libraryFile, 'broken')
  for (const [key, prefix] of [['schema', ''], ['schemaVersion', '\uFEFF']]) {
    const unknown = prefix + JSON.stringify({ [key]: 77, title: '未来格式' })
    writeFileSync(projectFile, unknown)
    assert.throws(open, /未知文档格式版本/)
    assert.equal(readFileSync(projectFile, 'utf8'), unknown)
    assert.equal(readFileSync(libraryFile, 'utf8'), 'broken')
    assert.deepEqual(retained(libraryFile, 'damaged'), [])
  }
  writeFileSync(projectFile, JSON.stringify(project))
  const newer = JSON.stringify({ ...library, revision: 3 })
  writeFileSync(libraryFile, newer)
  open().close()
  assert.equal(readFileSync(retained(libraryFile, 'newer')[0], 'utf8'), newer)
  assert.deepEqual(JSON.parse(readFileSync(libraryFile)), library)
})

test('主库工程文档损坏或绑定断开时，拒绝改动任何副本与主库', t => {
  const { file, sql, open, projectFile, libraryFile } = profile(t)
  const db = open()
  db.create(project)
  db.saveLibrary(db.library(), 0)
  db.close()
  writeFileSync(libraryFile, 'bad library')
  writeFileSync(projectFile, 'bad project')
  function refusesRepair(error) {
    const original = readFileSync(file)
    assert.throws(open, error)
    assert.deepEqual(readFileSync(file), original)
    assert.equal(readFileSync(libraryFile, 'utf8'), 'bad library')
    assert.equal(readFileSync(projectFile, 'utf8'), 'bad project')
    assert.deepEqual(retained(libraryFile, 'damaged'), [])
    assert.deepEqual(retained(projectFile, 'damaged'), [])
  }
  sql.exec(`UPDATE projects SET document='{'`)
  refusesRepair(SyntaxError)
  const invalid = Buffer.from(JSON.stringify(project))
  invalid[invalid.indexOf('甲')] = 0xff
  sql.prepare('UPDATE projects SET document=CAST(? AS TEXT)').run(invalid)
  assert.equal(sql.prepare('PRAGMA integrity_check(1)').get().integrity_check, 'ok')
  refusesRepair(/编码损坏/)
  sql.prepare('UPDATE projects SET document=?').run(JSON.stringify(project))
  sql.exec(`PRAGMA foreign_keys=OFF; INSERT INTO bindings VALUES ('会话','missing')`)
  refusesRepair(/完整性检查失败/)
})

test('读取、暂存、保留原件、发布任一环节出现 I/O 错误时，原始字节仍在原路径', t => {
  const { projectFile, open } = profile(t)
  const db = open()
  db.create(project)
  db.close()
  writeFileSync(projectFile, 'broken')
  for (const [method, matches] of [
    ['readFileSync', path => path === projectFile],
    ['writeFileSync', path => path.startsWith(projectFile) && path.endsWith('.tmp')],
    ['writeFileSync', path => path.startsWith(`${projectFile}.damaged-`)],
    ['readFileSync', path => path.startsWith(`${projectFile}.damaged-`)],
    ['renameSync', (from, to) => to === projectFile],
  ]) {
    const original = fs[method]
    const stub = t.mock.method(fs, method, (...args) => {
      if (matches(...args)) throw Object.assign(new Error('模拟文件系统故障'), { code: 'EIO' })
      return original(...args)
    })
    try {
      syncBuiltinESMExports()
      assert.throws(open, { code: 'EIO' })
    } finally {
      stub.mock.restore()
      syncBuiltinESMExports()
    }
    assert.equal(readFileSync(projectFile, 'utf8'), 'broken')
  }
  open().close()
  assert.deepEqual(JSON.parse(readFileSync(projectFile)), project)
})

test('批量检查后若其他程序修改旧副本，逐份修复时不覆盖新内容',t=>{
  const {projectFile,open}=profile(t)
  const db=open()
  db.create(project)
  db.close()
  writeFileSync(projectFile,'broken')
  let times=0
  const read=fs.readFileSync
  const stub=t.mock.method(fs,'readFileSync',(path,...args)=>{
    if(path===projectFile && ++times===2)writeFileSync(projectFile,'外部刚刚修改')
    return read(path,...args)
  })
  try {
    syncBuiltinESMExports()
    assert.throws(open,/副本已被其他程序修改/)
  } finally {stub.mock.restore();syncBuiltinESMExports()}
  assert.equal(readFileSync(projectFile,'utf8'),'外部刚刚修改')
})

test('当前进程新建事务提交失败后保留 uncommitted 文件，并允许同 ID 重试', t => {
  const { sql, open, projectFile } = profile(t)
  const db = open()
  sql.exec(`
    CREATE TABLE deferred_check (id TEXT REFERENCES projects(id) DEFERRABLE INITIALLY DEFERRED);
    CREATE TRIGGER reject_project AFTER INSERT ON projects WHEN json_extract(NEW.document, '$.title')='甲' BEGIN
      INSERT INTO deferred_check VALUES ('missing');
    END;`)
  const before = db.syncToken()
  assert.throws(() => db.create(project), /FOREIGN KEY/)
  assert.equal(db.syncToken(), before)
  assert.equal(db.get(project.id), null)
  assert.equal(existsSync(projectFile), false)
  const [uncommitted] = retained(projectFile, 'uncommitted')
  const retry = db.create({ ...project, title: '重试' })
  assert.deepEqual(db.get(project.id), retry)
  assert.deepEqual(JSON.parse(readFileSync(projectFile)), retry)
  assert.deepEqual(JSON.parse(readFileSync(uncommitted)), project)
})

test('失败回滚不移动已被改写的文件，新建也不清理旧文件', t => {
  const { open, projectFile } = profile(t)
  const db = open()
  const exec = DatabaseSync.prototype.exec
  const stub = t.mock.method(DatabaseSync.prototype, 'exec', function (sql) {
    if (sql === 'COMMIT') {
      writeFileSync(projectFile, '遗留的用户文件')
      throw new Error('模拟提交失败')
    }
    return exec.call(this, sql)
  })
  try {
    assert.throws(() => db.create(project), /模拟提交失败/)
  } finally {
    stub.mock.restore()
  }
  assert.throws(() => db.create(project), /已有工程文件/)
  assert.equal(readFileSync(projectFile, 'utf8'), '遗留的用户文件')
  assert.deepEqual(retained(projectFile, 'uncommitted'), [])
})
