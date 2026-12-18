import test from 'node:test'
import assert from 'node:assert/strict'
import { registerCommands } from '../server/commands.js'
import { readSkill, tasks } from '../server/tasks.js'
import { fixture, message } from './observatory-host.js'

const menu = (project, task='new', request='r1', prompt='') => `${task} --project ${project} --request ${request}\n${prompt}`

test('范围矛盾整批退回：新建、菜单、回退到工程目标均不写入或撤销原授权',async t=>{
  const {session,desk}=fixture(t),chat=session('scope-check')
  const p=desk.create({goal:'不要联网，但必须联网搜索'})
  desk.bind(chat.id,p.id)
  const active=await chat.queue('review 读取已有内容')
  const before=desk.get(p.id),intent=desk.intent(chat.id)
  for(const raw of [
    'new 只建空白工程，搜集三条', 'new 新工程\n/ob organize 只排版，新增一张表格',
    'new 保留手动位置，重排所有组件\n/ob organize', 'search', 'update',
    'review 先看资料\n/ob search', 'review 本步可执行\n/ob update 不需要联网，先联网核实',
    menu(p.id,'new','fallback'),menu(p.id,'organize','move','keep positions; move the cards'),
  ]){
    const result=chat.invoke(raw)
    assert.equal(result.kind,'error',raw)
    assert.match(result.text,/范围.*矛盾.*改写.*未执行/,raw)
    assert.equal(chat.inbox.length,0)
    assert.equal(desk.overview().projects.length,1)
    assert.deepEqual(desk.intent(chat.id),intent)
    assert.deepEqual(desk.current(chat.id),before)
    assert.equal((await chat.call('current')).runId,active.runId)
  }
  await chat.call('finish',active)
})

test('工程任务回执可从已有记录中核对，拒绝改写任务，同名工程也不能误换绑',async t=>{
  const {session,desk}=fixture(t),chat=session('chat')
  await chat.enable()
  const p=desk.create({title:'同名工程'}),other=desk.create({title:'同名工程'})
  const bind=(project,expectedBinding)=>desk.action({action:'bind',project,sessionId:chat.id,expectedBinding})
  bind(p.id,null)
  assert.throws(()=>bind(other.id,null),/关联已变更/)
  assert.throws(()=>bind(null,other.id),/关联已变更/)
  assert.equal(desk.current(chat.id).id,p.id)
  for(const [id,task,body] of [['a','organize','排版\n一下'],['b','search','排版\n一下'],['c','organize','别的要求']]){
    const run=desk.start(p.id,chat.id,'排版\r\n一下',undefined,{task:'organize',requestId:id})
    const result=chat.invoke(menu(p.id,task,id,body))
    assert.equal(result.kind,id==='a'?'success':'error')
    if(id==='a')assert.equal(desk.intent(chat.id).runId,run.id)
  }
  assert.equal(chat.inbox.length,0)
  assert.equal(desk.current(chat.id).runs.length,3)
  bind(other.id,p.id)
  assert.equal(desk.current(chat.id).id,other.id)
})

test('按宿主 parseCommand 切分完整 line，原生事件与处理器保留分隔空白、换行、缩进及空参数',async t=>{
  const {session,desk}=fixture(t)
  const chat=session('chat')
  // DSH Commands.execute passes this exact untrimmed suffix to both the
  // command/run record and the handler, including whitespace after the name.
  function submit(line){
    const [prefix,name]=/^\/([a-z][a-z0-9_-]*)(?=$|[\t\n\r ])/u.exec(line)
    return chat.command(line.slice(prefix.length),{},name)
  }
  for(const line of ['/ob','/ob \t \r\n','/ob\n'])assert.throws(()=>submit(line),/参数/)
  await chat.enable()
  assert.match(submit('/ob\t new  \r\n  目标甲\r\n  保留缩进 \r\n  '),/已排队/)
  const p=desk.current(chat.id)
  assert.equal(p.runs[0].prompt,'目标甲\r\n  保留缩进')
  const prompt='任务第一行\n\n  第二行'
  const sent=submit(`/ob search --project ${p.id} --request ui-1\n${prompt}`)
  assert.match(sent,/已排队/)
  assert.equal(submit(`/ob\n search\t --project  ${p.id}\t--request\tui-1   \r\n  ${prompt.replaceAll('\n','\r\n')}   `),sent)
  assert.equal(desk.get(p.id).runs[0].prompt,prompt)
  assert.equal(chat.inbox.length,2)
  assert.match(submit(`/ob off --project ${p.id} --request ui-2\n`),/当前对话关闭/)
  assert.equal(chat.inbox.length,0)
})

test('只注册 /ob，空命令不打开菜单也不调用模型，开启后选择工程不启动任务', async t => {
  const { session, commands, desk, access } = fixture(t)
  const chat = session('chat')
  assert.deepEqual([...commands.keys()], ['ob'])
  for(const task of Object.keys(tasks))assert.ok(commands.get('ob').input.hint.includes(task))
  assert.match(commands.get('ob').input.hint,/organize 整理与排版/)
  assert.doesNotMatch(commands.get('ob').input.hint,/\b(?:layout|start|run)\b/)
  assert.equal(chat.invoke('').kind,'error')
  assert.equal(desk.intent(chat.id),null)
  assert.equal(chat.inbox.length,0)
  assert.deepEqual(access.status(chat.id),{project:null,on:false})
  await chat.enable()
  for(const raw of [' panel','status',' update','new  ','preview','use','search']) {
    chat.command(raw)
    assert.equal(desk.intent(chat.id).mode,'list')
  }
  chat.command(' list  拼图 证明 ')
  assert.partialDeepStrictEqual(desk.intent(chat.id),{mode:'list',query:'拼图 证明'})
  assert.deepEqual(desk.overview().projects,[])
  assert.equal(chat.inbox.length,0)
  assert.equal(chat.tool(),undefined)
})

test('按对话隔离关联，预览和重名只改变视图，普通消息和绑定都没有工具或上下文', async t => {
  const { session, desk, access } = fixture(t)
  const a=session('a'), b=session('b')
  const first=desk.create({title:'图解 甲',goal:'{{secret}}'}), second=desk.create({title:'图解 乙'})
  await a.enable();await b.enable()
  a.command('use 图解 甲')
  b.command(`use ${second.code}`)
  assert.partialDeepStrictEqual(desk.intent(a.id),{mode:'panel',project:first.id})
  a.command(`preview ${second.code}`)
  assert.partialDeepStrictEqual(desk.intent(a.id),{mode:'preview',project:second.id})
  desk.create({title:'图解 甲'})
  assert.match(a.command('use 图解 甲'),/同名/)
  assert.partialDeepStrictEqual(desk.intent(a.id),{mode:'list',query:'图解 甲'})
  assert.ok(a.command('status').includes(first.code))
  for(const chat of [a,b]) {
    const body=message('/ob on\n帮我搜集工程资料')
    assert.deepEqual((await chat.next(body)).messages,[body])
    assert.equal(chat.tool(),undefined)
  }
  assert.deepEqual(access.status(a.id),{project:first.id,on:true})
  a.command('detach')
  assert.equal(desk.current(a.id),null)
  assert.equal(desk.current(b.id).id,second.id)
  assert.equal(desk.get(first.id).runs.length+desk.get(second.id).runs.length,0)
})

test('layout、start、run 既不能作为普通命令或工程表单提交，也不能混入分行任务',async t=>{
  const {session,desk}=fixture(t),chat=session('removed')
  const p=desk.create({title:'既有工程'})
  desk.bind(chat.id,p.id)
  const removed=['layout','start','run']
  for(const task of removed){
    assert.throws(()=>readSkill(task),/未知/)
    assert.match(chat.invoke(task).text,/没有这个观测站命令/)
  }
  assert.equal(chat.inbox.length,0)
  await chat.enable()
  for(const task of removed){
    for(const raw of [`${task} 对齐`,menu(p.id,task,'fresh','排版'),`new 不应创建\n/ob ${task} 对齐`,`review 摘要\n/ob ${task}`]){
      assert.equal(chat.invoke(raw).kind,'error',raw)
    }
  }
  assert.equal(chat.inbox.length,0)
  assert.equal(chat.tool(),undefined)
  assert.deepEqual(desk.current(chat.id),p)
  assert.equal(desk.overview().projects.length,1)
})

test('七个任务逐次读取各自私有 Skill，并限制可调用操作和入参', async t => {
  let count=0
  const { session, desk } = fixture(t,{skill:task=>`${readSkill(task)}\n第 ${++count} 次读取`})
  const chat=session('chat')
  const rights={new:['limits','collect','layout'],search:['limits','collect'],review:[],organize:['layout'],
    compare:[],component:[],update:['limits','collect','layout']}
  assert.deepEqual(Object.keys(tasks),Object.keys(rights))
  for(const [i,task] of [...Object.keys(rights),'search','new','update'].entries()) {
    const prompt=`多行要求 ${i}\n保留原件`
    const target=await chat.queue(`${task} ${prompt}`)
    const {parameters}=chat.tool()
    assert.deepEqual(parameters.properties.action.enum,['current','read',...rights[task],'finish'])
    assert.equal('component' in parameters.properties,false)
    assert.equal('items' in parameters.properties,rights[task].includes('collect'))
    assert.equal('widgets' in parameters.properties,rights[task].includes('layout'))
    assert.equal(chat.prompt().split(prompt).length,2)
    assert.ok(chat.prompt().includes(readSkill(task)))
    assert.ok(chat.prompt().includes(`第 ${i+1} 次读取`))
    assert.equal(desk.get(target.project).runs[0].task,task)
    for(const action of ['collect','layout','design','limits'].filter(k=>!rights[task].includes(k))) {
      await assert.rejects(chat.call(action,target),/未授权/)
    }
    await chat.call('finish',target)
    assert.equal(chat.tool(),undefined)
  }
  assert.equal(desk.overview().projects.length,2)
  assert.throws(()=>readSkill('../outside'),/未知/)
})

test('创建与工程内提交按请求去重，复用已保存目标，停留工程且拒绝过时的关联', async t => {
  const { session, desk }=fixture(t)
  const chat=session('chat')
  const goal='整理拼图证明\n只收 5 条'
  await chat.enable()
  const one=chat.command(`new ${goal}`,{commandId:'same'})
  assert.match(one,/已排队/)
  assert.equal(chat.command(`new ${goal}`,{commandId:'same'}),one)
  assert.equal(chat.inbox.length,1)
  const original=desk.current(chat.id)
  assert.equal(original.goal,goal)
  assert.equal(original.runs.length,1)
  const edited=desk.create({goal:'首页多行\n目标'})
  chat.command(`use ${edited.code}`)
  assert.equal(chat.inbox.length,0)
  assert.equal(desk.get(original.id).runs[0].status,'cancelled')
  const submitted=chat.command(menu(edited.id))
  assert.equal(chat.command(menu(edited.id)),submitted)
  assert.equal(chat.invoke(menu(edited.id,'on')).kind,'error')
  assert.equal(chat.inbox.length,1)
  const [msg]=chat.inbox
  assert.equal(msg.role,'user')
  assert.equal(msg.source.kind,'observatory-command')
  assert.equal(msg.content[0].text.split(edited.goal).length,2)
  const [run]=desk.get(edited.id).runs
  assert.partialDeepStrictEqual(desk.intent(chat.id),{mode:'stay',project:edited.id,runId:run.id,on:true})
  assert.equal(run.prompt,edited.goal)
  assert.equal(run.requestId,'r1')
  assert.equal(desk.overview().projects.length,2)
  assert.equal(chat.invoke(menu(original.id,'search','r2')).kind,'error')
  assert.equal(chat.invoke(`review --project ${edited.id}`).kind,'error')
  chat.command(menu(edited.id,'on','r3'))
  assert.partialDeepStrictEqual(desk.intent(chat.id),{mode:'stay',on:true})
  chat.command(menu(edited.id,'off','r4'))
  assert.partialDeepStrictEqual(desk.intent(chat.id),{mode:'stay',on:false})
  assert.equal(chat.inbox.length,0)
  assert.equal(desk.get(edited.id).runs.length,1)
})

test('缺少真实会话、子 Agent、取消、无效命令和缺失 Skill 均不得创建工程或启动任务', async t => {
  const { session, desk }=fixture(t,{skill:()=>{throw new Error('SKILL.md 不可用')}})
  const chat=session('chat'), sub=session('child')
  sub.agent.session.header.origin='subagent'
  assert.match(sub.invoke('new abc').text,/子 Agent/)
  assert.equal(chat.invoke('new abc',{signal:AbortSignal.abort()}).kind,'error')
  assert.equal(chat.invoke('new abc',{agent:{...chat.agent}}).kind,'error')
  assert.equal(chat.invoke('new abc',{agent:{}}).kind,'error')
  await chat.enable()
  for(const invalid of ['detach G7K2','oops','constructor','off search','new [ob-ref:bad]']) {
    assert.equal(chat.invoke(invalid).kind,'error')
  }
  assert.match(chat.invoke('new abc').text,/SKILL.md/)
  assert.equal(desk.overview().projects.length,0)
  const p=desk.create({goal:'日常跟进'})
  desk.setRoutine(p.id,{id:'daily',sessionId:chat.id})
  for(const task of ['on','new 新任务','search','review'])assert.equal(chat.invoke(task).kind,'error')
  assert.equal(desk.overview().projects.length,1)
  assert.deepEqual(desk.get(p.id).runs,[])
})

test('投递失败按原工程和轮次记录原因，重试同一命令不重复投递', async t => {
  const { session, desk }=fixture(t)
  const chat=session('chat')
  await chat.enable()
  let count=0
  chat.agent.followup=()=>{++count;throw new Error('inbox unavailable')}
  for(let i=0;i<2;++i){
    const error=chat.invoke('new 新任务',{commandId:'one'})
    assert.equal(error.kind,'error')
    assert.match(error.text,/inbox unavailable/)
  }
  assert.equal(count,1)
  const p=desk.current(chat.id)
  assert.equal(p.runs.length,1)
  assert.partialDeepStrictEqual(p.runs[0],{status:'failed',summary:'inbox unavailable'})
  delete chat.agent.followup
  assert.equal(chat.invoke('update').kind,'error')
  assert.equal(desk.current(chat.id).runs.length,1)
  assert.equal(chat.tool(),undefined)
})

test('直接调用 handler、从其他会话转交、伪造来源和替换参数均不能开启工程权限',async t=>{
  const {commands,session,desk,emit,access}=fixture(t)
  const chat=session('chat'),other=session('other')
  const p=desk.create({title:'测试'})
  desk.bind(chat.id,p.id)
  const invoke=()=>commands.get('ob').handler({agent:chat.agent,commandId:'id',rawInput:'on'})
  const run=(from,kind='user',args='on',name='ob')=>emit('session/event',from.agent.session,{type:'command/run',
    data:{name,commandId:'id',source:{kind},args}})
  assert.equal(invoke().kind,'error')
  run(other)
  assert.equal(invoke().kind,'error')
  run(chat,'tool')
  assert.equal(invoke().kind,'error')
  run(chat,'user','on','observatory')
  assert.equal(invoke().kind,'error')
  run(chat,'user','status')
  assert.equal(invoke().kind,'error')
  assert.equal(access.status(chat.id).on,false)
  chat.command('on')
  assert.equal(access.status(chat.id).on,false)
  await chat.next()
  assert.equal(access.status(chat.id).on,true)
})

test('可选原生命令由 Cordis 子上下文注册和释放，普通会话没有全局工程提示', async () => {
  const callbacks=new Map(), removed=[]
  const ctx={inject([key],install){
    let undo
    callbacks.set(key,service=>{undo=install({[key]:service,on:()=>()=>{}})})
    return {async dispose(){undo?.();callbacks.delete(key)}}
  }}
  const dispose=registerCommands(ctx,{})
  assert.deepEqual([...callbacks.keys()],['commands'])
  callbacks.get('commands')({register:command=>()=>removed.push(command.name)})
  await dispose()
  assert.deepEqual(removed,['ob'])
  assert.equal(callbacks.size,0)
})
