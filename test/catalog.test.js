import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import test from 'node:test'
import { Catalog } from '../server/catalog.js'

function profile(t) {
  const parent = resolve(tmpdir())
  const dir = mkdtempSync(join(parent, 'observatory-catalog-'))
  const root = join(dir, '测试配置')
  const handles = []
  t.after(() => {
    for (const db of handles) db.close()
    assert.equal(dirname(dir), parent)
    rmSync(dir, { recursive: true, maxRetries: 3 })
  })
  function open(path = root) {
    const catalog = new Catalog(path)
    handles.push(catalog)
    return catalog
  }
  function sql(statement) {
    const db = new DatabaseSync(join(root, 'catalog.sqlite'))
    try { db.exec(statement) } finally { db.close() }
  }
  return { root, dir, open, sql }
}

const id = 'a'.repeat(32)
const second = 'b'.repeat(32)
const project = (fields = {}) => ({
  id, code: 'A12X99', title: '同名', goal: '记录', revision: 1, created: 11, updated: 12,
  panel: { notes: ['手写'], locked: true }, ...fields,
})
const library = () => ({
  revision: 0, components: [{ name: '自定义', versions: [{ code: 'v1' }, { code: 'v2' }] }],
  templates: [{ title: '讲义', columns: [2, 1] }], preferences: { pinned: [id] },
})
const readJSON = path => JSON.parse(readFileSync(path, 'utf8'))

test('重启保留个人库、归档、工程副本与调用方时间，不改旧专题或默认值', t => {
  const { root, open } = profile(t)
  mkdirSync(root)
  const legacy = join(root, 'topics.sqlite')
  writeFileSync(legacy, '旧专题')
  const db = open()
  assert.equal(db.root, root)
  assert.deepEqual(db.library(), { revision: 0, components: [], templates: [], preferences: {} })
  assert.equal(db.get(id), null)
  const initial = project()
  const created = db.create(initial)
  initial.panel.notes.push('未保存')
  assert.deepEqual(created, project())
  const archived = db.save({ ...created, archived: true, updated: 22 }, 1)
  assert.deepEqual(archived, project({ revision: 2, archived: true, updated: 22 }))
  assert.equal(created.revision, 1)
  const saved = db.saveLibrary(library(), 0)
  saved.templates[0].columns.reverse()
  archived.panel.notes.length = 0
  db.close()
  for (let n = 0; n < 2; n++) {
    const reopened = open()
    const expected = project({ revision: 2, archived: true, updated: 22 })
    assert.deepEqual(reopened.list(), [expected])
    assert.deepEqual(reopened.library(), { ...library(), revision: 1 })
    assert.deepEqual(readJSON(join(root, 'projects', id, 'project.json')), expected)
    assert.deepEqual(readJSON(join(root, 'library', 'library.json')), reopened.library())
    assert.equal(readFileSync(legacy, 'utf8'), '旧专题')
    reopened.close()
  }
})

test('工程和个人库分别检查持久化版本，保留唯一短编号', t => {
  const { open } = profile(t)
  const a = open(), b = open()
  a.create(project())
  const stale = b.get(id)
  const first = a.save({ ...stale, revision: 999, archived: true }, 1)
  assert.equal(first.revision, 2)
  assert.throws(() => b.save(stale, 1), { code: 'REVISION_CONFLICT', actualRevision: 2 })
  assert.throws(() => b.save(stale, '2'), { code: 'REVISION_CONFLICT' })
  assert.throws(() => b.save({ ...first, code: 'Z00000' }, 2), /索引/)
  assert.throws(() => b.create(project({ id: second })), /UNIQUE/)
  assert.throws(() => b.create(project({ code: 'Z00000' })), /UNIQUE/)
  assert.deepEqual(b.get(id), first)
  const original = b.library()
  const saved = a.saveLibrary(library(), 0)
  assert.throws(() => b.saveLibrary(original, 0), { code: 'REVISION_CONFLICT' })
  assert.deepEqual(b.library(), saved)
  assert.equal(b.saveLibrary(saved, 1).revision, 2)
})

test('两个独立进程同时保存相同版本只有一个成功', async t => {
  const { open, root } = profile(t)
  const db = open()
  db.create(project())
  const module = new URL('../server/catalog.js', import.meta.url)
  const writer = `
    import { Catalog } from ${JSON.stringify(module.href)}
    const db = new Catalog(process.argv[1])
    try { db.save({ ...db.get('${id}'), title: process.argv[2] }, 1) }
    catch (e) { if (e.code !== 'REVISION_CONFLICT') throw e; process.exitCode = 2 }
    finally { db.close() }`
  const outcomes = await Promise.all(['甲', '乙'].map(async title => {
    const worker = spawn(process.execPath, ['--input-type=module', '-e', writer, root, title], { stdio: 'inherit' })
    const [code] = await once(worker, 'close')
    return code
  }))
  assert.deepEqual([...outcomes].sort(), [0, 2])
  const winner = project({ revision: 2, title: outcomes[0] === 0 ? '甲' : '乙' })
  assert.deepEqual(db.get(id), winner)
  assert.deepEqual(readJSON(join(root, 'projects', id, 'project.json')), winner)
})

test('会话只指向一个工程，重启后可分别切换、解绑和按工程清理', t => {
  const { open } = profile(t)
  const db = open()
  db.create(project())
  assert.throws(() => db.bind('a', second), /FOREIGN KEY/)
  db.create(project({ id: second, code: 'B22222' }))
  for (const session of ['a', 'b', 'c']) db.bind(session, id)
  db.close()
  const live = open()
  assert.equal(live.bound('a'), id)
  assert.equal(live.bound('d'), null)
  live.bind('b', second)
  live.bind('c', null)
  assert.deepEqual(live.sessions(id), ['a'])
  assert.deepEqual(live.sessions(second), ['b'])
  live.unbindProject(id)
  assert.equal(live.bound('a'), null)
  assert.equal(live.bound('b'), second)
  assert.equal(live.bound('c'), null)
})

test('升级前的独立快照可以重建工程文件、个人库及绑定，后续备份互不覆盖', t => {
  const { dir, open } = profile(t)
  const db = open()
  const original = db.create(project())
  const saved = db.saveLibrary(library(), 0)
  db.bind('聊天', id)
  const first = db.backup()
  const contents = readFileSync(first)
  db.save({ ...original, title: '新版本' }, 1)
  db.saveLibrary({ ...saved, templates: [] }, 1)
  db.bind('聊天', null)
  assert.notEqual(first, db.backup())
  assert.deepEqual(readFileSync(first), contents)
  const fresh = join(dir, '恢复')
  mkdirSync(fresh)
  copyFileSync(first, join(fresh, 'catalog.sqlite'))
  const restored = open(fresh)
  assert.deepEqual(restored.list(), [original])
  assert.deepEqual(restored.library(), saved)
  assert.equal(restored.bound('聊天'), id)
  assert.deepEqual(readJSON(join(fresh, 'projects', id, 'project.json')), original)
})

test('检测到其他进程升级索引后，旧句柄和重新安装的旧版均拒绝覆盖', t => {
  const { root, open, sql } = profile(t)
  const db = open()
  db.create(project())
  sql('PRAGMA user_version=99')
  const file = join(root, 'catalog.sqlite')
  const newer = readFileSync(file)
  assert.throws(() => db.save(project(), 1), /版本/)
  assert.throws(() => db.saveLibrary(library(), 0), /版本/)
  assert.throws(() => db.bind('a', id), /版本/)
  assert.throws(() => open(), /版本/)
  assert.deepEqual(readFileSync(file), newer)
})

test('模拟发布副本后事务被中断，重启按已提交版本恢复', t => {
  const { root, open } = profile(t)
  const db = open()
  const saved = db.create(project())
  const personal = db.saveLibrary(library(), 0)
  db.close()
  const file = join(root, 'projects', id, 'project.json')
  const personalFile = join(root, 'library', 'library.json')
  writeFileSync(file, JSON.stringify({ ...saved, revision: 2, title: '未提交' }))
  writeFileSync(personalFile, JSON.stringify({ ...personal, revision: 2, templates: [] }))
  const live = open()
  assert.deepEqual(live.get(id), saved)
  assert.deepEqual(readJSON(file), saved)
  assert.deepEqual(readJSON(personalFile), personal)
})

test('有资料但索引丢失或被其他程序占用时不初始化空库', t => {
  const { root, open, sql } = profile(t)
  const folder = join(root, 'projects', id)
  mkdirSync(folder, { recursive: true })
  const file = join(folder, 'project.json')
  writeFileSync(file, JSON.stringify(project()))
  assert.throws(() => open(), /恢复备份/)
  sql('CREATE TABLE unrelated (value TEXT)')
  assert.throws(() => open(), /格式版本/)
  assert.deepEqual(readJSON(file), project())
})

test('识别未知版本文档，保留无法解析的更高版本数据', t => {
  const { root, open, sql } = profile(t)
  const db = open()
  db.create(project())
  assert.throws(() => db.save(project({ schemaVersion: 5 }), 1), /版本/)
  const mirror = join(root, 'projects', id, 'project.json')
  writeFileSync(mirror, JSON.stringify(project({ schema: 2 })))
  assert.throws(() => db.save(project(), 1), /版本/)
  assert.deepEqual(db.get(id), project())
  assert.equal(readJSON(mirror).schema, 2)
  sql(`UPDATE library SET document=json_set(document,'$.schemaVersion',99)`)
  assert.throws(() => db.saveLibrary(library(), 0), /版本/)
  assert.throws(() => open(), /版本/)
})

test('拒绝相对路径、目录穿越、链接和无效编号，不写链接目标', t => {
  const { dir, root, open } = profile(t)
  assert.throws(() => open('relative'), /绝对路径/)
  const db = open()
  for (const bad of ['../escape', '..\\escape', 'A'.repeat(32), `${id}\0`, [id]]) {
    assert.throws(() => db.create(project({ id: bad })), /ID/)
  }
  assert.throws(() => db.create(project({ code: 'xyz' })), /工程/)
  const outside = join(dir, 'outside')
  mkdirSync(outside)
  symlinkSync(outside, join(root, 'projects', id), 'junction')
  assert.throws(() => db.create(project()), /链接/)
  assert.equal(db.get(id), null)
  assert.deepEqual(readdirSync(outside), [])
  assert.equal(existsSync(join(dir, 'escape')), false)
})
