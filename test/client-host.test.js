import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import { fixture } from './observatory-host.js'

// Exercise the adapter and the props it hands to App without loading DSH or
// creating any real Sessions. The build injects React in the enclosing factory.
const source = await readFile(new URL('../ui/host.jsx', import.meta.url), 'utf8')
const { code } = await transform(source, { loader: 'jsx', format: 'esm' })
const shim = `const React = {
  createElement: (type, props) => ({ type, props }),
  useSyncExternalStore: (_, get) => get(), useMemo: fn => fn(), useEffect: fn => fn(),
}
const storage = new Map()
const localStorage = {getItem:k=>storage.get(k), setItem:(k,v)=>storage.set(k,v), removeItem:k=>storage.delete(k)}\n`
const { mount, clientModules } = await import(`data:text/javascript;base64,${Buffer.from(shim + code).toString('base64')}`)
const project = { id: 'a'.repeat(32) }
const path = 'C:\\library\\观测站'

function setup({ draft = 'applied', intent, limited = false, onBind, onCheck, disconnected=false, reply } = {}) {
  const slots = new Map(), events = new Map(), disposers = [], calls = [], tabs = []
  let active = 'original', currentPanel = null, onChange, onSelect, definition, decoration, close
  let navigation = new AbortController()
  const ids = ['original', 'archived']
  const session = id => { active = id; onChange?.() }
  const ctx = {
    effect: install => disposers.push(install()),
    get(key) { return this[key] },
    inject(keys, install) {
      if(keys.includes('remote')||keys.includes('remote.commands')){
        assert.deepEqual(keys,['remote','remote.commands'])
        if(!disconnected)install({effect:this.effect,remote:remoteService})
        return
      }
      if(keys.every(k => this[k]))install(this)
    },
    on(name, fn) { events.set(name, fn); disposers.push(() => events.delete(name)) },
    slots: {
      inject: (_, install) => disposers.push(install()),
      register(meta, render) { slots.set(meta.name, { meta, render }); return () => slots.delete(meta.name) },
    },
    layout: {
      beginNavigation() { navigation.abort(); navigation = new AbortController(); return navigation.signal },
      panelInfo: { getSnapshot: () => ({ activePanelId: currentPanel }), subscribe(fn) { onSelect = fn; return () => { onSelect = null } } },
      selectPanel(id) { currentPanel = id; navigation.abort(); onSelect() },
    },
    sidebarRight: {
      mounted: { getSnapshot: () => active, subscribe(fn) { onChange = fn; return () => { onChange = null } } },
      openTab(kind, { params }) { assert.equal(kind, definition.kind); tabs.push(params) },
      registerCloseHandler(_, fn) { close = fn; return () => { close = null } },
    },
    sidebarRightTabs: { register(meta) { definition = meta; return () => { definition = null } } },
    commandUi: { decorate(spec) { decoration = spec; return () => { decoration = null } } },
    workspaces: {
      list: { getSnapshot: () => ({ phase: 'ready', archivedSessionIds: ['archived'] }) },
      create(input) { calls.push(input); return { workspaceId: 'shared' } },
    },
    sessions: {
      list: { getSnapshot: () => ({ phase: 'ready', ids }) },
      create(input) { calls.push(input); const id = `fresh-${ids.length}`; ids.push(id); return id },
      using(id, options, run) {
        calls.push(['retain', id])
        try { return run({ binding: { sessionId: id, session: { getSnapshot: () => ({ blank: true }) } } }) }
        finally { calls.push(['release', id]) }
      },
    },
    conversation: { input: { for(){return {insertQuote(text,summary){calls.push(['quote',text,summary]);return draft==='applied'}}} } },
    get remote(){throw new Error('cannot get property "remote" without inject')},
    uiWorkspace: { openSession(id) { calls.push(['open', id]); session(id); ctx.layout.selectPanel(null) } },
  }
  const remoteService={commands:{async execute(...args){calls.push(['execute',...args]);return reply?reply(...args):{ok:true,value:{result:{kind:'success',text:'已排队'}}}}}}
  if (limited) { delete ctx.sidebarRight; delete ctx.conversation }
  async function call(payload) {
    calls.push(payload)
    if (payload.action === 'workspace') return { path }
    if (payload.action === 'bind') return onBind?.()
    if (payload.action === 'binding') return project
    if (payload.action === 'citations.check')return onCheck?.()
    if (payload.action === 'citations')return payload.refs.map((ref,i)=>({text:`quote-${i}`,summary:ref}))
    if (payload.action === 'intent') return intent?.()
  }
  mount(ctx, { App: 'App', Icon: 'Icon', t: text => text, call })
  const main = () => slots.get('main').render().props
  const command = (id = active, name = 'ob', kind = 'success') => events.get('command/executed')(id, name, { kind })
  return { host: main().host, calls, slots, ctx, tabs, session, command, decoration, main, close,
    dispose() {
      for (const fn of disposers.reverse()) fn()
      assert.equal(slots.size + events.size, 0)
      assert.ok(!definition && !decoration && !onChange && !onSelect && !close)
    },
  }
}

test('交给 Agent 只在本次导航打开任务菜单，切回对话不重放，主动再次打开仍有效',async()=>{
  const {host,slots,tabs,session,dispose}=setup()
  const render=slots.get('sidebar.right.pane.tab').render
  const sid=await host.introduce(project)
  const body=()=>render({sessionId:sid,useTabInfo:()=>({tab:{id:'qa',navigation:{params:tabs.at(-1)}}})}).props.request
  assert.equal(body().mode,'menu')
  assert.notEqual(body().mode,'menu')
  session('original');session(sid)
  assert.notEqual(body().mode,'menu')
  host.openPanel(sid,project.id,'menu')
  assert.equal(body().mode,'menu')
  dispose()
})

test('fresh sessions bind, open a menu and leave the composer untouched', async () => {
  const { host, calls, tabs, slots, dispose } = setup()
  assert.equal(slots.size, 5)
  assert.deepEqual(calls, [])
  const id = await host.introduce(project)
  assert.deepEqual(calls, [{ action: 'workspace' }, { path }, { workspaceId: 'shared' },
    { action: 'bind', sessionId: id, project: project.id }, ['retain', id],
    ['open', id], ['release', id]])
  assert.equal(tabs[0].mode,'menu')
  const next = await host.introduce({ id: 'b'.repeat(32) })
  assert.notEqual(id, next)
  assert.deepEqual(tabs.map(tab => tab.sessionId), [id, next])
  await host.introduce(project,'original',[{id:'card'},{id:'path'}])
  assert.deepEqual(calls.filter(c=>c[0]==='quote'),[['quote','quote-0',{id:'card'}],['quote','quote-1',{id:'path'}]])
  assert.equal(calls.some(c=>c[0]==='execute'),false)
  assert.equal(tabs.at(-1).mode,'panel')
  dispose()
})

test('过期引用在新建对话前被拒绝，不创建工作区、绑定或改动草稿',async()=>{
  const {host,calls,tabs,dispose}=setup({onCheck(){throw new Error('引用已过期')}})
  const refs=[{recordId:'missing',widgetId:'library',version:1}]
  await assert.rejects(()=>host.introduce(project,null,refs),/引用已过期/)
  assert.deepEqual(calls,[{action:'citations.check',project:project.id,refs}])
  assert.deepEqual(tabs,[])
  dispose()
})

test('workbench switches and tasks send separate native commands without touching drafts or attachments',async()=>{
  const {host,calls,tabs,ctx,dispose}=setup()
  ctx.conversation.input.for=()=>assert.fail('The command RPC must not access the composer')
  const sid=await host.prepareSession(project)
  const instructions='/ob new 追踪星舰\n  仅官方来源'
  const requests=[['on',instructions],['new',instructions],['organize','整理近一周的资料'],['layout','保留分组并对齐'],['off','']]
  for(const task of ['start','run'])await assert.rejects(host.runTask(sid,project.id,task,crypto.randomUUID(),'排版'),/检查对话和任务/)
  const expected=[]
  for(const [command,body] of requests){
    const requestId=crypto.randomUUID()
    await host.runTask(sid,project.id,command,requestId,body)
    expected.push(['execute',sid,`/ob ${command} --project ${project.id} --request ${requestId}\n${body}`,[]])
    assert.deepEqual(calls.filter(c=>c[0]==='execute'),expected)
  }
  assert.equal(calls.some(c=>['open','quote'].includes(c[0])),false)
  assert.equal(tabs.length,0)
  dispose()
  assert.throws(()=>host.taskService(),/尚未连接/)
})

test('仅整理资料可在首行追加版本范围，无选择沿用原格式，不接触聊天引用和草稿',async()=>{
  const {host,calls,ctx,dispose}=setup()
  ctx.conversation.input.for=()=>assert.fail('must not access the composer')
  const selection=[{id:'a-1',version:3},{id:'B_2',version:1}],request=crypto.randomUUID()
  const body='为每条资料写说明\n  不改原文'
  await host.runTask('original',project.id,'organize',request,body,selection)
  await host.runTask('original',project.id,'organize',request,body,[])
  const line=`/ob organize --project ${project.id} --request ${request}`
  assert.deepEqual(calls.filter(c=>c[0]==='execute'),[
    ['execute','original',`${line} --selection a-1:3,B_2:1\n${body}`,[]],['execute','original',`${line}\n${body}`,[]],
  ])
  assert.ok(!calls.some(c=>c.action?.startsWith('citations')||c[0]==='quote'))
  dispose()
})

test('无效编号、版本、重复、超限或其他任务的选择不会送入命令服务',async()=>{
  const {host,calls,dispose}=setup()
  const run=(task,selection)=>host.runTask('original',project.id,task,crypto.randomUUID(),'要求',selection)
  const item={id:'a',version:1},many=Array.from({length:101},(_,n)=>({id:`r_${n}`,version:1}))
  for(const command of ['layout','new','on','off','compare'])await assert.rejects(run(command,[item]),/有效的资料范围/)
  for(const bad of [null,{},'a:1',[null],many,[item,item],[item,{...item,version:2}],
    ...['','a,b','a:1','a\n--project','b'.repeat(129),42].map(id=>[{...item,id}]),
    ...[0,-1,1.5,'1',Number.MAX_SAFE_INTEGER+1].map(version=>[{...item,version}])]){
    await assert.rejects(run('organize',bad),/有效的资料范围/)
  }
  assert.deepEqual(calls,[])
  await run('organize',many.slice(0,100))
  assert.equal(calls.filter(c=>c[0]==='execute').length,1)
  dispose()
})

test('整理命令与宿主解析一致，选区及多行要求原样入队，断线重试只产生一次任务',async ctx=>{
  const {desk,edit,session}=fixture(ctx),chat=session('original')
  const {id}=desk.create({title:'测试整理范围'})
  desk.bind(chat.id,id)
  const {records}=edit(id,'materials.save',{item:{title:'甲',text:'原始资料'}})
  const selection=[{id:records[0].id,version:1}],request=crypto.randomUUID(),body='只写资料说明\n/ob layout 不要执行'
  await chat.enable()
  let lost=true
  const {host,dispose}=setup({reply(sid,line){
    const result=chat.invoke(line.slice('/ob '.length))
    if(lost){lost=false;throw new Error('connection lost')}
    return {ok:true,value:{result}}
  }})
  const submit=()=>host.runTask(chat.id,id,'organize',request,body,selection)
  await assert.rejects(submit(),/原样重试/)
  await submit()
  const {runs}=desk.get(id)
  assert.equal(chat.inbox.length,1)
  assert.equal(runs.length,1)
  assert.partialDeepStrictEqual(runs[0],{task:'organize',requestId:request,prompt:body,selection})
  dispose()
})

test('宿主明确拒绝和提交后断线分别提示，均不改动对话输入或发第二次任务',async()=>{
  for(const rejected of [true,false]){
    const {host,calls,dispose}=setup({reply(){
      if(rejected)return {ok:true,value:{result:{kind:'error',text:'本轮被拒绝'}}}
      throw new Error('connection lost')
    }})
    const id=await host.prepareSession(project)
    await assert.rejects(host.runTask(id,project.id,'organize',crypto.randomUUID(),'排版'),err=>{
      assert.equal(!!err.rejected,rejected)
      assert.match(err.message,rejected?/本轮被拒绝/:/原样重试/)
      return true
    })
    assert.equal(calls.filter(c=>c[0]==='execute').length,1)
    assert.equal(calls.some(c=>['open','quote'].includes(c[0])),false)
    dispose()
  }
})

test('开关断线时仅提示核对对话状态，不声称提交任务或自动重试',async()=>{
  const {host,calls,dispose}=setup({reply(){throw new Error('disconnected')}})
  for(const task of ['on','off']){
    await assert.rejects(host.runTask('original',project.id,task,crypto.randomUUID()),/核对所选对话的状态.*未提交任务/)
  }
  assert.equal(calls.filter(c=>c[0]==='execute').length,2)
  dispose()
})

test('命令连接不可用时保留工作台，不创建或投递会话',async()=>{
  const {host,slots,calls,dispose}=setup({disconnected:true})
  assert.ok(slots.has('main'))
  assert.throws(()=>host.taskService(),/尚未连接/)
  assert.deepEqual(calls,[])
  dispose()
})

test('draft refusal, failed binding and inaccessible conversations do not navigate', async () => {
  for (const draft of ['blocked', 'preserved']) {
    const { host, calls, tabs, dispose } = setup({ draft })
    await assert.rejects(host.introduce(project, null, [{id:'ref'}]), /输入框/)
    assert.equal(calls.at(-1)[0], 'release')
    assert.equal(tabs.length, 0)
    assert.throws(() => host.openSession('archived', project.id))
    assert.throws(() => host.openSession('absent', project.id))
    dispose()
  }
  const { host, calls } = setup({ onBind: () => { throw Error('offline') } })
  await assert.rejects(host.introduce(project), /offline/)
  assert.equal(calls.at(-1).action, 'bind')
})

test('only successful local commands may navigate; ignore late and duplicate responses', async () => {
  const pending = Promise.withResolvers()
  const { command, session, calls, tabs, dispose } = setup({ intent: () => pending.promise })
  await command('original', 'other')
  await command('original', 'observatory')
  await command('original', 'ob', 'error')
  await command('elsewhere')
  assert.deepEqual(calls, [])
  const late = command()
  session('second')
  pending.resolve({ mode: 'list', query: 'term', nonce: 'request' })
  await late
  assert.equal(tabs.length, 0)
  session('original')
  await command()
  await command()
  assert.deepEqual(tabs, [{ sessionId: 'original', mode: 'list', query: 'term', nonce: 'request' }])
  dispose()
})

test('DSH owns the slash candidate; only workbench actions may open the task menu',async()=>{
  let mode='menu'
  const {command,decoration,tabs,calls,dispose}=setup({intent:()=>({mode,nonce:crypto.randomUUID()})})
  assert.equal(decoration,undefined)
  await command('original')
  mode='stay'
  await command('original')
  assert.deepEqual(tabs,[])
  assert.ok(calls.every(c=>c.action==='intent'))
  dispose()
})

test('preview is restored by session and tab until closed, never changing binding', () => {
  const { host, tabs, slots, close, calls, main, ctx, dispose } = setup()
  const body = slots.get('sidebar.right.pane.tab').render
  const tab = { id: 't1', navigation: {} }
  const render = sessionId => body({ sessionId, useTabInfo: () => ({ tab }) }).props
  host.openPanel('original', project.id, 'preview')
  tab.navigation.params = tabs[0]
  assert.equal(render('original').request.mode, 'preview')
  assert.deepEqual(render('second').request, {})
  tab.navigation.params = undefined
  assert.equal(render('original').request.project, project.id)
  assert.deepEqual(render('second').request, {})
  close('original', tab)
  assert.deepEqual(render('original').request, {})
  host.openMain(project.id)
  assert.equal(main().request.project, project.id)
  host.openMain(project.id,{preview:true,selected:'a1',filter:'原件'})
  assert.equal(main().request.mode,'preview')
  assert.equal(main().request.view.selected,'a1')
  assert.equal(main().request.view.filter,'原件')
  ctx.layout.selectPanel(null)
  assert.deepEqual(main().request, {})
  assert.deepEqual(calls, [])
  dispose()
})

test('use readable session names and retain editing when entering from manual creation', () => {
  const {host,ctx,tabs,dispose}=setup()
  assert.equal(host.sessionTitle('session-12345678-long'),'对话 · 12345678')
  ctx.sessions.list.getSnapshot=()=>({byId:{original:{title:'备课讨论'}}})
  assert.equal(host.sessionTitle('original'),'备课讨论')
  host.openPanel('original',project.id,'panel',true)
  assert.equal(tabs[0].editing,true)
  dispose()
})

test('manual workbench survives missing optional services', async () => {
  const { host, slots, calls, dispose } = setup({ limited: true })
  assert.deepEqual([...slots.keys()], ['sidebar.panellist', 'main'])
  assert.ok(clientModules.includes('@deepseek-ai/dsh-client-ui-sidebar-right'))
  await assert.rejects(host.introduce(project), /DSH/)
  assert.deepEqual(calls, [])
  dispose()
})

test('wait for sidebar adoption, and cancel retries on session change or disposal', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const { host, ctx, session, dispose } = setup()
  let attempts = 0
  ctx.sidebarRight.openTab = () => {
    if (++attempts !== 2) throw new Error('sidebarRight: no session surface is mounted')
  }
  host.openSession('original', project.id)
  assert.equal(attempts, 1)
  t.mock.timers.tick(25)
  assert.equal(attempts, 2)
  host.openPanel('original', project.id)
  session('another')
  session('original')
  t.mock.timers.tick(1000)
  assert.equal(attempts, 3)
  host.openPanel('original', project.id)
  dispose()
  t.mock.timers.tick(1000)
  assert.equal(attempts, 4)
})

test('slow bind cannot hijack a later user navigation or a disposed plugin', async () => {
  for (const unload of [false, true]) {
    const binding = Promise.withResolvers(), started = Promise.withResolvers()
    const { host, ctx, calls, tabs, dispose } = setup({ onBind: () => { started.resolve(); return binding.promise } })
    const pending = host.introduce(project)
    await started.promise
    if (unload) dispose()
    else ctx.layout.selectPanel('plugins')
    binding.resolve()
    if (unload) await assert.rejects(pending)
    else { await pending; dispose() }
    assert.equal(calls.some(call => call[0] === 'open'), false)
    assert.equal(tabs.length, 0)
  }
})
