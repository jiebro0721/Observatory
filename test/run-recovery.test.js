import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { budgetView } from '../server/budget.js'
import { Catalog } from '../server/catalog.js'
import { Workbench } from '../server/workbench.js'
import { fixture as host } from './observatory-host.js'

function fixture(t) {
  const parent = resolve(tmpdir()), dir = mkdtempSync(join(parent, 'observatory-recovery-'))
  const root = join(dir, '测试库'), desks = [], clock = { now: 0 }
  const open = (path = root) => {
    const desk = new Workbench(path, () => clock.now)
    desks.push(desk)
    return desk
  }
  t.after(() => {
    for (const desk of desks) desk.close()
    assert.equal(dirname(dir), parent)
    rmSync(dir, { recursive: true, maxRetries: 3 })
  })
  const desk = open(), { id } = desk.create({ title: '断点测试' })
  desk.bind('a', id)
  const locks = () => readdirSync(root).filter(name => name.startsWith('.run-'))
  return { root, dir, clock, open, desk, id, locks }
}

test('不同连接的合法排队并存，重开只结束失去执行者的轮次，旧布局及绑定不变', t => {
  const { desk, clock, id, open, locks } = fixture(t)
  const lost = desk.start(id, 'a', '在排队', undefined, { task:'search', requestId:'menu-42' })
  const other = open()
  const first = other.start(id, 'a', '另一窗口仍在执行', undefined, { task:'review' })
  const second = other.start(id, 'a', '仍在排队', undefined, { task:'search' })
  const otherProject = other.create({ title:'切换目标' })
  other.bind('b', id)
  const before = desk.get(id)
  before.legacyLayout = { note:'不要投影或迁移旧数据' }
  const old = desk.catalog.save(before, before.revision)
  const token = other.catalog.syncToken()
  assert.deepEqual(open().catalog.get(id), old)
  assert.equal(other.catalog.syncToken(), token)
  desk.close()
  clock.now = 86_400_000
  const reopened = open(), after = reopened.catalog.get(id)
  assert.equal(after.revision, old.revision + 1)
  assert.deepEqual(after.legacyLayout, old.legacyLayout)
  assert.equal(after.updated, old.updated)
  assert.deepEqual(after.runs.slice(0, 2), [second, first])
  const stopped = after.runs[2]
  assert.partialDeepStrictEqual(stopped, { id:lost.id, status:'failed', interrupted:true, ended:0, requestId:'menu-42' })
  assert.match(stopped.summary, /中断.*未自动重试/)
  assert.equal(budgetView(stopped, clock.now).used.minutes, 0)
  assert.deepEqual(reopened.catalog.sessions(id), ['a','b'])
  assert.deepEqual(reopened.catalog.get(otherProject.id), otherProject)
  assert.deepEqual(open().catalog.get(id), after)
  assert.equal(locks().length, 2)
  other.activateBudget(id, 'a', second.id)
  other.fail(id, first.id, '执行失败')
  other.action({ action:'run.stop', project:id, revision:other.get(id).revision, runId:second.id })
  assert.deepEqual(locks(), [])
  const finished = other.get(id)
  assert.deepEqual(finished.runs.map(r => [r.status,r.interrupted]), [['cancelled',undefined],['failed',undefined],['failed',true]])
  assert.deepEqual(open().get(id), finished)
})

test('强制终止独立进程后释放锁，按该轮最后活动结算，既不续搜也不重放', { timeout: 20_000 }, async t => {
  const { desk, open, root, clock, id, locks } = fixture(t)
  const source = new URL('../server/workbench.js', import.meta.url)
  const worker = `
    import { Workbench } from ${JSON.stringify(source.href)}
    let now = 0
    const desk = new Workbench(process.argv[1], () => now), id = process.argv[2]
    const run = desk.start(id, 'a', '测试', undefined, { task:'search' })
    now = 600_000
    desk.activateBudget(id, 'a', run.id)
    now += 45_000
    desk.chargeBudget(id, 'a', run.id, 'web_search', {queries:['测试','搜索']})
    desk.extendBudget(id, 'a', {queries:1,fetches:0,minutes:1}, run.id)
    now += 30_000
    desk.chargeBudget(id, 'a', run.id, 'web_fetch', {url:'https://example.org'})
    // Keep the worker's Workbench (and its SQLite lease) reachable until
    // SIGKILL. An idle IPC listener alone only keeps the process alive.
    process.on('message', () => process.send(desk.get(id).runs.find(r => r.id === run.id).status))
    process.send(run.id)`
  const child = spawn(process.execPath, ['--input-type=module', '-e', worker, root, id], {
    stdio:['ignore','inherit','inherit','ipc'],
  })
  const exited = once(child, 'exit')
  let live
  try {
    const [runId] = await Promise.race([once(child, 'message'), exited.then(() => assert.fail('工作进程意外退出'))])
    clock.now = 86_400_000
    const other = open()
    assert.equal(other.get(id).runs[0].status, 'running')
    const observed = once(child, 'message')
    child.send('status')
    const [status] = await observed
    assert.equal(status, 'running')
    other.bind('b', id)
    live = other.start(id, 'b', '本机任务', undefined, { task:'review' })
    assert.equal(locks().length, 2)
    assert.deepEqual(open().get(id).runs.map(r => r.id), [live.id, runId])
  } finally {
    child.kill('SIGKILL')
    await exited
  }
  const before = desk.get(id)
  desk.action({ project:id, revision:before.revision, action:'settings', title:'同工程后续编辑' })
  const reopened = open(), [stillLive, stopped] = reopened.get(id).runs
  assert.deepEqual(stillLive, live)
  assert.equal(locks().length, 1)
  assert.partialDeepStrictEqual(stopped, { status:'failed', interrupted:true, ended:675_000,
    budget:{activeAt:null,elapsedMs:75_000} })
  assert.deepEqual(budgetView(stopped, clock.now).used, { queries:2, fetches:1, minutes:1.25 })
  assert.throws(() => reopened.extendBudget(id,'a'), /没有已完成/)
  assert.throws(() => reopened.chargeBudget(id,'a',stopped.id,'web_search',{queries:['迟到']}))
  assert.equal(reopened.get(id).runs.length, 2)
  assert.deepEqual(open().get(id), reopened.get(id))
})

test('快照恢复到另一目录不继承活动锁；排队的续搜保留已用预算，计划保留投递编号', t => {
  const { desk, clock, id, dir, open } = fixture(t)
  desk.start(id, 'a', '来源', undefined, { task:'new', active:true })
  clock.now = 90_000
  const p = desk.get(id)
  Object.assign(p.runs[0], { status:'completed', ended:clock.now })
  desk.save(p)
  const continuation = desk.extendBudget(id, 'a')
  desk.setRoutine(id, { id:'daily', sessionId:'timer' })
  const scheduled = desk.start(id, 'timer', '定时', undefined, { task:'update', active:true, deliveryId:'event' })
  const original = desk.get(id), restore = join(dir, '还原库')
  mkdirSync(restore)
  copyFileSync(desk.catalog.backup(), join(restore, 'catalog.sqlite'))
  clock.now += 86_400_000
  const copy = open(restore), state = copy.get(id)
  assert.equal(state.revision, original.revision + 1)
  assert.deepEqual(state.runs.map(run => run.status), ['failed','failed','completed'])
  assert.deepEqual(state.runs[2], original.runs[2])
  assert.partialDeepStrictEqual(state.runs[0], { id:scheduled.id, routine:'daily', deliveryId:'event' })
  assert.equal(budgetView(state.runs[0]).used.minutes, 0)
  assert.equal(state.runs[1].continuedFrom, continuation.continuedFrom)
  assert.equal(budgetView(state.runs[1]).used.minutes, 1.5)
  assert.throws(() => copy.extendBudget(id,'a'), /没有已完成/)
  assert.deepEqual(desk.get(id), original)
  assert.deepEqual(open().get(id), original)
})

test('工具写入只推进本轮活动时间，用户或其他对话的后续编辑不延长计时', async t => {
  let now = 0
  const { desk, session, edit } = host(t, { now:()=>now })
  desk.action({action:'sources.save',libraryRevision:desk.library().revision,sources:[{url:'https://example.org/',description:'限本次任务读取'}]})
  const chat = session('chat'), target = await chat.queue('new 测试资料')
  assert.equal(desk.get(target.project).runs[0].sourcePolicy.entries.length, 1)
  now = 45_000
  await chat.call('collect', { ...target, items:[{ url:'https://example.org', title:'示例' }] })
  now = 86_400_000
  edit(target.project, 'pin')
  const root = join(desk.catalog.root, '测试快照')
  mkdirSync(root)
  copyFileSync(desk.catalog.backup(), join(root, 'catalog.sqlite'))
  const reopened = new Workbench(root, () => now)
  try {
    const p = reopened.get(target.project)
    assert.equal(p.pinned, true)
    assert.equal(p.records.length, 1)
    assert.equal(p.runs[0].ended, 45_000)
    assert.equal(p.runs[0].sourcePolicy.count, 1)
    assert.equal(p.runs[0].sourcePolicy.entries, undefined)
    assert.equal(budgetView(p.runs[0], now).used.minutes, .75)
  } finally { reopened.close() }
})

test('恢复遇到版本冲突仅重读冲突工程，不能覆盖另一连接的取消与绑定', t => {
  const { desk, id, open } = fixture(t)
  const run = desk.start(id, 'a', '等待')
  const other = open()
  desk.close()
  const load = Catalog.prototype.runningProjects
  t.mock.method(Catalog.prototype, 'runningProjects', function () {
    const projects = load.call(this)
    other.action({ action:'run.stop', project:id, runId:run.id, revision:other.get(id).revision })
    other.bind('b', id)
    return projects
  })
  const reopened = open()
  assert.equal(reopened.current('b').runs[0].status, 'cancelled')
  assert.equal(reopened.current('a').runs[0].interrupted, undefined)
  assert.deepEqual(reopened.catalog.get(id), other.catalog.get(id))
})

test('失败发布不留锁；恢复查询抛错时关闭已打开的工程库', t => {
  const { desk, id, open, locks } = fixture(t)
  t.mock.method(desk.catalog, 'save', () => { throw new Error('模拟写入失败') })
  assert.throws(() => desk.start(id, 'a', '失败'), /模拟写入失败/)
  assert.deepEqual(locks(), [])
  assert.deepEqual(desk.get(id).runs, [])
  let failed
  t.mock.method(Catalog.prototype, 'runningProjects', function () { failed=this; throw new Error('模拟启动失败') })
  assert.throws(() => open(), /模拟启动失败/)
  assert.throws(() => failed.get(id), /closed|not open/)
})

test('未知锁文件不打开、不覆盖，不因探测失败擅自判定任务中断', t => {
  const { desk, root, id, open } = fixture(t)
  const run = desk.start(id, 'a', '保护')
  const before = desk.get(id)
  desk.close()
  const path = join(root, `.run-${run.id}.lock`)
  writeFileSync(path, '未知内容', { flag:'wx' })
  assert.deepEqual(open().get(id), before)
  assert.equal(readFileSync(path, 'utf8'), '未知内容')
})
