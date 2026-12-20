import { createHash } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { check, text } from './layout.js'
import { controls, restrictions, tasks } from './tasks.js'
import { normalizeIncrement } from './budget.js'

const inactive = '当前对话尚未开启观测站。请先发送 /ob on，本次未执行任务。'
const errorText = error => error instanceof Error ? error.message : String(error)
const label = p => `「${p.title}」· ${p.code}`

// The workbench uses the same native handler as the composer. Its first line
// pins the intended project, and a stable request id survives an RPC retry.
function parse(rawInput) {
  const [, action = '', tail = ''] = /^(\S+)(?:\s+([\s\S]*))?$/.exec(rawInput.trim()) || []
  if (!/^--(?:project|request|selection)\b/.test(tail)) return { action, body: tail }
  const match = /^--project[ \t]+([a-f0-9]{32})[ \t]+--request[ \t]+([a-zA-Z0-9_-]{1,128})(?:[ \t]+--selection[ \t]+([^\s]+))?[ \t]*(?:(?:\r\n?|\n)([\s\S]*))?$/.exec(tail)
  check(match && (Object.hasOwn(tasks, action) || action === 'on' || action === 'off'), '任务参数不完整，请重新打开工程任务菜单')
  const [, project, request, ids, body = ''] = match
  if (!ids) return { action, project, request, body: body.trim() }
  // A menu selection pins record versions, independently of the widgets that
  // displayed them. Never parse selectors out of task prose or chat quotes.
  const invalid = '请选择有效的资料范围'
  const entries = ids.split(',')
  check(action === 'organize' && entries.length <= 100, invalid)
  const seen = new Set()
  const selection = entries.map(entry=>{
    const [, id, number] = /^([a-zA-Z0-9_-]{1,128}):([1-9]\d*)$/.exec(entry) || []
    const version = Number(number)
    check(id && Number.isSafeInteger(version) && !seen.has(id), invalid)
    seen.add(id)
    return {id, version}
  })
  return { action, project, request, selection, body: body.trim() }
}

// Only a command prefix at the start of a new, unquoted line is a delimiter.
// An on request or a project-pinned form owns its entire body, including /ob.
function parseBatch(raw, first) {
  if (first.project || first.action === 'on') return [first]
  const chunks = []
  let start = 0, fence
  for (const match of raw.matchAll(/^[^\r\n]+/gm)) {
    const line = match[0]
    const marker = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1]
    if (fence) {
      if (marker?.startsWith(fence) && line.trim() === marker) fence = undefined
      continue
    }
    if (marker) { fence = marker; continue }
    const prefix = /^\/ob(?=\s|$)/.exec(line)
    if (!prefix) continue
    chunks.push(raw.slice(start, match.index))
    start = match.index + prefix[0].length
  }
  if (!chunks.length) return [first]
  const steps = [...chunks, raw.slice(start)].map(parse)
  for (const [i, step] of steps.entries()) {
    check(Object.hasOwn(tasks, step.action) && !step.project && (i === 0 || step.action !== 'new'),
      '多条任务请逐行写 /ob 任务名；新建只能在首行，开关、管理和追加命令请单独发送。本次均未执行。')
  }
  return steps
}

function parseIncrement(body) {
  if (!body) return
  check(/^\d+[ \t]+\d+[ \t]+\d+$/.test(body), '用法：/ob extend [查询数 原文数 分钟数]，例如 /ob extend 5 10 2。省略数字追加原档。')
  const [queries,fetches,minutes] = body.split(/\s+/).map(Number)
  return normalizeIncrement({queries,fetches,minutes})
}

function execute(desk, access, { agent, signal, rawInput }, first) {
  const { action, body, project: expected, request } = first
  const sid = agent.id
  check(action, '缺少观测站命令参数。')
  check(Object.hasOwn(tasks,action) || Object.hasOwn(controls,action), '没有这个观测站命令。请发送 /ob on 查看全部命令。')
  const current = desk.current(sid)
  if (expected) check(expected === current?.id, '当前对话的关联工程已变化，请重新选择')
  function show(message, intent) {
    const target = expected ? { ...intent, mode: 'stay', project: expected } : intent
    desk.intent(sid, target)
    return message
  }
  const choose = (message, query) => show(message, { mode: 'list', ...(query ? { query } : {}) })
  const panel = (p, message, details = {}) => show(message, { mode: 'panel', ...(p && { project: p.id }), ...details })
  if (action === 'off') {
    check(!body, '请单独发送 /ob off。')
    access.clear(sid)
    return show('观测站已在当前对话关闭，待处理和当前任务的权限已撤销。', {mode:'stay',on:false})
  }
  check(current?.routine?.sessionId !== sid, '这是专用定时对话，请在普通对话中提交任务。')
  if (action === 'on') {
    access.advise(agent, text(body, 18000), false, signal, !!expected)
    return show('已提交开启请求，命令说明送达后生效。本条仅提供说明与推荐，不执行任务。', {mode:'stay',on:access.status(sid).on})
  }
  if (!access.status(sid).on) {
    const request = text(body, 18000)
    const intent = action==='new' && request ? request : `/ob ${action}${request ? ' '+request : ''}`
    access.advise(agent, intent, true, signal)
    throw new Error(inactive)
  }
  const batch = parseBatch(rawInput.trim(), first)
  if (action === 'extend') {
    const run = access.extend(agent, current, parseIncrement(body), signal)
    return show(`已追加搜索预算。累计上限：${run.budget.limits.queries} 次查询、${run.budget.limits.fetches} 次原文访问、${run.budget.limits.minutes} 分钟。`,
      {mode:'stay', project:current.id, runId:run.id})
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
    const goal = creating ? batch[0].body : current.goal
    const steps = batch.map(({action: task, body: requirement, selection}, i) => {
      check(!requirement.includes('[ob-ref:'), '引用只能随普通消息发送，本次没有提交工程任务。')
      check(task!=='organize' || requirement || selection, '请指定要整理的资料，或明确填写全部资料。')
      const prompt = requirement || (selection ? '为所选资料撰写资料说明' : goal)
      return {task, selection, prompt:text(prompt, creating && !i ? 16000 : 18000, true)}
    })
    const [{prompt}] = steps
    // A reconnect can outlive the command cache. Only match this conversation,
    // task and project, and never grant another turn for the recorded request.
    const prior = request && current?.runs?.find(run=>run.sessionId===sid && run.requestId===request)
    if (prior) {
      check(prior.task===action && isDeepStrictEqual(prior.selection,first.selection) && prior.prompt.replace(/\r\n?/g,'\n')===prompt.replace(/\r\n?/g,'\n'),'此请求已用于另一项操作，请重新提交。')
      check(!['cancelled','failed'].includes(prior.status),'上一次任务已停止或失败，请查看运行记录后重试。')
      return panel(current,`${label(current)}已收到这次任务，可在工程内查看进度。`,{runId:prior.id})
    }
    // Validate every step and its private guide before mutating any project.
    const [step, ...rest] = steps.map((item,i) => ({...item,
      scope:restrictions(item.task,item.prompt,!batch[i].body),skill:access.skill(item.task)}))
    check(typeof agent.followup === 'function', '当前对话无法给 Agent 排队')
    const project = creating ? desk.create({ goal: prompt, origin: 'command',
      ...(step.scope.blank && {template:'blank'}) }) : current
    if (creating) desk.bind(sid, project.id)
    const run = access.queue(agent, { ...step, project, signal, requestId: request, rest })
    const suffix = rest.length ? `共 ${steps.length} 步，逐项成功后继续；失败或需澄清时暂停。` : '可在工程内查看进度。'
    return panel(project, `${creating ? '已新建并关联' : ''}${label(project)}的${tasks[action].title}任务已排队，${suffix}`,
      { runId: run.id, on: access.status(sid).on })
  }
  check(!body && ['detach', 'panel', 'status'].includes(action), `请单独发送 /ob ${action}。`)
  if (action === 'detach') {
    desk.bind(sid, null)
    return choose('本对话已解除关联，原工程保留，待处理授权已撤销。')
  }
  if (!current) return choose('本对话尚未关联工程，请选择工程。')
  const { on } = access.status(sid)
  const state = current.runs?.[0]?.status
  const status = { running: '已提交，等待完成', completed: '已完成', failed: '失败', cancelled: '已取消' }[state] || '尚未运行'
  return panel(current, `当前工程${label(current)}${current.archived ? '（已归档）' : ''} · 最近一轮${status} · 当前对话${on ? '已开启' : '未开启'}观测站。`, { on })
}

export function registerCommands(ctx, desk, access) {
  // A retry must not rebind, change the mode, create another project or enqueue another turn.
  const recent = new Map()
  const admissions = new WeakMap()
  function handler(invocation) {
    const { agent, commandId, rawInput = '', signal } = invocation
    let key, result, hash
    try {
      access.checkAgent(agent)
      const entry = admissions.get(agent.session)
      check(entry && entry.commandId === commandId && entry.args === rawInput,
        '请使用 DSH 原生 /ob 命令提交任务')
      admissions.delete(agent.session)
      const request = parse(rawInput)
      key = JSON.stringify([agent.id, request.request ? 'menu' : 'command', request.request || commandId])
      hash = createHash('sha256').update(JSON.stringify([request.action,request.project,request.selection,request.body.replace(/\r\n?/g,'\n')])).digest('hex')
      const previous = recent.get(key)
      if (previous) {
        if (previous.hash !== hash) return { kind: 'error', text: '此请求已用于另一项操作，请重新提交。' }
        if (request.request && previous.result.kind === 'success') {
          const current = desk.current(agent.id)
          if (current?.id !== request.project) return { kind:'error', text:'当前对话的关联工程已变化，请重新选择' }
          if (Object.hasOwn(tasks,request.action)) {
            const prior = current.runs.find(run=>run.sessionId===agent.id && run.requestId===request.request)
            if (!prior || !['running','completed'].includes(prior.status)) return { kind:'error', text:'原任务未完成或已停止，请检查工程记录。' }
          } else {
            const {on,opening} = access.status(agent.id)
            if (Boolean(on || opening) !== (request.action==='on')) return { kind:'error', text:'对话状态已变化，请重新核对。' }
          }
        }
        return previous.result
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
      if (type === 'command/run' && data.source?.kind === 'user' && data.commandId && data.name === 'ob') admissions.set(session, data)
      if (type === 'command/done' && admissions.get(session)?.commandId === data.commandId) admissions.delete(session)
    })
    // DSH 0.3.0-rc.4 needs a nonempty input descriptor to dispatch typed
    // arguments. The client adds subcommands to the native slash menu.
    const undo = scope.commands.register({
      name: 'ob', description: '观测站', input: { hint: '参数' }, handler,
    })
    return () => { stop(); undo() }
  }
  if (typeof ctx.inject !== 'function') return mount(ctx)
  const fiber = ctx.inject(['commands'], mount)
  return () => fiber.dispose()
}
