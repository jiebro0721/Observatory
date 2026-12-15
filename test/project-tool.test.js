import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { registerCommands } from '../server/commands.js'
import { registerProjectTool } from '../server/project-tool.js'
import { Workbench } from '../server/workbench.js'

function fixture(t) {
  const parent = resolve(tmpdir())
  const dir = mkdtempSync(join(parent, 'observatory-project-tool-'))
  let now = 1000, sequence = 0
  const desk = new Workbench(dir, () => ++now)
  const active = {}
  const register = key => definition => {
    active[key] = definition
    return () => { delete active[key] }
  }
  const ctx = {
    tools: { register: register('tool') }, commands: { register: register('command') },
    systemPrompt: { context: register('context') },
  }
  const routines = { assertSession: () => assert.fail('普通对话不应检查定时任务') }
  const removeTool = registerProjectTool(ctx, desk, routines)
  const removeCommands = registerCommands(ctx, desk)
  t.after(async () => {
    try {
      removeTool()
      await removeCommands()
      assert.deepEqual(active, {})
    } finally {
      desk.close()
      assert.equal(dirname(dir), parent)
      rmSync(dir, { recursive: true, maxRetries: 3 })
    }
  })

  function session(id) {
    const inbox = []
    const agent = { id, followup(message) { inbox.push(message) } }
    const prompt = () => active.context.text({ agent, session: { id } })
    async function call(action, args, signal = new AbortController().signal) {
      const input = { action, ...args }
      const value = await active.tool.execute(input, { agent, signal })
      const [block] = active.tool.output.render(input, value)
      assert.equal(block.type, 'text')
      const rendered = JSON.parse(block.text)
      assert.deepEqual(rendered, value)
      return rendered
    }
    function command(rawInput) {
      const result = active.command.handler({ agent, rawInput, commandId: String(++sequence) })
      assert.equal(result.kind, 'success', result.text)
      return result.text
    }
    function queue(rawInput) {
      command(rawInput)
      assert.equal(inbox.length, 1)
      // Use the identifiers actually sent to the Agent, even if the binding later changes.
      const text = inbox.shift().content[0].text
      assert.ok(text.includes(active.tool.name))
      const { project, runId } = JSON.parse(text.match(/\{[^{}\n]+\}/)[0])
      assert.equal(desk.get(project).runs[0].id, runId)
      return { project, runId }
    }
    return { id, command, queue, prompt, call }
  }
  const edit = (project, action, data) => desk.action({ project, action, revision: desk.get(project).revision, ...data })
  return { desk, edit, session, routines, ...active }
}

const answer = n => ({ title: `拼图 ${n}`, url: `https://www.zhihu.com/question/42/answer/${n}` })
const video = n => ({ url: `https://www.bilibili.com/video/BV1ys411472E/?p=${n}` })

test('同名工程按对话隔离，预览不切换，绑定同一工程也不能接管另一段对话的轮次', async t => {
  const { desk, session } = fixture(t)
  const a = session('a'), b = session('b')
  const first = a.queue('start 拼图证明'), second = b.queue('start 拼图证明')
  assert.notEqual(first.project, second.project)
  b.command(`preview ${desk.get(first.project).code}`)
  assert.equal(desk.intent(b.id).mode, 'preview')
  assert.ok(a.prompt().includes(first.project) && !a.prompt().includes(second.project))
  assert.ok(b.prompt().includes(second.project) && !b.prompt().includes(first.project))
  assert.equal((await b.call('current')).project, second.project)
  await assert.rejects(b.call('read', { project: first.project }), /工程/)
  b.command(`use ${desk.get(first.project).code}`)
  const before = desk.get(first.project)
  for (const action of ['current', 'read', 'collect', 'finish']) {
    const input = action === 'collect' ? { ...first, items: [answer(1)] } : first
    await assert.rejects(b.call(action, input), /轮次|对话/)
  }
  assert.deepEqual(desk.get(first.project), before)
  await a.call('collect', { ...first, items: [answer(1)] })
  assert.equal((await b.call('read')).records[0].url, answer(1).url)
  assert.equal((await b.call('read', second)).total, 0)
})

test('解绑、改选和再次排队后，迟到的读写与结束仍使用原消息中的工程和轮次', async t => {
  const { desk, session } = fixture(t)
  const chat = session('chat')
  const first = chat.queue('start 原工程')
  chat.command('detach')
  assert.equal(chat.prompt(), '')
  await assert.rejects(chat.call('current'), /工程/)
  await assert.rejects(chat.call('begin', { project: first.project }), /工程/)
  assert.equal((await chat.call('current', first)).runId, first.runId)
  await chat.call('collect', { ...first, items: [answer(1)] })

  const next = desk.create({ title: '新工程' })
  chat.command(`use ${next.code}`)
  const second = chat.queue('run 新一轮')
  assert.equal(second.project, next.id)
  const before = desk.get(next.id)
  await assert.rejects(chat.call('collect', { ...first, project: next.id, items: [answer(2)] }), /轮次/)
  await assert.rejects(chat.call('read', { runId: first.runId }), /轮次|工程/)
  await chat.call('collect', { ...first, items: [answer(2)] })
  assert.equal((await chat.call('read', first)).total, 2)
  await chat.call('finish', { ...first, summary: '已收两条' })
  const saved = desk.get(first.project)
  assert.deepEqual(saved.records.map(r => r.runId), [first.runId, first.runId])
  assert.partialDeepStrictEqual(saved.runs[0], { status: 'completed', added: 2, summary: '已收两条' })
  assert.deepEqual(desk.current(chat.id), before)
  assert.ok(chat.prompt().includes(next.id) && !chat.prompt().includes(first.project))
})

test('缺少真实会话、参数无效或信号取消时拒绝操作并保留原轮次', async t => {
  const { desk, session, tool, command, context } = fixture(t)
  assert.equal(tool.name, 'observatory_project')
  assert.equal(tool.host, 'independent')
  assert.equal(tool.parameters.additionalProperties, false)
  assert.ok(!Object.hasOwn(tool.parameters.properties, 'sessionId'))
  const chat = session('chat')
  const target = chat.queue('start 几何')
  const before = desk.get(target.project)
  assert.equal(command.handler({ rawInput: 'start 未知对话' }).kind, 'error')
  assert.equal(context.text({ session: { id: chat.id } }), '')
  for (const exec of [undefined, { session: { id: chat.id } }, { agent: {} }, { agent: { id: ' ' } }]) {
    await assert.rejects(tool.execute({ action: 'read', ...target }, exec), /对话/)
    await assert.rejects(tool.execute({ action: 'finish', ...target }, exec), /对话/)
  }
  await assert.rejects(chat.call('finish', { ...target, sessionId: chat.id }), /对话|操作/)
  await assert.rejects(chat.call('begin', { project: before.code }), /工程/)
  await assert.rejects(chat.call('begin', target), /已开始|runId/)
  await assert.rejects(chat.call('finish', { project: target.project }), /runId/)
  await assert.rejects(chat.call('finish', { ...target, failed: 'false' }), /failed|布尔/)
  await assert.rejects(chat.call('archive', target), /操作/)
  await assert.rejects(chat.call('finish', target, AbortSignal.abort()), { name: 'AbortError' })
  assert.deepEqual(desk.get(target.project), before)
  assert.equal(desk.overview().projects.length, 1)
})

test('首页草稿等用户发送后再开轮，按实际消息记录要求，仅使用获准的个人组件', async t => {
  const { desk, session, edit } = fixture(t)
  const chat = session('home')
  const { id: project } = desk.action({ action: 'create', origin: 'home', goal: '初始草稿', template: 'blank' })
  desk.action({ action: 'bind', project, sessionId: chat.id })
  const library = desk.action({ action: 'component.save', libraryRevision: desk.overview().library.revision,
    component: { title: '摘录卡', kind: 'cards', fields: ['title', 'url'], density: 'compact', accent: false, limit: 5 } })
  const [custom] = library.components
  assert.match(chat.prompt(), /实际发送/)
  assert.ok(!(await chat.call('current')).allowed.some(w => w.type === custom.id))
  assert.deepEqual(desk.get(project).runs, [])
  edit(project, 'settings', { allowed: [custom.id], instructions: '保留原件' })
  const args = { project, prompt: '只整理课堂例题' }
  const view = await chat.call('begin', args)
  assert.deepEqual(view.allowed, [{ type: custom.id, title: custom.title }])
  assert.equal(view.instructions, '保留原件')
  assert.doesNotMatch(chat.prompt(), /实际发送/)
  await chat.call('layout', { project: view.project, runId: view.runId, revision: view.revision,
    columns: 1, widgets: [{ type: view.allowed[0].type }], reason: '展示课堂例题' })
  const saved = desk.get(project)
  assert.equal(saved.goal, '初始草稿')
  assert.equal(saved.runs[0].prompt, args.prompt)
  assert.deepEqual(saved.layout.widgets[0].component, custom)
})

test('本轮按渠道收紧上限，翻页、重试与修订共用计数，下一轮恢复工程设置', async t => {
  const { desk, session } = fixture(t)
  const chat = session('chat')
  const p = desk.create({ title: '拼图', limits: { 知乎: 20, B站: 3 } })
  chat.command(`use ${p.code}`)
  await assert.rejects(chat.call('begin', { project: p.id, limits: [{ channel: '知乎', max: 21 }] }), /放宽/)
  assert.deepEqual(desk.get(p.id), p)
  const { runId } = await chat.call('begin', { project: p.id, limits: [{ channel: 'bilibili', max: 1 }] })
  const run = (action, data) => chat.call(action, { project: p.id, runId, ...data })
  const limited = await run('limits', { limits: [{ channel: 'zhihu', max: 12 }, { channel: '校刊', max: 2 }] })
  assert.deepEqual(limited.limits, { 知乎: 12, B站: 1, 校刊: 2 })
  await assert.rejects(run('limits', { limits: [{ channel: '知乎', max: 5 }, { channel: 'B 站', max: 2 }] }), /放宽/)
  assert.deepEqual((await run('current')).limits, limited.limits)

  const answers = Array.from({ length: 13 }, (_, i) => answer(i + 1))
  const page = [...answers.slice(0, 8), video(1)]
  await assert.rejects(run('collect', { items: Array.from({ length: 61 }, (_, i) => answer(i + 1)) }), /60/)
  assert.deepEqual((await run('collect', { items: page })).counts, { 知乎: 8, B站: 1 })
  assert.equal((await run('collect', { items: page })).report.skipped, 9)
  const text = '内容'.repeat(600)
  const items = [{ ...answer(1), text }, { ...video(2), channel: '网页' }, ...answers.slice(8)]
  const result = await run('collect', { items })
  assert.partialDeepStrictEqual(result, { added: 13, updated: 1, counts: { 知乎: 12, B站: 1 },
    report: { added: 4, updated: 1, limited: 2, skipped: 0 } })
  const first = await run('read'), last = await run('read', { offset: 12 })
  assert.equal(first.total, 13)
  assert.equal(first.records.length, 12)
  assert.equal(last.records.length, 1)
  assert.equal(new Set([...first.records, ...last.records].map(r => r.id)).size, 13)
  assert.equal(first.records[0].text.length, 900)
  assert.equal((await run('read', { record: first.records[0].id })).records[0].text, text)
  assert.equal((await run('read', { query: '拼图' })).total, 12)
  await run('finish')
  const saved = desk.get(p.id)
  assert.deepEqual(saved.records.map(r => r.url), [...page, ...answers.slice(8, 12)].map(r => r.url))
  assert.partialDeepStrictEqual(saved.runs[0], { added: 13, updated: 1, limited: 2, skipped: 9 })
  const next = await chat.call('begin', { project: p.id })
  assert.deepEqual(next.limits, p.limits)
  assert.deepEqual(next.counts, {})
  const retry = await chat.call('collect', { project: p.id, runId: next.runId, items: [answer(13), video(2)] })
  assert.deepEqual(retry.counts, { 知乎: 1, B站: 1 })
})

test('排版拒绝旧版本、移动锁定或未授权组件、删除手写笔记，允许的改动可撤销', async t => {
  const { desk, edit, session } = fixture(t)
  const chat = session('chat')
  const target = chat.queue('start 讲义')
  const { project } = target
  const withNote = edit(project, 'widget.add', { type: 'notes' })
  const [card, timeline, note] = withNote.layout.widgets.map(({ id }) => ({ id }))
  edit(project, 'layout', { layout: { columns: 2, widgets: [
    { ...card, locked: true }, timeline, { ...note, content: '我的手记' },
  ] } })
  const stale = await chat.call('current', target)
  const before = edit(project, 'settings', { allowed: ['cards', 'notes', 'table'] })
  const current = await chat.call('current', target)
  assert.deepEqual(current.widgets.map(w => [w.fixed, w.keep]), [[true, false], [true, false], [false, true]])
  assert.deepEqual(current.allowed.map(w => w.type), ['cards', 'notes', 'table'])
  const table = { type: 'table', title: '对照' }
  const layout = (widgets, extra) => chat.call('layout', { ...target, revision: current.revision,
    columns: current.columns, reason: '添加对照表', widgets, ...extra })
  const valid = [card, timeline, table, note]
  await assert.rejects(layout(valid, { revision: stale.revision }), /更新/)
  await assert.rejects(layout([note, timeline, card]), /位置/)
  await assert.rejects(layout([card, note, timeline]), /位置/)
  await assert.rejects(layout([...valid, { type: 'timeline' }]), /未获授权/)
  await assert.rejects(layout(valid, { columns: 1 }), /列数/)
  await assert.rejects(layout([card, timeline]), /手写/)
  assert.deepEqual(desk.get(project), before)
  const result = await layout(valid)
  const saved = desk.get(project)
  assert.equal(result.revision, saved.revision)
  assert.deepEqual(saved.layout.widgets.map(w => w.type), ['cards', 'timeline', 'table', 'notes'])
  assert.equal(saved.layout.widgets[3].content, '我的手记')
  assert.partialDeepStrictEqual(saved.history[0], { by: 'agent', reason: '添加对照表', layout: before.layout })
  assert.deepEqual(edit(project, 'undo').layout, before.layout)
})

test('完成、失败和手动取消的轮次均拒绝迟到的读写及重复结束，新轮次不受影响', async t => {
  const { desk, edit, session } = fixture(t)
  const chat = session('chat')
  const done = chat.queue('start 运行记录')
  const { project } = done
  await chat.call('finish', done)
  const failed = chat.queue('run')
  await chat.call('finish', { ...failed, failed: true, summary: '未能访问' })
  const stopped = chat.queue('run')
  edit(project, 'run.stop', { runId: stopped.runId })
  const live = chat.queue('run')
  const before = desk.get(project)
  assert.deepEqual(before.runs.map(r => r.status), ['running', 'cancelled', 'failed', 'completed'])
  assert.equal(before.runs[2].summary, '未能访问')
  for (const target of [done, failed, stopped]) {
    await assert.rejects(chat.call('read', target), /轮次|结束/)
    await assert.rejects(chat.call('collect', { ...target, items: [answer(1)] }), /轮次|结束/)
    await assert.rejects(chat.call('finish', target), /轮次|结束/)
  }
  assert.deepEqual(desk.get(project), before)
  assert.equal((await chat.call('collect', { ...live, items: [answer(1)] })).added, 1)
  edit(project, 'archive')
  assert.equal(chat.prompt(), '')
  await assert.rejects(chat.call('current', live), /工程|归档/)
  edit(project, 'archive')
  assert.equal(desk.get(project).runs[0].status, 'cancelled')
  await assert.rejects(chat.call('finish', live), /轮次|结束/)
})

test('定时对话每次都校验宿主任务，失效、替换或移除后旧轮次不可用，普通对话仍可访问', async t => {
  const { desk, session, routines } = fixture(t)
  const timer = session('timer'), chat = session('chat')
  const { project } = chat.queue('start 每日跟进')
  desk.setRoutine(project, { id: 'daily', sessionId: timer.id })
  const checks = []
  let valid = true
  routines.assertSession = async (...args) => {
    checks.push(args)
    if (!valid) throw new Error('宿主计划已失效')
  }
  const { runId } = await timer.call('begin', { project })
  const target = { project, runId }
  await timer.call('collect', { ...target, items: [answer(1)] })
  const before = desk.get(project)
  assert.equal(before.runs[0].routine, 'daily')
  valid = false
  for (const action of ['current', 'read', 'collect', 'finish']) {
    const input = action === 'collect' ? { ...target, items: [answer(2)] } : target
    await assert.rejects(timer.call(action, input), /宿主计划已失效/)
  }
  assert.deepEqual(desk.get(project), before)
  assert.equal((await chat.call('read')).total, 1)
  assert.deepEqual(checks, Array(6).fill([project, timer.id]))
  valid = true
  desk.setRoutine(project, { id: 'weekly', sessionId: timer.id })
  await assert.rejects(timer.call('finish', target), /定时任务/)
  desk.setRoutine(project, null)
  assert.equal(timer.prompt(), '')
  await assert.rejects(timer.call('collect', { ...target, items: [answer(2)] }), /定时任务/)
  assert.deepEqual(desk.get(project).records, before.records)
})

test('定时开轮等待核验期间，同一会话换了任务也不能沿用旧任务的核验结果', async t => {
  const { desk, session, routines } = fixture(t)
  const timer = session('timer')
  const { id: project } = desk.create({ title: '更换计划' })
  desk.setRoutine(project, { id: 'daily', sessionId: timer.id })
  const gate = Promise.withResolvers()
  let checked
  routines.assertSession = id => {
    checked = desk.get(id).routine.id
    return gate.promise
  }
  const pending = timer.call('begin', { project })
  assert.equal(checked, 'daily')
  const changed = desk.setRoutine(project, { id: 'weekly', sessionId: timer.id })
  gate.resolve()
  await assert.rejects(pending, /定时|任务|变更|更改/)
  assert.deepEqual(desk.get(project), changed)
})

test('等待定时任务核验时取消工具调用或停止轮次，核验通过也不提交', async t => {
  const { desk, edit, session, routines } = fixture(t)
  const timer = session('timer')
  const { id: project } = desk.create({ title: '定时跟进' })
  desk.setRoutine(project, { id: 'daily', sessionId: timer.id })
  routines.assertSession = async () => {}
  const { runId } = await timer.call('begin', { project })
  const before = desk.get(project)
  const input = { project, runId, items: [answer(1)] }
  const controller = new AbortController()
  const gate = Promise.withResolvers()
  routines.assertSession = () => gate.promise
  const aborted = timer.call('collect', input, controller.signal)
  const stopped = timer.call('collect', input)
  controller.abort()
  const cancelled = edit(project, 'run.stop', { runId })
  gate.resolve()
  await Promise.all([
    assert.rejects(aborted, { name: 'AbortError' }),
    assert.rejects(stopped, /轮次|结束/),
  ])
  assert.deepEqual(desk.get(project), cancelled)
  assert.deepEqual(cancelled.records, before.records)
})
