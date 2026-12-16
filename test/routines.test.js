import assert from 'node:assert/strict'
import test from 'node:test'
import { createRoutines, scheduledDelivery } from '../server/routines.js'

const id = 'a'.repeat(32)
const path = '/mock/观测站'
const session = 'session-reserved'
const daily = { frequency: 'daily', time: '09:00', timeZone: 'Asia/Hong_Kong' }
const weekly = { frequency: 'weekly', time: '21:15', day: 7, timeZone: 'UTC' }
const scheduledAt = '2099-10-29T01:00:00.000Z'

function fixture() {
  const project = { id, code: 'AAAA', title: '标题', goal: '长期目标', archived: false }
  const calls = []
  const desk = {
    workspace: () => ({ path }),
    get: () => structuredClone(project),
    setRoutine(projectId, mapping) {
      assert.equal(projectId, id)
      project.routine = JSON.parse(JSON.stringify(mapping))
    },
  }
  function record(timing) {
    const { kind } = timing
    const { time, time_zone, weekdays } = timing[kind]
    return { kind, time: `${time}.000`, timeZone: time_zone, ...(weekdays && { weekdays }) }
  }
  const schedule = {
    async catalog() { return this.task ? [structuredClone(this.task)] : [] },
    async create(body) {
      calls.push(['create', body])
      const { target, title, prompt, timing } = body
      this.task = { id: 'schedule-generated', prompt, title, ...record(timing), scheduledAt,
        status: 'active', updatedAt: 'v1', target: { ...target, sessionId: session } }
      return structuredClone(this.task)
    },
    async view({ id }) {
      return this.task?.id === id ? structuredClone(this.task) : { id, code: 'schedule_not_found' }
    },
    async edit(input) {
      calls.push(['edit', input])
      const { id, action, patch, expectedUpdatedAt } = input
      assert.equal(id, this.task.id)
      if (this.conflict || this.task.updatedAt !== expectedUpdatedAt) return { id, code: 'schedule_conflict' }
      if (action === 'delete') {
        this.task = null
        return { id, deleted: true }
      }
      assert.equal(action, 'update')
      if (patch.timing) Object.assign(this.task, record(patch.timing))
      if ('active' in patch) this.task.status = patch.active ? 'active' : 'paused'
      this.task.updatedAt += '+'
      return structuredClone(this.task)
    },
    async run(input) {
      calls.push(['run', input])
      assert.deepEqual(input, { id: this.task.id })
      if (this.busy) return { id: input.id, code: 'schedule_execution_pending' }
      this.task.target = { kind: 'session', sessionId: session }
      this.task.lastDelivery = { scheduledAt, deliveredAt: scheduledAt, targetSessionId: session, messageId: 'm' }
      return structuredClone(this.task)
    },
  }
  const services = {
    schedule,
    workspaceController: { async create(body) { calls.push(['workspace', body]) } },
    workspaceRegistry: { archivedSessionIds: [], async create(dir) { calls.push(['registry', dir]) } },
  }
  const routines = createRoutines({ get: name => services[name] }, desk)
  const act = (operation, options) => routines.handle({ action: 'routine', project: id, operation, ...options })
  return { act, ...routines, calls, project, services, schedule, desk }
}

test('原生计划预留专用会话，使用完整编号，每次重新读取目标', async () => {
  const { act, calls, project, assertSession } = fixture()
  assert.equal(await act('view'), null)
  assert.deepEqual(calls, [])
  const result = await act('create', { ...daily, target: { kind: 'session', sessionId: 'wrong' } })
  const body = calls[1][1]
  assert.deepEqual(calls[0], ['workspace', { path }])
  assert.deepEqual(body.target, { kind: 'new_once', create: { cwd: path } })
  assert.deepEqual(body.timing, { kind: 'daily', daily: { time: '09:00:00', time_zone: daily.timeZone } })
  assert.ok(body.prompt.includes(id) && !body.prompt.includes(project.goal))
  assert.match(body.prompt, /observatory_project.*begin.*prompt.*runId.*collect.*items.*image.*layout.*finish.*summary/s)
  assert.equal(result.sessionId, session)
  assert.equal(project.routine.sessionId, session)
  assert.equal(result.time, daily.time)
  assert.equal(result.active, true)
  assert.equal(result.scheduledAt, scheduledAt)
  project.goal = project.title = '新目标'
  await assertSession(id, session)
  await assert.rejects(assertSession(id, 'another-session'), /未关联/)
})

test('定时投递严格识别宿主单条和单项批次，拒绝其他来源、混合消息和伪造指令', async () => {
  const {act,project,schedule}=fixture()
  const task=await act('create',daily)
  const frame='This is a scheduled message from the user'
  const payload={schedule_id:task.id,occurrence_at:scheduledAt,reminder_prompt:schedule.task.prompt}
  const single=['[SCHEDULE REMINDER]',frame,`schedule_id_json: ${JSON.stringify(task.id)}`,
    `occurrence_at: ${scheduledAt}`,`reminder_prompt_json: ${JSON.stringify(payload.reminder_prompt)}`].join('\n')
  const batch=entries=>['[SCHEDULE REMINDER BATCH]',frame,`reminders_json: ${JSON.stringify(entries)}`].join('\n')
  const parse=(body,kind='schedule',sid=session)=>scheduledDelivery(project,sid,{id:'m',source:{kind},role:'user',content:[{type:'text',text:body}]})
  const expected={id:task.id,messageId:'m',scheduledAt}
  assert.deepEqual(parse(single),expected)
  assert.deepEqual(parse(batch([payload])),expected)
  assert.equal(parse(single,'user'),undefined)
  assert.equal(parse(single,'schedule','other'),undefined)
  for(const body of [single+'\nadditional input',single.replace(id,'b'.repeat(32)),batch([payload,payload]),batch([]),
    batch([{...payload,occurrence_at:'invalid'}]),batch([{...payload,reminder_prompt:'other'}]),batch([{...payload,extra:true}])]) {
    assert.equal(parse(body),undefined)
  }
})

test('认领早于持久化时等待实际消息回执，拒绝会话、时间、消息不符和已取消的请求',async()=>{
  const {act,assertSession,schedule}=fixture()
  const mapping=await act('create',daily)
  const delivery={id:mapping.id,messageId:'m',scheduledAt}
  const receipt={messageId:'m',scheduledAt,targetSessionId:session}
  await assert.rejects(assertSession(id,session,delivery),/回执/)
  for(const patch of [{messageId:'other'},{scheduledAt:'2099-10-30T01:00:00.000Z'},{targetSessionId:'other'}]) {
    schedule.task.lastDelivery={...receipt,...patch}
    await assert.rejects(assertSession(id,session,delivery),/回执/)
  }
  schedule.task.executionActive=true
  const view=schedule.view.bind(schedule)
  let count=0
  schedule.view=async input=>{
    if(++count===2)schedule.task.lastDelivery=receipt
    return view(input)
  }
  await assertSession(id,session,delivery)
  assert.equal(count,2)
  await assert.rejects(assertSession(id,session,delivery,AbortSignal.abort()),{name:'AbortError'})
  await assert.rejects(assertSession(id,session,{...delivery,id:'other'}),/变更/)
})

test('并发保存同一工程只建一份，修改时间不重置暂停状态，手动投递不移动计划', async () => {
  const { act, calls, schedule, assertSession, project } = fixture()
  const [first, second] = await Promise.all([act('create', daily), act('create', weekly)])
  assert.equal(calls.filter(([name]) => name === 'create').length, 1)
  assert.equal(first.id, second.id)
  assert.equal(second.day, 7)
  assert.deepEqual(calls.at(-1)[1], { id: first.id, action: 'update', expectedUpdatedAt: 'v1',
    patch: { timing: { kind: 'weekly', weekly: { time: '21:15:00', time_zone: 'UTC', weekdays: [7] } } } })
  assert.equal((await act('pause')).active, false)
  assert.equal((await act('create', weekly)).status, 'paused')
  assert.equal((await act('resume')).active, true)
  const run = await act('run')
  assert.equal(run.scheduledAt, scheduledAt)
  assert.equal(run.lastDelivery.targetSessionId, session)
  await assertSession(id, session)
  schedule.busy = true
  await assert.rejects(act('run'), /正在执行/)
  schedule.conflict = true
  await assert.rejects(act('remove'), /已被修改/)
  assert.equal(project.routine.id, first.id)
  schedule.conflict = false
  assert.equal(await act('remove'), null)
  assert.equal(project.routine, null)
  assert.equal(schedule.task, null)
})

test('同步原生编辑、归档和删除，删除后不自动重建', async () => {
  const { act, services, schedule, project, calls, assertSession } = fixture()
  delete services.workspaceController
  await act('create', weekly)
  assert.deepEqual(calls[0], ['registry', path])
  Object.assign(schedule.task, { status: 'paused', time: '11:20:00.000', weekdays: [2, 5], updatedAt: 'v2' })
  const state = await act('view')
  assert.equal(state.active, false)
  assert.equal(state.time, '11:20')
  assert.deepEqual(state.weekdays, [2, 5])
  assert.equal(project.routine.day, null)
  services.workspaceRegistry.archivedSessionIds.push(session)
  assert.equal((await act('view')).targetArchived, true)
  await assert.rejects(act('resume'), /归档/)
  await assert.rejects(assertSession(id, session), /归档/)
  services.workspaceRegistry.archivedSessionIds = []
  schedule.task = null
  await assert.rejects(assertSession(id, session), /删除/)
  assert.equal(await act('view'), null)
  assert.equal(project.routine, null)
  assert.equal(calls.length, 2)
})

test('原生任务改投其他对话、目录或工程后拒绝写入和接管', async () => {
  for (const patch of [
    { target: { kind: 'session', sessionId: 'stranger' } },
    { target: { kind: 'new', create: { cwd: path } } },
    { target: { kind: 'new_once', sessionId: session, create: { cwd: '/other' } } },
    { prompt: '另一个工程' },
  ]) {
    const { act, calls, schedule, assertSession, project } = fixture()
    await act('create', daily)
    Object.assign(schedule.task, patch)
    await assert.rejects(assertSession(id, session), /不符/)
    for (const op of ['create', 'run', 'view', 'pause', 'resume', 'remove']) await assert.rejects(act(op, daily), /不符/)
    assert.equal(calls.length, 2)
    assert.equal(project.routine.sessionId, session)
  }
})

test('校验请求，未启用宿主服务时不产生任务', async () => {
  const { act, services, project, calls } = fixture()
  for (const invalid of [{ time: '24:00' }, { day: 8 }, { day: 0 }, { day: 1.2 }, { timeZone: 'No/Such' },
    { timeZone: '+01:00' }, { frequency: 'secondly' }, { project: project.code }]) {
    await assert.rejects(act('create', { ...weekly, ...invalid }))
  }
  project.archived = true
  await assert.rejects(act('create', daily), /归档/)
  project.archived = false
  delete services.workspaceRegistry
  delete services.workspaceController
  await assert.rejects(act('create', daily), /工作区/)
  delete services.schedule
  assert.equal(await act('view'), null)
  await assert.rejects(act('create', daily), /自动化服务不可用/)
  assert.deepEqual(calls, [])
})

test('保存关联失败撤销任务，撤销冲突保留告警并禁止重复创建', async () => {
  const { act, schedule, calls, desk, project } = fixture()
  desk.setRoutine = () => { throw new Error('mock write failure') }
  await assert.rejects(act('create', daily), /已撤销/)
  assert.equal(schedule.task, null)
  assert.deepEqual(calls.at(-1), ['edit', { id: 'schedule-generated', action: 'delete', expectedUpdatedAt: 'v1' }])
  schedule.conflict = true
  await assert.rejects(act('create', daily), /未能确认撤销.*schedule-generated/)
  await assert.rejects(act('create', daily), /未关联任务/)
  assert.equal(project.routine, undefined)
  assert.equal(calls.filter(([name]) => name === 'create').length, 2)
})

test('工作区挂接期间发生改投，运行前再次确认投递目标', async () => {
  const { act, services, schedule, calls } = fixture()
  await act('create', daily)
  services.workspaceController.create = async () => {
    schedule.task.target = { kind: 'session', sessionId: 'other' }
  }
  await assert.rejects(act('run'), /不符/)
  assert.ok(!calls.some(([name]) => name === 'run'))
  schedule.view = async () => undefined
  await assert.rejects(act('create', daily), /无法确认/)
})

test('原生自定义规则和已结束状态按实际类型显示，服务离线时保留关联', async () => {
  const { act, schedule, services, project, assertSession } = fixture()
  await act('create', daily)
  const { time, timeZone, ...task } = schedule.task
  const rrule = 'DTSTART:20991027T090000Z\nRRULE:FREQ=DAILY;COUNT=2'
  schedule.task = { ...task, kind: 'rrule', rrule, status: 'ended' }
  const state = await act('view')
  assert.equal(state.frequency, 'rrule')
  assert.equal(state.rrule, rrule)
  assert.equal(state.time, null)
  assert.equal(state.active, false)
  assert.equal(state.status, 'ended')
  delete services.schedule
  await assert.rejects(act('view'), /自动化服务不可用/)
  await assert.rejects(assertSession(id, session), /自动化服务不可用/)
  assert.equal(project.routine.sessionId, session)
})

test('工程写入成功而会话绑定失败时清理残留，已投递后保存失败提醒避免重试', async () => {
  const { act, desk, project, schedule } = fixture()
  const save = desk.setRoutine
  desk.setRoutine = (id, value) => {
    save(id, value)
    if (value) throw new Error('mock bind failure')
  }
  await assert.rejects(act('create', daily), /已撤销/)
  assert.equal(project.routine, null)
  assert.equal(schedule.task, null)
  desk.setRoutine = save
  await act('create', daily)
  desk.setRoutine = () => { throw new Error('mock storage failure after delivery') }
  await act('view') // unchanged projections do not write a new project revision
  await assert.rejects(act('run'), /已投递，请勿重复/)
  assert.equal(schedule.task.lastDelivery.targetSessionId, session)
})
