import { createHash } from 'node:crypto'
import { check, text } from './layout.js'
import { tasks } from './tasks.js'

const hint = 'new 新建 | search 搜集 | review 阅读 | organize 整理 | compare 比较 | layout 排版 | component 设计组件 | update 更新 | on / off 连续模式 | list | use | preview | panel | status | detach | start | run'
const aliases = new Map([['start', 'new'], ['run', 'update']])
const errorText = error => error instanceof Error ? error.message : String(error)
const label = p => `「${p.title}」· ${p.code}`

// The workbench uses the same native handler as the composer. Its first line
// pins the intended project, and a stable request id survives an RPC retry.
function parse(rawInput) {
  const [, verb = '', tail = ''] = /^(\S+)(?:\s+([\s\S]*))?$/.exec(rawInput.trim()) || []
  const action = aliases.get(verb) ?? verb
  if (!/^--(?:project|request)\b/.test(tail)) return { action, body: tail }
  const match = /^--project[ \t]+([a-f0-9]{32})[ \t]+--request[ \t]+([a-zA-Z0-9_-]{1,128})[ \t]*(?:(?:\r\n?|\n)([\s\S]*))?$/.exec(tail)
  check(match && (Object.hasOwn(tasks, action) || action === 'on' || action === 'off'), '任务参数不完整，请重新打开 /ob 菜单')
  const [, project, request, body = ''] = match
  return { action, project, request, body: body.trim() }
}

function execute(desk, access, { agent, signal }, { action, body, project: expected, request }) {
  const sid = agent.id
  const current = desk.current(sid)
  if (expected) check(expected === current?.id, '当前对话的关联工程已变化，请重新选择')
  function show(message, intent) {
    const target = expected ? { ...intent, mode: 'stay', project: expected } : intent
    desk.intent(sid, target)
    return message
  }
  const choose = (message, query) => show(message, { mode: 'list', ...(query ? { query } : {}) })
  const panel = (p, message, details = {}) => show(message, { mode: 'panel', ...(p && { project: p.id }), ...details })
  if (!action) {
    const { on, project } = access.status(sid)
    return show(`请选择 /ob 任务。${current ? `当前工程为${label(current)}。` : '可先选择工程或新建。'}每条任务只授权本轮，连续模式${on ? '已开' : '已关'}。`,
      { mode: 'menu', ...(project && { project }), on })
  }
  if (action === 'list') return choose(body ? `查找工程「${body}」` : '请选择观测站工程。', body)
  if (action === 'use' || action === 'preview') {
    if (!body) return choose('请选择工程，或在命令后填写工程名称或编号。')
    let project
    try { project = desk.resolve(body) }
    catch (error) { return choose(errorText(error), body) }
    if (action === 'preview') {
      return show(`只读预览${label(project)}，本对话的关联保持不变。`, { mode: 'preview', project: project.id })
    }
    desk.bind(sid, project.id)
    return panel(project, `本对话已关联${label(project)}。`)
  }
  if (Object.hasOwn(tasks, action)) {
    const creating = action === 'new' && !expected
    if (creating && !body) return choose('请输入 /ob new 目标，或在面板中新建工程。')
    if (!creating && !current) return choose('请先选择要运行的工程。')
    check(current?.routine?.sessionId !== sid, '这是专用定时对话，请在普通对话中提交任务。')
    check(!body.includes('[ob-ref:'), '引用只能随普通消息发送，本次没有提交工程任务。')
    const prompt = text(body || current?.goal || '', creating ? 16000 : 18000, true)
    // A reconnect can outlive the command cache. Only match this conversation,
    // task and project, and never grant another turn for the recorded request.
    const prior = request && current?.runs?.find(run=>run.sessionId===sid && run.requestId===request)
    if (prior) {
      check(prior.task===action && prior.prompt.replace(/\r\n?/g,'\n')===prompt.replace(/\r\n?/g,'\n'),'此请求已用于另一项操作，请重新提交。')
      check(!['cancelled','failed'].includes(prior.status),'上一次任务已停止或失败，请查看运行记录后重试。')
      return panel(current,`${label(current)}已收到这次任务，可在工程内查看进度。`,{runId:prior.id})
    }
    const skill = access.skill(action)
    const project = creating ? desk.create({ goal: prompt, origin: 'command' }) : current
    if (creating) desk.bind(sid, project.id)
    const run = access.queue(agent, { task: action, project, prompt, signal, skill, requestId: request })
    return panel(project, `${creating ? '已新建并关联' : ''}${label(project)}的${tasks[action].title}任务已排队，可在工程内查看进度。`,
      { runId: run.id, on: access.status(sid).on })
  }
  check(!body && ['on', 'off', 'detach', 'panel', 'status'].includes(action), `用法 /ob ${hint}`)
  if (action === 'detach') {
    desk.bind(sid, null)
    return choose('本对话已解除关联，原工程保留，待处理授权已撤销。')
  }
  if (action === 'off') {
    access.clear(sid)
    return panel(current, '本对话连续模式已关闭，待处理和当前任务的权限已撤销。', { on: false })
  }
  if (!current) return choose('本对话尚未关联工程，请选择工程。')
  if (action === 'on') {
    access.enable(agent, current)
    return panel(current, `已为本对话的${label(current)}开启连续模式。后续用户消息可按任务使用工程工具，发送 /ob off 立即关闭。`, { on: true })
  }
  const { on } = access.status(sid)
  const state = current.runs?.[0]?.status
  const status = { running: '已提交，等待完成', completed: '已完成', failed: '失败', cancelled: '已取消' }[state] || '尚未运行'
  return panel(current, `当前工程${label(current)}${current.archived ? '（已归档）' : ''} · 最近一轮${status} · 连续模式${on ? '已开' : '已关'}。`, { on })
}

export function registerCommands(ctx, desk, access) {
  // Both native spellings share replay protection. A retry must not rebind,
  // change the mode again, create another project or enqueue another turn.
  const recent = new Map()
  const admissions = new WeakMap()
  function handler(name, invocation) {
    const { agent, commandId, rawInput = '', signal } = invocation
    let key, result, hash
    try {
      access.checkAgent(agent)
      const entry = admissions.get(agent.session)
      check(entry && entry.name === name && entry.commandId === commandId && entry.args === rawInput,
        '请使用 DSH 原生 /ob 命令提交任务')
      admissions.delete(agent.session)
      const request = parse(rawInput)
      key = JSON.stringify([agent.id, request.request ? 'menu' : 'command', request.request || commandId])
      hash = createHash('sha256').update(JSON.stringify([request.action,request.project,request.body.replace(/\r\n?/g,'\n')])).digest('hex')
      const previous = recent.get(key)
      if (previous) {
        return previous.hash === hash ? previous.result : { kind: 'error', text: '此请求已用于另一项操作，请重新提交。' }
      }
      check(!signal?.aborted, '命令已取消。')
      result = { kind: 'success', text: execute(desk, access, invocation, request) }
    } catch (error) {
      result = { kind: 'error', text: errorText(error) }
    }
    if (key) {
      if (recent.size >= 2048) recent.delete(recent.keys().next().value)
      recent.set(key, { hash, result })
    }
    return result
  }
  function mount(scope) {
    // Commands.execute appends this record synchronously, immediately before
    // the native handler. Read live events only, never a replayed transcript.
    const stop = scope.on('session/event', (session, { type, data }) => {
      if (type === 'command/run' && data.source?.kind === 'user' && data.commandId
        && ['ob', 'observatory'].includes(data.name)) admissions.set(session, data)
      if (type === 'command/done' && admissions.get(session)?.commandId === data.commandId) admissions.delete(session)
    })
    const undo = ['ob', 'observatory'].map(name => scope.commands.register({
      name, description: name === 'ob' ? '观测站 · 打开任务菜单或运行一条工程任务' : '观测站 · /ob 兼容命令', input: { hint },
      handler: invocation => handler(name, invocation),
    }))
    return () => { stop(); for (const remove of undo) remove() }
  }
  if (typeof ctx.inject !== 'function') return mount(ctx)
  const fiber = ctx.inject(['commands'], mount)
  return () => fiber.dispose()
}
