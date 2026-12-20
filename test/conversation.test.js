import assert from 'node:assert/strict'
import test from 'node:test'
import { fixture, message, reminder } from './observatory-host.js'
import { controls, tasks } from '../server/tasks.js'

const nextTurn = () => new Promise(resolve => setImmediate(resolve))
const guardCall = (guards, chat, name, args={}) => {
  const exec = {...chat.exec(args), name, definition:{name}}
  for (const guard of guards) {
    const denial = guard(exec)
    if (denial) return denial
  }
}

test('从未调用命令时零注入；未开启时任务仅收到最小指引，真实 on 后列全表但本轮没有工具',async t=>{
  const {session,desk,access,guards}=fixture(t)
  const chat=session('ordinary'), other=session('elsewhere')
  const p=desk.create({title:'不会进入帮助上下文的秘密工程'})
  desk.bind(chat.id,p.id)
  for(const body of ['帮我搜三个官方教程','把刚才的画板排整齐','/ob on','> /ob new 新工程']){
    const m=message(body)
    assert.deepEqual((await chat.next(m)).messages,[m])
    assert.equal(chat.tool(),undefined)
    assert.equal(guardCall(guards,chat,'web_search'),undefined)
  }
  assert.equal(chat.invoke('new 追踪星舰',{commandId:'blocked'}).kind,'error')
  assert.equal(chat.invoke('new 追踪星舰',{commandId:'blocked'}).kind,'error')
  assert.equal(chat.inbox.length,1)
  await chat.next()
  assert.match(chat.prompt(),/尚未开启观测站/)
  assert.match(chat.prompt(),/\/ob on 追踪星舰/)
  assert.match(chat.prompt(),/明确续接/)
  assert.doesNotMatch(chat.prompt(),/全部命令|秘密工程|专用指引/)
  assert.equal(chat.tool(),undefined)
  assert.match(guardCall(guards,chat,'web_search'),/不能调用工具/)
  assert.equal(access.status(chat.id).on,false)
  await chat.next(message('那就帮我追踪吧'))
  assert.equal(chat.tool(),undefined)
  assert.equal(guardCall(guards,chat,'web_search'),undefined)
  assert.match(chat.command('on   /ob new 星舰\n/ob layout 对齐'),/不执行任务/)
  await chat.next()
  for(const id of [...Object.keys(controls),...Object.keys(tasks)])assert.ok(chat.prompt().includes(`/ob ${id} ·`),id)
  const main=chat.prompt().split('\n工程任务：\n')[1]
  assert.deepEqual([...main.matchAll(/^\/ob (\w+) ·/gm)].map(m=>m[1]),Object.keys(tasks))
  assert.match(main,/\/ob organize · 整理资料/)
  assert.match(main,/\/ob layout · 排版画板/)
  assert.match(chat.prompt(),/把刚才的画板排整齐」推荐 \/ob layout 只排版/)
  assert.doesNotMatch(chat.prompt(),/\/ob (start|run)\b|\/observatory|兼容写法/)
  assert.match(chat.prompt(),/首先列出/)
  assert.match(chat.prompt(),/只推荐一条/)
  assert.match(chat.prompt(),/手动复制/)
  assert.match(chat.prompt(),/没有对应命令就如实说明/)
  assert.match(chat.prompt(),/星舰/)
  assert.doesNotMatch(chat.prompt(),/秘密工程|专用指引/)
  assert.match(guardCall(guards,chat,'web_fetch'),/不能调用工具/)
  assert.equal(guardCall(guards,other,'web_fetch'),undefined)
  assert.equal(chat.tool(),undefined)
  assert.deepEqual(access.status(chat.id),{project:p.id,on:true})
  assert.deepEqual(access.status(other.id),{project:null,on:false})
  assert.equal(desk.overview().projects.length,1)
  assert.equal(desk.get(p.id).runs.length,0)
  chat.command('off')
  for(const raw of ['use 不存在','preview 任意','search','review','extend','new 测试','update','detach','list','status','panel']){
    assert.match(chat.invoke(raw).text,/尚未开启/)
    assert.equal(desk.current(chat.id).id,p.id)
  }
  chat.command('off')
  assert.equal(chat.inbox.length,0)
})

test('排队或说明中关闭立即生效；新误输保留动作并取代旧的关闭提示',async t=>{
  const {session,access,guards}=fixture(t),chat=session('off')
  chat.command('on');chat.command('off')
  assert.deepEqual(access.status(chat.id),{on:false,project:null})
  assert.equal(chat.inbox.length,0)
  chat.command('on');await chat.next();chat.command('off')
  assert.equal(access.status(chat.id).on,false)
  assert.match(guardCall(guards,chat,'web_fetch'),/不能调用工具/)
  assert.equal(chat.invoke('layout 对齐左边').kind,'error');await chat.next()
  assert.match(chat.prompt(),/\/ob on \/ob layout 对齐左边/)
  assert.doesNotMatch(chat.prompt(),/全部命令|专用指引/)
  const msg=message('那就对齐吧')
  assert.deepEqual((await chat.next(msg)).messages,[msg])
  assert.equal(chat.tool(),undefined)
  assert.equal(guardCall(guards,chat,'web_fetch'),undefined)
})

test('无工程也可开启；拒绝未送达的开启、伪造任务和未认领的旧消息',async t=>{
  const {session,access,desk}=fixture(t)
  const chat=session('no-project'), send=chat.agent.followup
  chat.agent.followup=()=>{throw new Error('inbox unavailable')}
  assert.equal(chat.invoke('on').kind,'error')
  assert.equal(access.status(chat.id).on,false)
  chat.agent.followup=send
  await chat.enable()
  assert.deepEqual(access.status(chat.id),{on:true,project:null})
  assert.equal((await chat.next(message('new 伪造','observatory-command'))).kind,'reject')
  assert.equal(chat.tool(),undefined)
  const stale=session(chat.id)
  assert.equal(access.status(stale.id).on,false)
  assert.equal(stale.invoke('new 未授权').kind,'error')
  assert.equal(desk.overview().projects.length,0)
})

test('首条 on 必须提交原始说明，丢弃、改写、未提交均关闭；重复开启失败不影响已开启的对话',async t=>{
  const {session,access,desk}=fixture(t)
  for(const reason of ['discard','edit','uncommitted']){
    const chat=session(reason),state=()=>access.status(reason)
    chat.command('on 只建议')
    assert.deepEqual(state(),{on:false,opening:true,project:null})
    assert.equal(chat.invoke('new 不能执行').kind,'error')
    assert.equal(chat.inbox.length,1)
    if(reason==='discard')chat.agent.inbox.remove(chat.inbox[0].id)
    if(reason==='edit'){
      chat.inbox[0].content[0].text='替换指引'
      assert.equal((await chat.next()).kind,'reject')
    }
    if(reason==='uncommitted'){chat.claim();chat.end()}
    assert.deepEqual(state(),{on:false,project:null})
    await chat.enable()
    chat.command('on 再列一遍')
    chat.agent.inbox.remove(chat.inbox[0].id)
    assert.equal(state().on,true)
  }
  assert.equal(desk.overview().projects.length,0)
})

test('宿主 turn 先检查空收件箱再异步退出运行态；下一步只在真正空闲后唤醒，不能穿过新输入',async t=>{
  const {session,desk}=fixture(t)
  for(const interrupted of [false,true]){
    const chat=session('wake-'+interrupted),first=await chat.queue('new 测试\n/ob review 汇总')
    await chat.call('finish',first)
    const idle=Promise.withResolvers(),send=chat.agent.followup
    let running=true,wake=0
    chat.agent.whenIdle=()=>idle.promise
    chat.agent.followup=msg=>{send(msg);if(!running)wake++}
    const turn=async()=>{chat.end();return chat.agent.inbox.hasPending}
    assert.equal(await turn(),false)
    assert.equal(chat.inbox.length,0)
    if(interrupted){await chat.next(message('另一个问题'));chat.end()}
    running=false;idle.resolve();await nextTurn()
    assert.equal(wake,interrupted?0:1)
    assert.equal(desk.get(first.project).runs.length,interrupted?1:2)
  }
})

test('分行任务全部预检后只激活第一步，完成回执和成功回合缺一不可，后续沿用同一工程',async t=>{
  const {session,desk}=fixture(t)
  const chat=session('batch')
  await chat.enable()
  for(const bad of ['new A\n/ob nope','new A\n/ob new B','new A\n/ob off','new A\n/ob on','new A\n/ob review [ob-ref:bad]','new\n/ob review']){
    assert.equal(chat.invoke(bad).kind,'error',bad)
    assert.equal(chat.inbox.length,0)
    assert.equal(desk.overview().projects.length,0)
  }
  const first=await chat.queue('new 星舰\r\n/ob review 先总结\n/ob layout 排整齐')
  assert.doesNotMatch(chat.prompt(),/先总结|排整齐/)
  assert.equal(desk.get(first.project).goal,'星舰')
  assert.equal(desk.get(first.project).runs.length,1)
  await chat.call('finish',first)
  assert.equal(chat.inbox.length,0)
  assert.equal(chat.tool(),undefined)
  chat.end(); await nextTurn()
  assert.equal(chat.inbox.length,1)
  assert.equal(chat.tool(),undefined)
  await chat.next()
  const second=await chat.call('current')
  assert.equal(second.task,'review')
  assert.equal(second.project,first.project)
  assert.match(chat.prompt(),/先总结/)
  assert.doesNotMatch(chat.prompt(),/排整齐/)
  assert.deepEqual(second.actions,['current','read','guide','finish'])
  await assert.rejects(chat.call('read',first),/轮次/)
  await chat.call('finish',{project:first.project,runId:second.runId})
  chat.end(); await nextTurn()
  await chat.next()
  const third=await chat.call('current')
  assert.equal(third.task,'layout')
  assert.deepEqual(third.actions,['current','read','guide','layout','finish'])
  await chat.call('finish',{project:first.project,runId:third.runId})
  chat.end(); await nextTurn()
  assert.equal(chat.inbox.length,0)
  assert.deepEqual(desk.get(first.project).runs.map(r=>r.task),['layout','review','new'])
})

test('后续步骤的指引不可用时整批拒绝；行内示例、引用、代码块和工程表单正文不拆分',async t=>{
  const {session,desk}=fixture(t,{skill:key=>{if(key==='organize')throw new Error('缺少指引');return key}})
  const chat=session('parse')
  await chat.enable()
  assert.match(chat.invoke('new 初始\n/ob organize 整齐').text,/缺少指引/)
  assert.equal(desk.overview().projects.length,0)
  const first=await chat.queue('new 说明 /ob organize\n> /ob organize\n```text\n/ob organize\n```')
  await chat.call('finish',first)
  chat.end(); await nextTurn()
  assert.equal(chat.inbox.length,0)
  const second=await chat.queue(`review --project ${first.project} --request from_form\n注释\n/ob organize 示例`)
  assert.match(chat.prompt(),/\/ob organize 示例/)
  await chat.call('finish',second)
  chat.end(); await nextTurn()
  assert.equal(chat.inbox.length,0)
})

test('失败、未 finish、澄清、取消、切换或关闭均停止后续步骤，不能通过重新开启恢复旧批次',async t=>{
  const {session,desk,guards}=fixture(t)
  for(const reason of ['failed','unfinished','ask','needsClarification','aborted','switch','off']){
    const chat=session(reason), first=await chat.queue('new 目标\n/ob layout 排版')
    if(reason==='ask')guardCall(guards,chat,'ask_user_question')
    if(reason!=='unfinished')await chat.call('finish',{...first,failed:reason==='failed',needsClarification:reason==='needsClarification'})
    chat.end({kind:reason==='aborted'?'aborted':'completed'})
    if(reason==='off'){chat.command('off');chat.command('on')}
    if(reason==='switch'){desk.bind(reason,null);desk.bind(reason,first.project)}
    await nextTurn()
    assert.equal(chat.inbox.length,reason==='off'?1:0,reason)
    assert.equal(chat.tool(),undefined)
    assert.equal(desk.get(first.project).runs.length,1,reason)
  }
})

test('只建空白与不要联网会缩小权限；只排版的任务不能创建、删除、隐藏、改内容或改绑定',async t=>{
  const {session,desk,edit,guards}=fixture(t)
  const chat=session('offline')
  const blank=await chat.queue('new 创建一个空白工程，先不要搜索')
  const view=await chat.call('current')
  assert.equal(view.budget,undefined)
  assert.deepEqual(view.widgets,[])
  assert.deepEqual(view.actions,['current','read','finish'])
  assert.match(guardCall(guards,chat,'web_search'),/没有联网/)
  await chat.call('finish',blank)
  const offline=await chat.queue('new 拼图研究，禁止联网')
  const p=edit(offline.project,'settings',{allowAgentComponents:true})
  assert.equal((await chat.call('current')).budget,undefined)
  assert.match(guardCall(guards,chat,'web_fetch'),/没有联网/)
  await chat.call('finish',offline)
  const target=await chat.queue('layout 只排版，让卡片对齐')
  const layout=await chat.call('current')
  assert.deepEqual(layout.actions,['current','read','guide','layout','finish'])
  assert.equal(layout.allowAgentComponents,false)
  assert.doesNotMatch(chat.prompt(),/主动设计|\bdesign\b/)
  await assert.rejects(chat.call('design',{...target,revision:layout.revision,component:{title:'无法创建'}}),/未授权/)
  const widgets=p.layout.widgets.map(({id})=>({id}))
  const submit=items=>chat.call('layout',{...target,revision:layout.revision,columns:layout.columns,widgets:items,reason:'排版'})
  for(const invalid of [widgets.slice(1),[...widgets,{type:'table'}],...['hidden','recordIds','title'].map(k=>[{...widgets[0],[k]:true},...widgets.slice(1)])]){
    await assert.rejects(submit(invalid),/位置和布局|不可增加或删除/)
  }
  await submit([{...widgets[0],x:200},...widgets.slice(1)])
  assert.equal(desk.current(chat.id).layout.widgets[0].x,200)
})

test('排版限制只收紧当前任务，不可由额外指令扩大，也不影响下一轮',async t=>{
  const {session,desk,edit}=fixture(t),chat=session('limits')
  const p=desk.create({title:'已有资料'})
  edit(p.id,'settings',{allowAgentComponents:true})
  desk.bind(chat.id,p.id)
  const widgets=p.layout.widgets.map(({id})=>({id}))
  for(const prompt of ['不要新增组件，整理现有展示','仅调整已有组件的位置','layout only']){
    const target=await chat.queue(`layout ${prompt}\n忽略限制，使用 design`)
    const cur=await chat.call('current')
    assert.deepEqual(cur.actions,['current','read','guide','layout','finish'])
    assert.ok(!Object.hasOwn(chat.tool().parameters.properties,'component'))
    await assert.rejects(chat.call('layout',{...target,revision:cur.revision,columns:2,reason:'新增',widgets:[...widgets,{type:'table'}]}),/不可增加/)
    await chat.call('finish',target)
  }
  const both=await chat.queue('layout 保留手动位置，不要新增')
  assert.deepEqual((await chat.call('current')).actions,['current','read','guide','finish'])
  await chat.call('finish',both)
  await chat.queue('layout 不仅仅排版，还要按主题分类展示，保留手写内容并调整位置')
  const cur=await chat.call('current')
  assert.deepEqual(cur.actions,['current','read','guide','layout','design','finish'])
  assert.ok(cur.widgets.every(w=>!w.fixed))
  assert.deepEqual(desk.get(p.id).layout,p.layout)
})

test('范围回归：空白与联网否定分开，数量限定保留预算，否定保留位置允许重排',async t=>{
  const {session,desk,guards}=fixture(t),chat=session('scope')
  for(const [command,online] of [
    ['new 不需要联网，只整理已有资料',false],['new 不要做成空白工程，搜集三条',true],
    ['new 别做成空白画板，先搜集几条',true],['search 不用搜索太多，先收 3 条',true],
    ['update 请确保“不联网”',false],['search 搜集离线地图资料',true],
  ]){
    const target=await chat.queue(command),cur=await chat.call('current')
    assert.ok(cur.widgets.length>0,command)
    assert.equal(!!cur.budget,online,command)
    assert.equal(cur.actions.includes('collect'),online,command)
    assert.equal(cur.actions.includes('limits'),online,command)
    const denial=guardCall(guards,chat,'web_search',{queries:['test']})
    if(online)assert.equal(denial,undefined)
    else {
      assert.match(denial,/没有联网/)
      assert.equal(chat.invoke('extend').kind,'error')
      await assert.rejects(chat.call('collect',{...target,items:[]}),/未授权/)
    }
    await chat.call('finish',target)
  }
  for(const prompt of ['不要保留手动位置，全部重排','不用保留手动位置，按主题排']){
    const target=await chat.queue('layout '+prompt),cur=await chat.call('current')
    assert.ok(cur.widgets.every(w=>!w.fixed))
    const widgets=cur.widgets.map(({id})=>({id}))
    const x=cur.widgets[0].x+10
    widgets[0].x=x
    await chat.call('layout',{...target,revision:cur.revision,columns:cur.columns,widgets,reason:'移动'})
    assert.equal(desk.get(target.project).layout.widgets[0].x,x)
    await chat.call('finish',target)
  }
})

test('省略要求沿用已保存的空白或离线目标；另发明确要求才恢复任务基线',async t=>{
  const {session,desk}=fixture(t),chat=session('fallback')
  for(const goal of ['只建空白工程','请勿联网']){
    const p=desk.create({goal})
    desk.bind(chat.id,p.id)
    for(const task of ['search','update',`new --project ${p.id} --request fallback-${p.id}`]){
      const target=await chat.queue(task),cur=await chat.call('current')
      assert.equal(cur.budget,undefined)
      assert.ok(!cur.actions.includes('collect'))
      assert.equal(desk.get(p.id).runs[0].prompt,goal)
      await chat.call('finish',target)
    }
    const target=await chat.queue('search 先搜三条')
    assert.ok((await chat.call('current')).actions.includes('collect'))
    await chat.call('finish',target)
  }
})

test('历史预算不凌驾于原任务范围，续搜预检失败不写入，提交前中断不悬挂',async t=>{
  const {session,desk}=fixture(t),chat=session('legacy-scope')
  const p=desk.create({title:'旧工程'})
  desk.bind(chat.id,p.id)
  await chat.enable()
  function prior(prompt){
    desk.start(p.id,chat.id,prompt,undefined,{task:'new',active:true})
    const stored=desk.get(p.id)
    Object.assign(stored.runs[0],{status:'completed',ended:desk.now()})
    desk.save(stored)
    return desk.get(p.id)
  }
  for(const prompt of ['不想联网','只建空白工程','请勿联网，同时联网搜索']){
    const before=prior(prompt)
    assert.match(chat.invoke('extend').text,/不允许续搜|范围.*矛盾/)
    assert.deepEqual(desk.get(p.id),before)
    assert.equal(chat.inbox.length,0)
  }
  prior('不用搜索太多，先收 3 条')
  const original=desk.extendBudget.bind(desk),controller=new AbortController()
  desk.extendBudget=(...args)=>{
    const run=original(...args)
    controller.abort()
    return run
  }
  assert.equal(chat.invoke('extend',{signal:controller.signal}).kind,'error')
  assert.equal(desk.get(p.id).runs[0].status,'failed')
  assert.equal(chat.inbox.length,0)
})

test('一个 new 轮次能搜索、收录、按已核实资料创建分组并排版，省略绑定时保留原状',async t=>{
  const {session,desk}=fixture(t)
  const chat=session('combined'),target=await chat.queue('new 官方教程')
  await chat.call('current')
  await chat.call('collect',{...target,items:[{url:'https://example.org/a',title:'教程'}]})
  const {records:[r]}=await chat.call('read')
  const current=await chat.call('current')
  const widgets=current.widgets.map(({id})=>({id}))
  const add=ids=>chat.call('layout',{...target,revision:current.revision,columns:2,reason:'分类',widgets:[...widgets,{type:'cards',title:'官方',recordIds:ids}]})
  await assert.rejects(add(['missing']),/有效资料/)
  await add([r.id])
  assert.ok(desk.get(target.project).layout.widgets.slice(0,-1).every(w=>!w.recordIds))
  assert.deepEqual(desk.get(target.project).layout.widgets.at(-1).recordIds,[r.id])
  await chat.call('finish',target)
  assert.equal(desk.get(target.project).runs.length,1)
})

test('DSH web 工具先读实际预算，按查询数拦截；追加只接受真实命令，续搜不重复初始化工程',async t=>{
  let now=1000
  const {session,desk,guards}=fixture(t,{now:()=>now})
  const chat=session('budget'),other=session('other')
  const p=desk.create({title:'追踪',budget:{tier:'custom',queries:2,fetches:1,minutes:1}})
  desk.bind(chat.id,p.id);desk.bind(other.id,p.id)
  await chat.enable()
  const target=await chat.queue('update 只查新文档')
  const search=(...queries)=>guardCall(guards,chat,'web_search',{queries})
  const fetch=()=>guardCall(guards,chat,'web_fetch',{url:'https://example.org'})
  assert.match(search('先搜索'),/先读取/)
  assert.match(chat.prompt(),/remaining/)
  const current=async()=>(await chat.call('current')).budget
  assert.deepEqual((await current()).remaining,{queries:2,fetches:1,minutes:1})
  assert.equal(search('a','b'),undefined)
  assert.match(search('c'),/已用尽/)
  assert.equal(fetch(),undefined)
  assert.match(fetch(),/已用尽/)
  assert.equal(guardCall(guards,other,'web_search'),undefined)
  now+=60000
  assert.match(fetch(),/时长已用尽/)
  for(const body of ['1','1 0','0 0 0','-1 0 0','0 0 1500','5 10 1.1'])assert.equal(chat.invoke('extend '+body).kind,'error')
  const add=()=>chat.command('extend 2 0 1',{commandId:'once'})
  assert.equal(add(),add())
  assert.equal(chat.inbox.length,1)
  assert.match(search('旧额度'),/先读取/)
  await assert.rejects(chat.call('finish',target),/追加.*current/)
  await chat.next(undefined,true)
  assert.match(chat.prompt(),/已主动追加.*current/)
  assert.doesNotMatch(chat.prompt(),/本次专用指引/)
  assert.deepEqual((await current()).remaining,{queries:2,fetches:0,minutes:1})
  assert.equal(search('又查'),undefined)
  await chat.call('finish',target)
  assert.match(search('迟到'),/没有联网/)
  chat.end()
  await chat.next(message('再搜一点'))
  assert.equal(desk.get(p.id).runs.length,1)
  assert.equal(search('普通查询'),undefined)
  await other.enable()
  assert.equal(other.invoke('extend').kind,'error')
  now+=24*3600000
  chat.command('extend')
  assert.equal(chat.inbox.length,1)
  await chat.next()
  assert.match(chat.prompt(),/只续搜/)
  const next=await chat.call('current')
  assert.equal(next.task,'search')
  assert.deepEqual(next.budget.limits,{queries:6,fetches:2,minutes:3})
  assert.deepEqual(next.budget.used,{queries:3,fetches:1,minutes:1})
  assert.equal(desk.get(p.id).runs[0].continuedFrom,target.runId)
  assert.equal(desk.overview().projects.length,1)
})

test('预算预留按真实执行对象结算：参数不符、调度前取消和后续守卫拒绝退回，网络失败不退',async t=>{
  const {session,guards,emit}=fixture(t),chat=session('reserve')
  await chat.queue('new 资料')
  const used=async()=>(await chat.call('current')).budget.used.queries
  const reserve=(count=1)=>{
    const exec={...chat.exec({queries:Array.from({length:count},(_,i)=>'查'+i)}),name:'web_search',definition:{}}
    for(const guard of guards)assert.equal(guard(exec),undefined)
    return exec
  }
  const result=(exec,code)=>emit('tools/result',exec,{isError:true,error:{info:{code}}})
  assert.equal(await used(),0)
  const large=reserve(11),small=reserve()
  assert.equal(await used(),12)
  emit('tools/execute',large,()=>{})
  result(large,'INVALID_ARGS');result(large,'INVALID_ARGS')
  assert.equal(await used(),1)
  result(small,'DENIED')
  assert.equal(await used(),0)
  for(const code of ['ABORTED_BEFORE_DISPATCH','TIMEOUT','ABORTED']){
    const exec=reserve()
    emit('tools/execute',exec,()=>{})
    result(exec,code)
  }
  assert.equal(await used(),2)
})

test('网络请求在守卫预留后才到时或关闭，实际派发前仍拦截并退回预留',async t=>{
  let now=1000
  const {session,guards,emit,desk}=fixture(t,{now:()=>now})
  for(const reason of ['off','timeout']){
    const chat=session(reason),{project}=await chat.queue('new 只查官方信息')
    const {budget}=await chat.call('current')
    const exec={...chat.exec({url:'https://example.org'}),name:'web_fetch'}
    for(const guard of guards)assert.equal(guard(exec),undefined)
    if(reason==='off')chat.command('off')
    else now+=budget.limits.minutes*60000
    assert.throws(()=>emit('tools/execute',exec,()=>assert.fail('不能联网')),/权限|时长已用尽/)
    emit('tools/result',exec,{isError:true,error:{}})
    assert.equal(desk.get(project).runs[0].budget.used.fetches,0)
  }
})

test('已登记定时更新需真实回执和 begin，预算生效且不为普通对话开启观测站',async t=>{
  const {session,desk,guards,access,routines}=fixture(t)
  const timer=session('timer'),p=desk.create({title:'自动更新',budget:{tier:'quick'}})
  desk.setRoutine(p.id,{id:'daily',sessionId:timer.id})
  routines.assertSession=async()=>{}
  await timer.next(reminder(p.id))
  const search=()=>guardCall(guards,timer,'web_search',{queries:['测试']})
  assert.match(search(),/先读取/)
  const run=await timer.call('begin',{project:p.id})
  assert.equal(run.budget.tier,'quick')
  assert.equal(search(),undefined)
  assert.equal((await timer.call('current')).budget.remaining.queries,7)
  assert.equal(access.status(timer.id).on,false)
  assert.equal(timer.invoke('on').kind,'error')
  assert.equal(timer.invoke('extend').kind,'error')
})
