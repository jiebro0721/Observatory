import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { build } from 'esbuild'
import { fixture } from './observatory-host.js'

// Exercise the actual action handlers against an isolated Workbench. Keep the
// injected hooks, timers and transport local to this module, even in the host's
// single-process test runner. No DSH window, user database or network is used.
const ui = new URL('../ui/',import.meta.url)
const source = await readFile(new URL('index.jsx',ui),'utf8')
const result = await build({
  stdin:{contents:source+'\nexport { App, Project, Dialog, Alert }\nexport {TaskMenu} from "./tasks.jsx"',
    loader:'jsx',resolveDir:fileURLToPath(ui)},
  bundle:true,write:false,format:'esm',target:'es2022',loader:{'.css':'empty'},
  banner:{js:`
    let env
    export const injectTest = input => { env = input }
    const fetch = async (url,options) => ({json:async()=>env.request(JSON.parse(options.body))})
    const window = {addEventListener(){},removeEventListener(){}}, document = window
    const setInterval = ()=>0, setTimeout = ()=>0, clearInterval = ()=>{}, clearTimeout = ()=>{}
    const React = {
      Fragment:Symbol('fragment'),
      createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)}),
      useState:initial=>env.state(initial), useRef:initial=>env.state(()=>({current:initial}))[0],
      useMemo:fn=>fn(), useCallback:(fn,deps)=>env.callback(fn,deps), useLayoutEffect:()=>{},
      useEffect:(fn,deps)=>env.effect(fn,deps)
    }
  `},
})
const { App, Project, Dialog, Alert, TaskMenu, injectTest } = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].contents).toString('base64')}`)
const tick = () => new Promise(resolve=>setImmediate(resolve))
const t = key=>key
const elements = node => node?.type ? [node,...node.children.flatMap(elements)] : []
const find = (nodes,type) => nodes.find(n=>n.type===type)?.props

function renderer(component,desk){
  const slots=[]
  let cursor, effects
  const env={
    request(payload){try{return {value:desk.action(payload)}}catch(error){return {error:error.message}}},
    state(initial){
      const i=cursor++
      if(!(i in slots))slots[i]=typeof initial==='function'?initial():initial
      return [slots[i],next=>{slots[i]=typeof next==='function'?next(slots[i]):next}]
    },
    callback(fn,deps){
      const i=cursor++,old=slots[i]
      if(!old||deps.some((dep,j)=>dep!==old.deps[j]))slots[i]={deps,fn}
      return slots[i].fn
    },
    effect(fn,deps){
      const i=cursor++,old=slots[i]
      if(!old||deps.some((dep,j)=>dep!==old.deps[j]))effects.push(()=>{
        old?.cleanup?.()
        slots[i]={deps,cleanup:fn()}
      })
    },
  }
  return props=>{
    injectTest(env)
    cursor=0;effects=[]
    const tree=elements(component(props))
    for(const effect of effects)effect()
    return tree
  }
}

async function mount(tctx,{side=false,host={}}={}){
  const f=fixture(tctx),{desk,edit}=f
  const {id}=desk.create({title:'操作测试'})
  desk.bind('a',id);desk.bind('b',id)
  edit(id,'materials.save',{item:{title:'甲',text:'第一段'}})
  const project=edit(id,'materials.save',{item:{title:'乙',text:'第二段'}})
  const render=renderer(App,desk)
  const args={t,host:{updateBinding(){},...host},side,sessionId:side?'a':undefined,request:{project:id,mode:'panel'}}
  const draw=()=>render(args)
  draw();await tick();draw();await tick()
  const props=()=>find(draw(),Project)
  assert.equal(props().project.id,id)
  return {...f,draw,props,project,id}
}

test('删除确认随选区或工程版本变化而失效，重新确认只处理新选区',async ctx=>{
  const {desk,props,project:p,id}=await mount(ctx)
  const [a,b]=p.records,widgetId=p.layout.widgets[0].id
  const select=r=>props().selectMany([{widgetId,recordId:r.id}])
  select(a)
  const board=renderer(Project,desk)
  const selection=()=>board(props()).find(n=>n.type?.name==='Selection')
  const panel=renderer(selection().type,desk)
  const actions=()=>panel(selection().props)
  const start=()=>actions().find(n=>n.props.label==='删除资料').props.onClick()
  const confirm=()=>actions().find(n=>n.type==='button'&&n.children.includes('移到回收站'))
  start();assert.ok(confirm())
  select(b);assert.equal(confirm(),undefined)
  start();assert.ok(confirm())
  await props().act({action:'pin'})
  assert.equal(confirm(),undefined)
  assert.equal(desk.get(id).records.length,2)
  start();confirm().props.onClick();await tick()
  assert.deepEqual(desk.get(id).records.map(r=>r.id),[a.id])
  assert.equal(props().refs.length,0)
})

test('异窗删除时保留画板行内编辑，取消后才能重新读取最新工程',async ctx=>{
  const {props,draw,project:p,edit,id,desk}=await mount(ctx)
  const item=p.records[0],editor={scrollIntoView(){},querySelector(){return null}}
  const scroller=draw().find(n=>n.props.className==='ob-scroll').props.ref
  scroller.current={querySelector:()=>editor,querySelectorAll:()=>[editor]}
  edit(id,'materials.batch',{operation:'delete',ids:[item.id]})
  await assert.rejects(props().act({action:'materials.save',item:{id:item.id,title:'未保存内容'}}),/复制.*取消编辑/)
  assert.equal(props().project.records[0].id,item.id)
  assert.equal(desk.get(id).records.length,1)
  find(draw(),Alert).refresh();await tick()
  assert.equal(props().project.records.length,2)
  scroller.current=null
  find(draw(),Alert).refresh();await tick()
  assert.equal(props().project.records.length,1)
})

test('从侧栏选择另一对话或新建时保留明确目标，当前对话只开任务菜单',async ctx=>{
  const opens=[]
  const {props,draw}=await mount(ctx,{side:true,host:{introduce:async(p,sid)=>opens.push(sid)}})
  await props().ask(null,'b');await props().ask(null,null);await props().ask(null,'a')
  assert.deepEqual(opens,['b',null])
  assert.equal(find(draw(),Dialog).modal.mode,'menu')
})

test('提交后回执丢失，切换连续模式再原样重试不会二次入队',async ctx=>{
  let chat,lost=true
  const host={taskService(){},prepareSession:async(p,sid)=>sid,async runTask(sid,id,task,request,body){
    assert.equal(sid,chat.id)
    chat.command(`${task} --project ${id} --request ${request}\n${body}`)
    if(lost){lost=false;throw new Error('未收到回执')}
  }}
  const {props,session,desk,id}=await mount(ctx,{host})
  chat=session('b')
  const input={task:'review',sid:'b',body:'对比两个段落'}
  await props().submitTask(input)
  assert.equal(chat.inbox.length,1)
  await props().submitTask({task:'on',sid:'b',body:''})
  assert.equal(await props().submitTask(input),'b')
  assert.equal(chat.inbox.length,1)
  assert.equal(desk.get(id).runs.length,1)
  assert.equal(props().sessions[0],'b')
})

test('定时侧栏允许选择普通对话，切换连续模式丢失回执后重新核实再开放提交',async()=>{
  let enabled=false,reads=0
  const args={t,project:{id:'p',routine:{sessionId:'timer'}},sessionId:'timer',sessions:['ordinary'],initial:{task:'review',body:'阅读'},
    host:{sessionTitle:id=>id,async access(sid){assert.equal(sid,'ordinary');reads++;return {project:'p',on:enabled}}},
    async submitTask({sid,task}){assert.equal(sid,'ordinary');assert.equal(task,'on');enabled=true}}
  const menu=renderer(TaskMenu),draw=()=>menu(args)
  const submit=()=>draw().find(n=>n.props.type==='submit').props
  assert.equal(find(draw(),'select').value,'ordinary')
  await tick()
  assert.equal(submit().disabled,false)
  await draw().find(n=>n.children.includes('/ob on')).props.onClick()
  assert.equal(submit().disabled,true)
  await tick()
  assert.equal(reads,2)
  assert.ok(draw().some(n=>n.children.includes('/ob off')))
  assert.equal(submit().disabled,false)
})
