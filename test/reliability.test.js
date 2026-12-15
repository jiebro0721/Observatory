import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { setImmediate as turn } from 'node:timers/promises'
import { SourceError } from '../server/http.js'
import { openObservatory } from '../server/service.js'

const minute = 60_000
const day = 1440 * minute
const official = 'https://project.example.org/notice'
const mirror = 'https://press.example.org/news'
const feed = 'https://project.example.org/feed'
const repo = 'https://github.com/observatory-test/offline-example'
const goal = '跟踪离线安装的发布说明'

function page(url, text = '首次安装仍然需要联网。', fields = {}) {
  return { key: 'page', url, title: '安装说明', medium: 'web', scope: 'excerpt', quotes: [{ text }], ...fields }
}

const complete = (...items) => ({ items, complete: true })
const answer = ({ records }) => ({
  model: 'offline', lines: [{ text: records[0].text, ids: [records[0].id] }],
})

// Each test opens its own on-disk database. Multiple handles simulate restart or
// a second host while a previous reader has stopped responding.
function station(t, { reader = s => complete(page(s.url)), intelligence, credentials } = {}) {
  const parent = resolve(tmpdir())
  const dir = mkdtempSync(join(parent, 'observatory-reliability-'))
  const file = join(dir, 'test.sqlite')
  const apps = new Set()
  let clock = Date.UTC(2026, 0, 1, 12)
  const now = () => clock
  function open() {
    const app = openObservatory({
      file, now, reader, credentials,
      intelligence: { describe: () => ({ model: 'offline' }), ...intelligence },
    })
    apps.add(app)
    return app
  }
  async function close(app) {
    await app.close()
    apps.delete(app)
  }
  t.after(async () => {
    try {
      await Promise.all([...apps].map(close))
    } finally {
      assert.equal(dirname(dir), parent)
      rmSync(dir, { recursive: true, maxRetries: 3 })
    }
  })
  return { open, close, now, advance: ms => { clock += ms } }
}

const create = (app, fields) => app.call({ action: 'create', goal, urls: [official], interval: 15, ...fields })
const show = (app, topic, fields) => app.call({ action: 'show', topic, ...fields })
const wake = app => app.call({ action: 'wake' })

// Observe completion through the public topic view. Yield so queued workers and
// their cleanup finish even when every injected operation resolves immediately.
async function settled(app, topic) {
  for (let i = 0; i < 100; i++) {
    await turn()
    const view = await show(app, topic)
    if (!view.topic.running) return view
  }
  assert.fail(`专题 ${topic} 的离线任务未结束`)
}

async function refresh(app, topic, source) {
  await app.call({ action: 'refresh', topic, source })
  return settled(app, topic)
}

test('专题保存指定模型后不立即调用，重启后检索、整理与追问都用它，聊天工具不能切换',async t=>{
  const calls=[]
  const route={model:'second-model',provider:'second',effort:'low'}
  const env=station(t,{intelligence:{
    validateRoute(pin){assert.deepEqual(pin,route);return pin},
    research(input){calls.push(['检索',input.route]);return {...route,query:'发布公告',candidates:[]}},
    answer(input){calls.push(['回答',input.route]);return {...answer(input),...route}},
  }})
  let app=env.open()
  const {id:topic}=await create(app)
  await settled(app,topic)
  const update={action:'update',topic,route,auto:true,discoverOnRun:true}
  await app.call(update)
  await assert.rejects(app.call({action:'update',topic,route:null},true),/工作台/)
  await assert.rejects(app.call({action:'undo',topic},true),/授权/)
  await assert.rejects(app.call({action:'models'},true),/工作台/)
  await env.close(app)
  app=env.open()
  assert.deepEqual((await show(app,topic)).topic.route,route)
  assert.deepEqual(calls,[])
  env.advance(15*minute)
  await wake(app)
  await settled(app,topic)
  await app.call({action:'ask',question:'安装',topic,ai:true})
  assert.deepEqual(calls,[['检索',route],['回答',route],['回答',route]])
  await app.call({action:'update',topic,route:null})
  assert.equal((await show(app,topic)).topic.route,null)
})

test('默认仅在启动或重连 wake 后检查到期专题，多天离线只补一轮', async t => {
  const reads = []
  const env = station(t, { reader(s) { reads.push(s.since); return complete(page(s.url)) } })
  let app = env.open()
  const start = env.now()
  const { id } = await create(app, { days: 7 })
  const initial = await settled(app, id)
  assert.equal(initial.topic.resident, false)
  assert.equal(initial.runs[0].trigger, 'initial')
  assert.equal(initial.topic.due, start + 15 * minute)
  assert.deepEqual(reads, [start - 7 * day])
  env.advance(14 * minute)
  await wake(app)
  assert.equal((await settled(app, id)).runs.length, 1)
  await env.close(app)

  env.advance(4 * day)
  app = env.open()
  app.runner.tick()
  assert.equal((await settled(app, id)).runs.length, 1)
  await Promise.all([wake(app), wake(app)])
  const missed = await settled(app, id)
  assert.deepEqual(reads, [start - 7 * day, start])
  assert.equal(missed.runs[0].trigger, 'scheduled')
  assert.equal(missed.runs[0].status, 'unchanged')
  assert.equal(missed.topic.due, env.now() + 15 * minute)
  const covered = env.now()
  env.advance(15 * minute)
  app.runner.tick()
  assert.equal((await settled(app, id)).runs.length, 2)
  await wake(app)
  await settled(app, id)
  await wake(app)
  assert.equal((await settled(app, id)).runs.length, 3)
  assert.deepEqual(reads, [start - 7 * day, start, covered])
})

test('常驻专题到期自动运行，手动专题和已归档专题跳过定时检查', async t => {
  const env = station(t)
  const app = env.open()
  const resident = (await create(app, { resident: true })).id
  const manual = (await create(app, { interval: 0 })).id
  await settled(app, resident)
  await settled(app, manual)
  env.advance(15 * minute)
  app.runner.tick()
  assert.equal((await settled(app, resident)).runs.length, 2)
  await app.call({ action: 'update', topic: resident, archived: true })
  env.advance(day)
  await wake(app)
  app.runner.tick()
  assert.equal((await settled(app, resident)).runs.length, 2)
  await assert.rejects(app.call({ action: 'refresh', topic: resident }), /归档/)
  assert.equal((await settled(app, manual)).runs.length, 1)
  assert.equal((await refresh(app, manual)).topic.due, null)
})

test('一次 wake 能排完已有到期专题，排队期间才到期的普通专题留到下次登录', async t => {
  const env = station(t)
  const app = env.open()
  const due = []
  for (let i = 0; i < 4; i++) {
    const { id } = await create(app)
    due.push(id)
    await settled(app, id)
  }
  env.advance(minute)
  const later = (await create(app)).id
  await settled(app, later)
  env.advance(14 * minute)
  await wake(app)
  env.advance(minute)
  for (let i = 0; i < due.length; i++) {
    await turn()
    app.runner.tick()
  }
  for (const id of due) assert.equal((await settled(app, id)).runs.length, 2)
  assert.equal((await settled(app, later)).runs.length, 1)
  await wake(app)
  assert.equal((await settled(app, later)).runs.length, 2)
})

test('未到期也能立即刷新，同专题并发请求和第二个宿主共用一轮采集', async t => {
  const gate = Promise.withResolvers()
  let calls = 0
  const env = station(t, { async reader(s, { signal }) {
    if (++calls > 1) {
      signal.addEventListener('abort', gate.resolve, { once: true })
      await gate.promise
    }
    return complete(page(s.url, `发布说明第 ${calls} 版`))
  } })
  const app = env.open()
  const { id: topic } = await create(app)
  await settled(app, topic)
  env.advance(minute)
  const request = { action: 'refresh', topic }
  const started = await app.call(request)
  const other = env.open()
  const receipts = await Promise.all([app.call(request), app.call(request, true), other.call(request)])
  assert.ok(receipts.every(r => r.joined))
  assert.equal((await show(other, topic)).topic.running, true)
  gate.resolve()
  const view = await settled(app, topic)
  assert.equal(calls, 2)
  assert.equal(view.runs.length, 2)
  assert.equal(view.runs[0].trigger, 'manual')
  assert.equal(view.runs[0].id, started.run)
  assert.equal(view.records[0].ref.quote.text, '发布说明第 2 版')
})

test('宿主失联后新实例可恢复过期任务，旧请求迟到不能覆盖新结果', async t => {
  const gate = Promise.withResolvers()
  let calls = 0
  const env = station(t, { async reader(s, { signal }) {
    if (++calls === 1) {
      signal.addEventListener('abort', gate.resolve, { once: true })
      await gate.promise
      return complete(page(s.url, '旧请求迟到'))
    }
    return complete(page(s.url, '恢复后取得的材料'))
  } })
  const old = env.open()
  const { id } = await create(old)
  assert.equal((await show(old, id)).topic.running, true)
  env.advance(day)
  const current = env.open()
  await wake(current)
  const recovered = await settled(current, id)
  assert.deepEqual(recovered.runs.map(r => r.status), ['updated', 'interrupted'])
  gate.resolve()
  await turn()
  const view = await settled(current, id)
  assert.equal(view.records[0].ref.quote.text, '恢复后取得的材料')
  assert.equal((await current.call({ action: 'evidence', topic: id, event: view.records[0].id })).versions.length, 1)
  assert.equal(view.sources[0].since, env.now())
})

test('重启发生在旧任务过期前，等待期结束后无需再次登录也能补查',async t=>{
  const gate=Promise.withResolvers()
  let attempts=0
  const env=station(t,{reader:async(s,{signal})=>{
    if (++attempts===1) {
      signal.addEventListener('abort',gate.resolve,{once:true})
      await gate.promise
    }
    return complete(page(s.url))
  }})
  const first=env.open()
  const {id}=await create(first)
  await turn()
  env.advance(minute)
  const second=env.open()
  await wake(second)
  assert.equal(attempts,1)
  env.advance(2*minute)
  second.runner.tick()
  const recovered=await settled(second,id)
  assert.equal(attempts,2)
  assert.deepEqual(recovered.runs.map(r=>r.status),['updated','interrupted'])
  gate.resolve()
  await turn()
  assert.equal((await show(second,id)).total,1)
})

test('暂停会中止进行中的读取，重启仍暂停，恢复后从上次成功时间补查', async t => {
  const attempts = []
  const env = station(t, { async reader(s, { signal }) {
    attempts.push({ from: s.since, signal })
    if (attempts.length === 2) await new Promise(resolve => signal.addEventListener('abort', resolve, { once: true }))
    return complete(page(s.url, `第 ${attempts.length} 次读取`))
  } })
  let app = env.open()
  const { id: topic } = await create(app)
  const checkpoint = env.now()
  await settled(app, topic)
  env.advance(day)
  await wake(app)
  await turn()
  assert.equal(attempts.length, 2)
  await app.call({ action: 'update', topic, paused: true })
  const paused = await settled(app, topic)
  assert.ok(attempts[1].signal.aborted)
  assert.equal(paused.topic.due, null)
  assert.equal(paused.runs[0].status, 'interrupted')
  assert.equal(paused.sources[0].since, checkpoint)
  assert.equal(paused.records[0].ref.quote.text, '第 1 次读取')
  await env.close(app)
  env.advance(2 * day)
  app = env.open()
  await wake(app)
  assert.ok((await settled(app, topic)).topic.paused)
  assert.equal(attempts.length, 2)
  await app.call({ action: 'update', topic, paused: false })
  await wake(app)
  const resumed = await settled(app, topic)
  assert.equal(attempts[2].from, checkpoint)
  assert.equal(resumed.records[0].ref.quote.text, '第 3 次读取')
})

test('单源失败时其余来源继续发布，重启后只补失败源，重复读取不再提醒', async t => {
  const reads = []
  let phase = 'initial'
  const env = station(t, { reader(s) {
    reads.push([s.url, s.since])
    if (phase === 'outage' && s.url === official) throw new SourceError('timeout')
    const text = phase === 'initial' ? '功能尚未开放' : '已支持离线安装'
    return complete(page(s.url, text))
  } })
  let app = env.open()
  const start = env.now()
  const { id: topic } = await create(app, { urls: [official, mirror], notify: '离线', interval: 1440 })
  await settled(app, topic)
  await app.call({ action: 'mark', topic, all: true, read: true })
  phase = 'outage'
  env.advance(day)
  await wake(app)
  const partial = await settled(app, topic)
  const failed = partial.sources.find(s => s.url === official)
  const good = partial.sources.find(s => s.url === mirror)
  assert.equal(partial.runs[0].status, 'partial')
  assert.equal(failed.status, 'timeout')
  assert.equal(failed.success, start)
  assert.equal(failed.since, start)
  assert.ok(failed.retry > env.now() && failed.retry < partial.topic.due)
  assert.equal(good.since, env.now())
  assert.deepEqual(partial.alerts.map(r => r.ref.source), [good.id])
  await env.close(app)

  phase = 'recovered'
  reads.length = 0
  env.advance(failed.retry - env.now())
  app = env.open()
  await wake(app)
  const retry = await settled(app, topic)
  assert.deepEqual(reads, [[official, start]])
  assert.equal(retry.runs[0].trigger, 'retry')
  assert.equal(retry.topic.due, partial.topic.due)
  const restored = retry.sources.find(s => s.id === failed.id)
  assert.equal(restored.since, env.now())
  assert.equal(restored.retry, null)
  assert.equal(retry.stats.alerts, 2)
  await app.call({ action: 'mark', topic, all: true, read: true })
  env.advance(minute)
  const repeated = await refresh(app, topic, restored.id)
  assert.equal(repeated.runs[0].status, 'unchanged')
  assert.equal(repeated.topic.due, partial.topic.due)
  assert.equal(repeated.stats.alerts, 0)
  assert.equal(repeated.stats.unread, 0)
  for (const record of repeated.records) {
    const history = await app.call({ action: 'evidence', topic, event: record.id })
    assert.equal(history.versions.length, 2)
  }
})

test('单源重试恰逢专题到期，未 wake 不得顺带刷新其他来源和启动模型搜索', async t => {
  const reads = []
  let searches = 0
  const env = station(t, {
    reader(s) {
      reads.push(s.url)
      if (s.url === official) throw new SourceError('timeout')
      return complete(page(s.url))
    },
    intelligence: { answer, research() { searches++; return { query: '安装', candidates: [] } } },
  })
  const app = env.open()
  const { id } = await create(app, { urls: [official, mirror], auto: true, discoverOnRun: true })
  const initial = await settled(app, id)
  assert.equal(initial.runs[0].status, 'partial')
  assert.equal(searches, 1)
  reads.length = 0
  env.advance(15 * minute)
  app.runner.tick()
  const beforeWake = await settled(app, id)
  assert.equal(searches, 1, '失败源重试不得触发模型检索')
  assert.ok(!reads.includes(mirror))
  assert.equal(beforeWake.topic.due, initial.topic.due)
  await wake(app)
  assert.equal((await settled(app, id)).runs[0].trigger, 'scheduled')
  assert.equal(searches, 2)
  assert.ok(reads.includes(mirror))
})

test('同一批次中途解析失败整批回滚，覆盖不全可保留新材料但不能跳过缺口', async t => {
  const starts = []
  const second = page(mirror, '新条目支持离线安装', { key: 'second' })
  const first = page(official, '首批发布说明', { key: 'first' })
  const env = station(t, { reader(s) {
    starts.push(s.since)
    switch (starts.length) {
      case 1: return complete(first)
      case 2: return complete(second, { ...first, quotes: [] })
      case 3: return { items: [second], complete: false, warning: '订阅仅覆盖最近一天' }
      default: return complete(first, second)
    }
  } })
  const app = env.open()
  const checkpoint = env.now()
  const { id } = await create(app, { urls: [feed], notify: '离线' })
  await settled(app, id)
  env.advance(day)
  const invalid = await refresh(app, id)
  assert.equal(invalid.runs[0].status, 'failed')
  assert.equal(invalid.sources[0].status, 'parse')
  assert.equal(invalid.sources[0].since, checkpoint)
  assert.equal(invalid.total, 1)
  assert.equal(invalid.stats.alerts, 0)
  env.advance(day)
  const partial = await refresh(app, id)
  assert.equal(partial.runs[0].status, 'partial')
  assert.match(partial.sources[0].info, /最近一天/)
  assert.equal(partial.sources[0].since, checkpoint)
  assert.equal(partial.total, 2)
  assert.equal(partial.stats.alerts, 1)
  env.advance(day)
  const full = await refresh(app, id)
  assert.deepEqual(starts.slice(1), [checkpoint, checkpoint, checkpoint])
  assert.equal(full.sources[0].since, env.now())
  assert.equal(full.total, 2)
  assert.equal(full.stats.alerts, 1)
  assert.equal(full.runs[0].rows[0].alerts, 0)
})

test('单独整理可中止、可跨窗口查看进度、避免重复调用，并保留原有到期时间和旧引用',async t=>{
  let attempts=0,reads=0
  const env=station(t,{
    reader(s){reads++;return complete(page(s.url))},
    intelligence:{
      async answer(input,signal){
        if (++attempts===1) await new Promise(resolve=>signal.addEventListener('abort',resolve,{once:true}))
        return answer(input)
      },
    },
  })
  const app=env.open()
  const {id:topic}=await create(app)
  const initial=await settled(app,topic)
  const window2=env.open()
  env.advance(minute)
  await app.call({action:'analyze',topic})
  await turn()
  assert.equal((await show(window2,topic)).runs[0].analyzing,true)
  assert.equal((await window2.call({action:'analyze',topic})).joined,true)
  await app.call({action:'stop',topic})
  const stopped=await settled(app,topic)
  assert.equal(stopped.runs[0].status,'interrupted')
  assert.equal(stopped.topic.due,initial.topic.due)
  assert.equal(stopped.summary,null)
  await app.call({action:'analyze',topic})
  const done=await settled(window2,topic)
  assert.equal(done.runs[0].status,'analyzed')
  assert.equal(done.topic.due,initial.topic.due)
  assert.equal(done.summary.lines[0].refs[0].id,initial.latest[0].ref.id)
  assert.equal(attempts,2)
  assert.equal(reads,1)
})

test('单独整理失败时保留已有判断与错误，之后可恢复',async t=>{
  let fail=false
  const env=station(t,{intelligence:{answer(input){if(fail)throw new Error('模型达到输出上限');return answer(input)}}})
  const app=env.open()
  const {id:topic}=await create(app)
  await settled(app,topic)
  await app.call({action:'analyze',topic})
  const first=await settled(app,topic)
  fail=true
  env.advance(minute)
  await app.call({action:'analyze',topic})
  const failed=await settled(app,topic)
  assert.equal(failed.runs[0].status,'failed')
  assert.match(failed.topic.analysisError,/上限/)
  assert.equal(failed.summary.created,first.summary.created)
  fail=false
  await app.call({action:'analyze',topic})
  const done=await settled(app,topic)
  assert.equal(done.topic.analysisError,null)
  assert.equal(done.summary.created,env.now())
})

test('模拟一年逐日修订，保留 300 轮检查记录，最初引文跨页和重启后仍能回查',async t=>{
  let i=0
  const env=station(t,{intelligence:{answer},reader:s=>complete(page(s.url,`每日修订 · ${i}`))})
  let app=env.open()
  const {id:topic}=await create(app,{interval:1440})
  const view=await settled(app,topic)
  const {event,version}=view.latest[0].ref
  await app.call({action:'analyze',topic})
  await settled(app,topic)
  for(i=1;i<=365;i++) {
    env.advance(day)
    await wake(app)
    await turn()
    assert.equal(app.runner.work.size,0)
  }
  await env.close(app)
  app=env.open()
  const current=await show(app,topic)
  assert.equal(current.total,1)
  assert.equal(current.stats.unread,1)
  assert.equal(current.latest[0].ref.quote.text,'每日修订 · 365')
  assert.equal(current.summary.lines[0].stale,true)
  assert.equal(current.summary.lines[0].refs[0].version,version)
  const history=await app.call({action:'evidence',topic,event,version})
  assert.equal(history.versions[0].id,version)
  assert.equal(history.versions[0].refs[0].quote.text,'每日修订 · 0')
  assert.equal(history.nextOffset,25)
  assert.equal(history.more,true)
  const next=await app.call({action:'evidence',topic,event,offset:history.nextOffset})
  assert.equal(next.versions[0].refs[0].quote.text,'每日修订 · 340')
  assert.equal(app.db.get('select count(*) n from runs where tid=?',topic).n,300)
  assert.equal(app.db.get('select count(*) n from versions where eid=?',event).n,366)
})

test('多次转载只保留一个进展，更正可追溯原句和旧摘要，撤稿后转载不能替代原件', async t => {
  const oldText = '首次安装支持离线。'
  const correction = '更正，只有安装后的启动支持离线。'
  let text = oldText
  const env = station(t, { intelligence: { answer }, reader(s) {
    if (s.url === official) {
      if (!text) throw new SourceError('missing')
      return complete(page(official, text, { retained: [] }))
    }
    return complete(page(s.url, oldText, { origin: official }))
  } })
  const app = env.open()
  const { id: topic } = await create(app, { notify: '离线' })
  const initial = await settled(app, topic)
  const event = initial.records[0].id
  await app.call({ action: 'analyze', topic })
  await settled(app,topic)
  await app.call({ action: 'mark', topic, event, read: true })
  for (const url of [mirror, 'https://press.example.org/reprint']) {
    await app.call({ action: 'source', topic, url })
    await settled(app, topic)
  }
  const copied = await show(app, topic)
  assert.equal(copied.total, 1)
  assert.equal(copied.records[0].copies, 2)
  assert.equal(copied.records[0].origins, 1)
  assert.equal(copied.stats.unread, 0)
  assert.equal(copied.stats.alerts, 0)
  env.advance(day)
  text = correction
  const revised = await refresh(app, topic)
  const record = revised.records[0]
  assert.equal(record.id, event)
  assert.equal(record.before.quote.text, oldText)
  assert.equal(record.ref.quote.text, correction)
  assert.equal(record.ref.url, official)
  assert.equal(revised.stats.alerts, 1)
  assert.ok(revised.summary.lines[0].stale)
  assert.equal(revised.summary.lines[0].refs[0].id, initial.records[0].ref.id)
  const history = await app.call({ action: 'evidence', topic, event })
  assert.equal(history.versions.length, 4)
  assert.equal(history.versions[0].previous, record.before.version)
  assert.equal(history.versions.filter(v => v.refs[0].origin === official && v.refs[0].clue).length, 2)
  await app.call({ action: 'analyze', topic })
  await settled(app,topic)
  env.advance(day)
  text = null
  const withdrawn = await refresh(app, topic)
  assert.equal(withdrawn.runs[0].status, 'partial')
  assert.equal(withdrawn.total, 1)
  assert.equal(withdrawn.records[0].ref.url, official)
  assert.ok(withdrawn.records[0].ref.invalid)
  assert.equal(withdrawn.records[0].origins, 0)
  assert.deepEqual(withdrawn.latest, [])
  assert.ok(withdrawn.summary.lines[0].stale)
  assert.deepEqual((await app.call({ action: 'ask', topic, question: goal })).refs, [])
})

test('多来源合并后，按来源、关键词和线索筛选都打开真正命中的那一份', async t=>{
  const env=station(t,{reader:s=>s.url===official?complete(page(official)):complete(page(mirror,'转载站补充的说明',{
    origin:official,quotes:[{text:'原件附加说明'},{text:'转载站独有材料',section:'补充附录'}],
  }))})
  const app=env.open()
  const {id:topic}=await create(app,{urls:[official,mirror]})
  const initial=await settled(app,topic)
  const source=initial.sources.find(s=>s.url===mirror).id
  assert.equal(initial.total,1)
  assert.equal(initial.records[0].ref.url,official)
  for (const filter of [{source},{filter:'leads'},{query:'独有'},{query:'附录',source,from:env.now()-day}]) {
    const view=await show(app,topic,filter)
    assert.equal(view.records[0].ref.url,mirror)
    assert.equal(view.records[0].ref.clue,true)
    if (filter.query) assert.equal(view.records[0].ref.quote.text,'转载站独有材料')
  }
  assert.equal((await show(app,topic,{query:'quotes'})).total,0)
})

test('撤稿后的超时不能恢复旧结论，只有重新取得原文才可恢复', async t => {
  let failure
  const env = station(t, { intelligence: { answer }, reader(s) {
    if (failure) throw new SourceError(failure)
    return complete(page(s.url))
  } })
  const app = env.open()
  const { id: topic } = await create(app)
  await settled(app, topic)
  await app.call({ action: 'analyze', topic })
  await settled(app,topic)
  for (const code of ['missing', 'timeout']) {
    failure = code
    env.advance(day)
    const view = await refresh(app, topic)
    assert.equal(view.runs[0].rows[0].code, failure)
    assert.ok(view.records[0].ref.invalid, `${failure} 后仍须保留原件失效标记`)
    assert.ok(view.summary.lines[0].stale)
    assert.equal(view.latest.length, 0)
  }
  failure = null
  const recovered = await refresh(app, topic)
  assert.equal(recovered.latest.length, 1)
  assert.ok(!recovered.latest[0].ref.invalid)
})

test('先看到转载线索再核到原件，原件应触发一次符合条件的提醒', async t => {
  const pressFeed = 'https://press.example.org/feed'
  let published = false
  const env = station(t, { reader(s) {
    if (!published) return complete()
    const text = '正式发布离线安装包。'
    return complete(s.url === feed ? page(official, text) : page(mirror, text, { origin: official }))
  } })
  const app = env.open()
  const { id: topic } = await create(app, { urls: [feed, pressFeed], notify: '离线' })
  const { sources } = await settled(app, topic)
  published = true
  env.advance(day)
  const copy = await refresh(app, topic, sources.find(s => s.url === pressFeed).id)
  assert.equal(copy.stats.alerts, 0)
  assert.equal(copy.latest.length, 0)
  await app.call({ action: 'mark', topic, read: true, all: true })
  const verified = await refresh(app, topic, sources.find(s => s.url === feed).id)
  assert.equal(verified.total, 1)
  assert.equal(verified.latest[0].ref.url, official)
  assert.equal(verified.latest[0].origins, 1)
  assert.equal(verified.stats.alerts, 1, '转载不能消耗尚未核实的原件提醒')
  await app.call({ action: 'mark', topic, read: true, all: true })
  assert.equal((await refresh(app, topic)).stats.alerts, 0)
})

test('补录旧公告不触发新发布提醒，多轮未读跨重启累积，按旧画面标已读不会吞掉后续修订', async t => {
  let items = [page(official, '初始说明', { key: 'first' })]
  const env = station(t, { reader: () => complete(...items) })
  let app = env.open()
  const start = env.now()
  const { id: topic } = await create(app, { urls: [feed], notify: '离线' })
  const initial = await settled(app, topic)
  const event = initial.records[0].id
  await app.call({ action: 'mark', topic, event, read: true, later: true, star: true })
  env.advance(day)
  items.push(page(mirror, '离线安装早期预告', { key: 'archive', published: start - 5 * day }))
  const archive = await refresh(app, topic)
  assert.equal(archive.stats.alerts, 0)
  assert.equal(archive.changes[0].ref.reason, '历史补录')
  assert.equal(archive.changes[0].stamp, start - 5 * day)
  assert.equal(archive.changes[0].ref.captured, env.now())
  env.advance(day)
  items[0] = page(official, '离线安装发布', { key: 'first' })
  const seen = await refresh(app, topic)
  const through = seen.changes.find(r => r.id === event).ref.version
  env.advance(day)
  items[0] = page(official, '更正离线安装条件', { key: 'first' })
  await refresh(app, topic)
  await env.close(app)
  app = env.open()
  assert.equal((await app.call({ action: 'list' })).topics[0].unread, 2)
  assert.equal((await show(app, topic, { filter: 'unread' })).total, 2)
  await app.call({ action: 'mark', topic, all: true, read: true, through })
  const remaining = await show(app, topic, { filter: 'unread' })
  assert.deepEqual(remaining.records.map(r => r.id), [event])
  assert.ok(remaining.records[0].later && remaining.records[0].star)
  assert.equal(remaining.stats.alerts, 1)
  const history = await app.call({ action: 'evidence', topic, event })
  assert.deepEqual(history.versions.map(v => v.refs[0].quote.text), ['更正离线安装条件', '离线安装发布', '初始说明'])
  await app.call({ action: 'mark', topic, event, read: true })
  assert.equal((await show(app, topic)).stats.unread, 0)
  assert.equal((await show(app, topic, { filter: 'later' })).total, 1)
})

test('检查期间调整的组件顺序、隐藏项、置顶和笔记跨更新与重启保留，撤销只还原最后一次编辑', async t => {
  const gate = Promise.withResolvers()
  let calls = 0
  const env = station(t, { async reader(s, { signal }) {
    if (++calls === 2) {
      signal.addEventListener('abort', gate.resolve, { once: true })
      await gate.promise
    }
    return complete(page(s.url, `安装说明第 ${calls} 版`))
  } })
  let app = env.open()
  const { id: topic } = await create(app, { exclude: '猜测' })
  await settled(app, topic)
  await app.call({ action: 'refresh', topic })
  const layout = {
    blocks: ['notes', 'records', 'summary', 'alerts', 'changes'],
    hidden: ['alerts'], pinned: true, note: '首次安装与日常启动需要分别核对。',
  }
  await app.call({ action: 'update', topic, ...layout })
  gate.resolve()
  await settled(app, topic)
  await app.call({ action: 'update', topic, note: '新笔记' })
  await env.close(app)
  app = env.open()
  assert.equal((await show(app, topic)).topic.note, '新笔记')
  await app.call({ action: 'undo', topic })
  env.advance(day)
  await wake(app)
  const view = await settled(app, topic)
  assert.equal(view.records[0].ref.quote.text, '安装说明第 3 版')
  assert.equal(view.topic.exclude, '猜测')
  for (const [key, value] of Object.entries(layout)) assert.deepEqual(view.topic[key], value)
})

test('同一仓库按专题授权，工具和模型只读公开正文，撤销后停止授权读取', async t => {
  const store = new Map()
  const credentials = {
    readRecord: key => store.get(key),
    async modifyRecord(key, change) { store.set(key, await change(store.get(key))) },
    deleteRecord: key => store.delete(key),
  }
  const token = 'github_pat_' + 'FAKE_'.repeat(5)
  const privateText = '仅本专题可见的仓库材料'
  const manualText = '用户本地上传的笔记'
  const publicText = '公开网页的安装说明'
  const requests = [], inputs = []
  const env = station(t, {
    credentials,
    reader(s, options) {
      requests.push([s.tid, s.url, options.token])
      if (s.url === official) return complete(page(official, publicText))
      return complete(page(`${repo}/releases/tag/v1`, options.token ? privateText : '公开发行版本', {
        key: 'v1', medium: 'release',
      }))
    },
    intelligence: { answer(input) { inputs.push(input); return answer(input) } },
  })
  const app = env.open()
  const { id: topic } = await create(app, { urls: [repo, official], auto: true, paused: true })
  const { sources } = await show(app, topic)
  const source = sources.find(s => s.url === repo).id
  const grant = { action: 'grant', topic, source, token }
  await assert.rejects(app.call(grant, true), /工作台/)
  await app.call(grant)
  await app.call({ action: 'import', topic, source: sources.find(s => s.url === official).id, content: manualText })
  await app.call({ action: 'update', topic, paused: false })
  await wake(app)
  const view = await settled(app, topic)
  assert.equal(store.size, 1)
  assert.ok(!JSON.stringify(view).includes(token))
  const restricted = view.records.filter(r => r.ref.private)
  assert.deepEqual(restricted.map(r => r.ref.quote.text).sort(), [privateText, manualText].sort())
  const local = await app.call({ action: 'ask', topic, question: goal })
  assert.ok(local.refs.some(r => r.quote.text === privateText))
  const other = (await create(app, { urls: [repo] })).id
  assert.equal((await settled(app, other)).records[0].ref.quote.text, '公开发行版本')
  assert.deepEqual(requests.filter(([, url]) => url === repo), [[topic, repo, token], [other, repo, undefined]])
  assert.ok(requests.filter(([, url]) => url === official).every(([, , value]) => !value))
  await assert.rejects(app.call({ action: 'refresh', topic: other, source }))
  await assert.rejects(app.call({ action: 'refresh', topic, source }, true))
  await assert.rejects(app.call({ action: 'update', topic, resident: true }, true))
  await assert.rejects(app.call({ action: 'update', topic, auto: false }, true))
  for (const record of restricted) {
    await assert.rejects(app.call({ action: 'evidence', topic, event: record.id }, true))
    await assert.rejects(app.call({ action: 'ask', topic, events: [record.id], ai: true, question: goal }))
  }
  const toolView = await app.call({ action: 'show', topic }, true)
  assert.deepEqual(toolView.sources.map(s => s.url), [official])
  assert.deepEqual(toolView.records.map(r => r.excerpt), [publicText])
  const toolAnswer = await app.call({ action: 'ask', topic, question: goal }, true)
  assert.deepEqual(toolAnswer.records.map(r => r.excerpt), [publicText])
  await app.call({ action: 'ask', topic, question: goal, ai: true })
  assert.deepEqual(inputs.map(input => input.records.map(r => r.text)), [[publicText], [publicText]])
  assert.ok(!JSON.stringify(inputs).includes(token))

  await app.call({ action: 'revoke', topic, source })
  assert.equal(store.size, 0)
  const revoked = await show(app, topic)
  assert.ok(revoked.records.find(r => r.ref.source === source).ref.invalid)
  assert.ok(!revoked.latest.some(r => r.ref.source === source))
  requests.length = 0
  const publicAgain = await refresh(app, topic)
  assert.ok(requests.every(([, , value]) => !value))
  assert.ok(publicAgain.latest.some(r => r.ref.quote.text === publicText))
  assert.ok(!JSON.stringify(await app.call({ action: 'show', topic }, true)).includes(privateText))
})

test('每次到期按专题指令规划搜索，证据不变复用摘要，更新后自动整理和手动追问均引用当前原文', async t => {
  const instructions = '请分开说明离线安装与离线启动。'
  const searches = [], inputs = []
  let text = '安装仍需要联网。'
  let model = 'offline-a'
  const env = station(t, {
    reader(s) {
      return s.url === official ? complete(page(official, text))
        : complete(page(mirror, '只有摘要的新闻', { scope: 'summary' }))
    },
    intelligence: {
      research(request) {
        searches.push(request.instructions)
        return { model, query: '离线安装', candidates: [{ url: mirror, title: '新闻线索' }] }
      },
      answer(input) { inputs.push(input); return { ...answer(input), model } },
    },
  })
  const app = env.open()
  const { id: topic } = await create(app, { instructions, auto: true, discoverOnRun: true })
  const initial = await settled(app, topic)
  assert.deepEqual(initial.runs[0].search.found, [mirror])
  assert.equal(initial.summary.model, 'offline-a')
  assert.equal(initial.latest.length, 1)
  assert.ok(initial.records.some(r => r.ref.url === mirror && r.ref.clue))
  env.advance(day)
  await wake(app)
  const stable = await settled(app, topic)
  assert.deepEqual(stable.summary, initial.summary)
  assert.equal(inputs.length, 1)
  model = 'offline-b'
  text = '正式版本已支持离线安装。'
  env.advance(day)
  await wake(app)
  const changed = await settled(app, topic)
  assert.equal(changed.summary.model, 'offline-b')
  assert.equal(changed.summary.lines[0].refs[0].quote.text, text)
  const old = await app.call({ action: 'summary', topic, offset: 1 })
  assert.equal(old.model, 'offline-a')
  assert.ok(old.lines[0].stale)
  const response = await app.call({ action: 'ask', topic, question: '首次安装是否需要联网？', ai: true })
  assert.equal(response.lines[0].refs[0].id, changed.summary.lines[0].refs[0].id)
  assert.deepEqual(searches, [instructions, instructions, instructions])
  assert.deepEqual(inputs.map(input => input.instructions), [instructions, instructions, instructions])
  assert.ok(inputs.every(input => input.records.length === 1 && input.records[0].scope === 'excerpt'))
})

test('搜索失败继续检查固定来源，模型解析失败保留历史摘要和新证据，恢复后可补整理', async t => {
  let searchDown = true, modelDown = false
  let text = '安装前仍需下载软件包。'
  const env = station(t, {
    reader: s => complete(page(s.url, text)),
    intelligence: {
      research() {
        if (searchDown) throw new Error('公开检索服务不可用')
        return { query: '离线', candidates: [] }
      },
      answer(input) {
        if (modelDown) throw new Error('模型未返回有效 JSON')
        return answer(input)
      },
    },
  })
  const app = env.open()
  const { id: topic } = await create(app, { auto: true, discoverOnRun: true })
  const partial = await settled(app, topic)
  assert.equal(partial.runs[0].status, 'partial')
  assert.match(partial.runs[0].searchError, /检索/)
  assert.equal(partial.summary.lines[0].refs[0].quote.text, text)
  searchDown = false
  modelDown = true
  text = '安装包已支持离线部署。'
  env.advance(day)
  await wake(app)
  const failed = await settled(app, topic)
  assert.equal(failed.runs[0].status, 'partial')
  assert.match(failed.runs[0].analysisError, /JSON/)
  assert.ok(failed.topic.pending)
  assert.equal(failed.sources[0].since, env.now())
  assert.equal(failed.summary.created, partial.summary.created)
  assert.ok(failed.summary.lines[0].stale)
  const local = await app.call({ action: 'ask', topic, question: goal })
  assert.equal(local.refs[0].quote.text, text)
  modelDown = false
  env.advance(day)
  await wake(app)
  const recovered = await settled(app, topic)
  assert.ok(!recovered.topic.pending && !recovered.topic.analysisError)
  assert.equal(recovered.summary.lines[0].refs[0].quote.text, text)
  assert.equal(recovered.summary.lines[0].stale, false)
  assert.equal(recovered.summary.created, env.now())
})

test('仅靠搜索的专题能区分搜索异常和没有匹配材料，两者都不生成无依据的摘要', async t => {
  let outage = true, analyses = 0
  const env = station(t, { intelligence: {
    research() {
      if (outage) throw new Error('搜索服务中断')
      return { query: '安装', candidates: [] }
    },
    answer() { analyses++ },
  } })
  const app = env.open()
  const { id } = await create(app, { urls: [], auto: true, discoverOnRun: true })
  const failed = await settled(app, id)
  assert.equal(failed.runs[0].status, 'failed')
  assert.match(failed.runs[0].searchError, /中断/)
  outage = false
  const empty = await refresh(app, id)
  assert.equal(empty.runs[0].status, 'noMaterial')
  assert.equal(analyses, 0)
  assert.equal(empty.summary, null)
  assert.equal(empty.total, 0)
})

test('停用自动整理期间原文有修订，重新启用后到期应补整理失效摘要', async t => {
  let text = '需要联网安装。'
  let calls = 0
  const env = station(t, {
    reader: s => complete(page(s.url, text)),
    intelligence: { answer(input) { calls++; return answer(input) } },
  })
  const app = env.open()
  const { id: topic } = await create(app, { auto: true })
  await settled(app, topic)
  await app.call({ action: 'update', topic, auto: false })
  text = '已支持离线安装。'
  env.advance(day)
  const changed = await refresh(app, topic)
  assert.ok(changed.summary.lines[0].stale)
  assert.equal(calls, 1)
  await app.call({ action: 'update', topic, auto: true })
  env.advance(day)
  await wake(app)
  const current = await settled(app, topic)
  assert.equal(calls, 2, '仍然失效的旧摘要不应被复用')
  assert.equal(current.summary.lines[0].refs[0].quote.text, text)
  assert.equal(current.summary.lines[0].stale, false)
})
