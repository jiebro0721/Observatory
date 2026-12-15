import test from 'node:test'
import assert from 'node:assert/strict'
import { queueProject, registerCommands } from '../server/commands.js'

const first = { id: 'a'.repeat(32), code: 'G7K2', title: '图解 甲', goal: '{{secret}}', runs: [{ status: 'completed' }] }
const second = { id: 'b'.repeat(32), code: 'M8P4', title: '图解 乙' }

function fixture() {
  const bindings = new Map(), intents = new Map(), runs = [], failed = [], created = [], messages = []
  const desk = {
    current: id => bindings.get(id) || null,
    resolve(selector) {
      const found = [first, second].find(p => p.code === selector || p.title === selector)
      if (!found) throw new Error('无法唯一定位工程。')
      return found
    },
    create(data) { created.push(data); return first },
    bind: (session, project) => bindings.set(session, [first, second].find(p => p.id === project)),
    intent: (session, request) => intents.set(session, request),
    start(project, session, prompt) {
      const run = { id: `run-${runs.length + 1}`, project, session, prompt }
      runs.push(run)
      return run
    },
    fail: (...args) => failed.push(args),
  }
  const agent = { id: 'chat', followup: message => messages.push(message) }
  const active = {}
  const install = name => definition => {
    active[name] = definition
    return () => { delete active[name] }
  }
  const ctx = { commands: { register: install('command') }, systemPrompt: { context: install('context') } }
  const dispose = registerCommands(ctx, desk)
  let count = 0
  const invoke = (rawInput, extra) => active.command.handler({ agent, rawInput, commandId: String(++count), ...extra })
  return { active, desk, invoke, dispose, agent, intents, bindings, runs, failed, created, messages }
}

test('注册自由输入命令，支持空命令、关键词和未绑定时的选择器', async () => {
  const f = fixture()
  assert.equal(f.active.command.name, 'observatory')
  assert.match(f.active.command.input.hint, /start/)
  for (const raw of ['', ' panel', 'status', ' run', 'start  ', 'preview', 'use']) {
    assert.equal(f.invoke(raw).kind, 'success')
    assert.deepEqual(f.intents.get('chat'), { mode: 'list' })
  }
  f.invoke(' list  拼图 证明 ')
  assert.deepEqual(f.intents.get('chat'), { mode: 'list', query: '拼图 证明' })
  assert.deepEqual([f.created, f.runs, f.messages], [[], [], []])
  await f.dispose()
  assert.deepEqual(f.active, {})
})

test('按实际对话隔离工程，预览和重名只改变视图，解除关联不影响另一段对话', () => {
  const f = fixture()
  const other = { id: 'other' }
  f.invoke(' use 图解 甲')
  f.invoke('use M8P4', { agent: other })
  assert.deepEqual(f.intents.get('chat'), { mode: 'panel', project: first.id })
  f.invoke('preview M8P4')
  assert.deepEqual(f.intents.get('chat'), { mode: 'preview', project: second.id })
  assert.match(f.invoke('use 图解').text, /无法唯一/)
  assert.deepEqual(f.intents.get('chat'), { mode: 'list', query: '图解' })
  assert.match(f.invoke('status').text, /G7K2.*已完成/)
  assert.equal(f.desk.current('chat'), first)
  const { text, interpolate } = f.active.context
  assert.equal(interpolate, false)
  assert.equal(text({ session: { id: 'chat' } }), '')
  assert.equal(text({ agent: other, session: { id: 'chat' } }), '')
  const current = text({ agent: f.agent })
  assert.ok(current.includes(first.id))
  assert.doesNotMatch(current, /图解|secret|M8P4/)
  f.invoke('detach')
  assert.equal(text({ agent: f.agent }), '')
  assert.ok(text({ agent: other }).includes(second.id))
  f.desk.current = () => { throw new Error('catalog offline') }
  assert.equal(text({ agent: other }), '')
  assert.deepEqual(f.messages, [])
})

test('同一命令只投递一次，多行任务和写入目标在切换工程后仍固定', () => {
  const f = fixture()
  const goal = '整理拼图证明\n只收 5 条'
  const start = () => f.invoke(` start ${goal}`, { commandId: 'same' })
  assert.match(start().text, /已排队/)
  f.invoke('use M8P4')
  start()
  assert.deepEqual(f.created, [{ goal, origin: 'command' }])
  assert.equal(f.messages.length, 1)
  assert.equal(f.desk.current('chat'), second)
  const [message] = f.messages
  assert.equal(message.role, 'user')
  assert.deepEqual(message.source, { kind: 'user' })
  assert.equal(message.content[0].type, 'text')
  const { text } = message.content[0]
  assert.equal(text.split(goal).length, 2)
  for (const field of ['observatory_project', 'current', 'collect', 'finish', 'layout', 'runId', first.id, f.runs[0].id]) {
    assert.ok(text.includes(field), field)
  }
  assert.ok(!text.includes(second.id))
  f.invoke('run 只整理已有材料')
  f.invoke('run')
  assert.equal(f.runs[1].prompt, '只整理已有材料')
  assert.equal(f.runs[2].project, second.id)
  assert.match(f.runs[2].prompt, /上限/)
  assert.equal(new Set(f.messages.map(m => m.id)).size, 3)
  assert.equal(f.created.length, 1)
})

test('取消、会话缺失或无效命令不得写入，归档工程不得排队', () => {
  const f = fixture()
  assert.equal(f.invoke('start abc', { signal: AbortSignal.abort() }).kind, 'error')
  assert.equal(f.invoke('start abc', { agent: {} }).kind, 'error')
  assert.equal(f.invoke('detach G7K2').kind, 'error')
  assert.equal(f.invoke('oops').kind, 'error')
  assert.throws(() => queueProject(f.desk, f.agent, { ...first, archived: true }), /归档/)
  assert.throws(() => queueProject(f.desk, f.agent, { id: first.code }), /编号/)
  assert.equal(f.bindings.size + f.created.length + f.runs.length + f.intents.size, 0)
  f.bindings.set('chat', { ...first, routine: { sessionId: 'chat' } })
  assert.equal(f.invoke('start 新任务').kind, 'error')
  assert.equal(f.created.length, 0)
})

test('界面复用排队入口，投递失败按原工程和轮次记录原因，不自动重试', () => {
  const f = fixture()
  assert.equal(queueProject(f.desk, f.agent, first, '更新'), f.runs[0])
  f.agent.followup = () => { throw new Error('inbox unavailable') }
  const error = f.invoke('start 新任务')
  assert.equal(error.kind, 'error')
  assert.match(error.text, /inbox unavailable/)
  assert.deepEqual(f.failed, [[first.id, 'run-2', 'inbox unavailable']])
  assert.equal(f.desk.current('chat'), first)
  delete f.agent.followup
  assert.equal(f.invoke('run').kind, 'error')
  assert.equal(f.failed[1][1], 'run-3')
  assert.equal(f.messages.length, 1)
})

test('可选服务独立激活，Cordis 子上下文拥有注册和释放', async () => {
  const callbacks = new Map(), removed = []
  const ctx = { inject([key], install) {
    let undo
    callbacks.set(key, service => { undo = install({ [key]: service }) })
    return { async dispose() { undo?.(); callbacks.delete(key) } }
  } }
  const dispose = registerCommands(ctx, {})
  assert.deepEqual([...callbacks.keys()], ['commands', 'systemPrompt'])
  callbacks.get('commands')({ register: command => () => removed.push(command.name) })
  await dispose()
  assert.deepEqual(removed, ['observatory'])
  assert.equal(callbacks.size, 0)
  await registerCommands({}, {})()
})
