import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { build,transform } from 'esbuild'
import { fixture } from './observatory-host.js'
import { workbenchEnglish } from '../ui/messages.js'
import { organizeDefault } from '../ui/view-state.js'

// Exercise the actual action handlers against an isolated Workbench. Keep the
// injected hooks, timers and transport local to this module, even in the host's
// single-process test runner. No DSH window, user database or network is used.
const ui = new URL('../ui/',import.meta.url)
const source = await readFile(new URL('index.jsx',ui),'utf8')
const result = await build({
  stdin:{contents:source+'\nexport { App, Home, Project, Dialog, Alert, hostMessages, formEnglish, boardEnglish }\nexport {TaskMenu} from "./tasks.jsx"'+
    '\nexport {Forms} from "./forms.jsx"\nexport {RunBudget} from "./budget.jsx"'+
    '\nexport {Overview,overviewData} from "./overview.jsx"\nexport {Studio} from "./studio.jsx"'+
    '\nexport {Attachment} from "./attachments.js"',
    loader:'jsx',resolveDir:fileURLToPath(ui)},
  bundle:true,write:false,format:'esm',target:'es2022',loader:{'.css':'empty'},
  banner:{js:`
    let env
    export const injectTest = input => { env = input }
    const fetch = async (url,options) => ({json:async()=>env.request(JSON.parse(options.body))})
    const window = {addEventListener(){},removeEventListener(){}}, document = window
    const setInterval = ()=>0, setTimeout = ()=>0, clearInterval = ()=>{}, clearTimeout = ()=>{}
    const requestAnimationFrame = fn=>fn()
    const React = {
      Fragment:Symbol('fragment'),
      createElement:(type,props,...children)=>({type,props:props||{},children:children.flat(Infinity)}),
      useState:initial=>env.state(initial), useRef:initial=>env.state(()=>({current:initial}))[0],
      useId:()=>env.state(()=>crypto.randomUUID())[0],
      useMemo:fn=>fn(), useCallback:(fn,deps)=>env.callback(fn,deps), useLayoutEffect:()=>{},
      useEffect:(fn,deps)=>env.effect(fn,deps)
    }
  `},
})
const { App, Home, Project, Dialog, Alert, TaskMenu, Forms, RunBudget, Overview, overviewData, Studio, injectTest, Attachment,
  hostMessages,formEnglish,boardEnglish } = await import(`data:text/javascript;base64,${Buffer.from(result.outputFiles[0].contents).toString('base64')}`)
const tick = () => new Promise(resolve=>setImmediate(resolve))
const t = key=>key
const elements = node => node?.type ? [node,...node.children.flatMap(elements)] : []
const find = (nodes,type) => nodes.find(n=>n.type===type)?.props

function renderer(component,desk,attach){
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
    attach?.(tree)
    for(const effect of effects)effect()
    return tree
  }
}

test('附件按工程复用请求，切换版本不闪回旧原件，失败可重试、阅读时无按钮',async ctx=>{
  const {desk,edit}=fixture(ctx), project=desk.create({title:'本地原件'}).id
  const image='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
  const file={name:'a.txt',mime:'text/plain',data:'YWJj'}
  const [r]=edit(project,'materials.save',{item:{type:'document',image,file}}).records
  const requests=[]
  let fail=true
  const provider={action:input=>{
    requests.push(input)
    if(fail&&input.blob===r.file.blob)throw new Error('本地附件缺失或损坏，请先恢复备份')
    return desk.action(input)
  }}
  const a=renderer(Attachment,provider), b=renderer(Attachment,provider)
  const photo={t,project,image:r.image,className:'om-thumb'}, doc={t,project,file:r.file}
  const initial=a(photo)
  assert.match(find(initial,'div').className,/om-thumb/)
  b(photo)
  await tick()
  assert.equal(requests.length,1)
  assert.equal(find(a(photo),'img').src,image)
  assert.equal(find(b(photo),'img').src,image)
  assert.equal(find(a(doc),'img'),undefined)
  await tick()
  const failed=a(doc)
  assert.equal(find(failed,'a'),undefined)
  assert.match(find(failed,'button')['aria-label'],/a\.txt.*损坏/)
  fail=false
  find(failed,'button').onClick({stopPropagation(){}})
  a(doc);await tick()
  assert.equal(find(a(doc),'a').href,'data:application/octet-stream;base64,YWJj')
  const foreign={...photo,project:desk.create({title:'其他工程'}).id,reading:true}
  assert.equal(find(b(foreign),'img'),undefined)
  await tick()
  assert.equal(find(b(foreign),'button'),undefined)
  assert.equal(find(b(foreign),'img'),undefined)
  assert.equal(requests.length,4)
})

test('离屏图片不读取；换到另一份文档后迟到的图片响应不会替换下载',async ctx=>{
  const project='temporary-project', photo={t,project,image:'ob-image:png:'+'a'.repeat(64)}
  const doc={t,project,file:{name:'下一份.txt',blob:'b'.repeat(64)}}
  const before=Object.getOwnPropertyDescriptor(globalThis,'IntersectionObserver')
  ctx.after(()=>{
    if(before)Object.defineProperty(globalThis,'IntersectionObserver',before)
    else delete globalThis.IntersectionObserver
  })
  let visible,disconnected=false
  globalThis.IntersectionObserver=class {
    constructor(notify) { visible=()=>notify([{isIntersecting:true}]) }
    observe(target) { assert.equal(target.kind,'placeholder') }
    disconnect() { disconnected=true }
  }
  const requests=[], late=Promise.withResolvers()
  const render=renderer(Attachment,{action:({blob})=>{
    requests.push(blob)
    return blob===doc.file.blob?'YWJj':late.promise
  }},tree=>{
    const ref=find(tree,'div')?.ref
    if(ref)ref.current={kind:'placeholder'}
  })
  render(photo);await tick()
  assert.deepEqual(requests,[])
  visible();await tick()
  assert.ok(disconnected)
  assert.deepEqual(requests,['a'.repeat(64)])
  render(doc);await tick()
  assert.equal(find(render(doc),'a').download,doc.file.name)
  late.resolve('b2xk');await tick()
  assert.equal(find(render(doc),'a').href,'data:application/octet-stream;base64,YWJj')
  assert.deepEqual(requests,['a'.repeat(64),doc.file.blob])
})

async function mount(tctx,{side=false,host={}}={}){
  const f=fixture(tctx),{desk,edit}=f
  const {id}=desk.create({title:'操作测试'})
  desk.bind('a',id);desk.bind('b',id)
  edit(id,'materials.save',{item:{title:'甲',text:'第一段'}})
  const project=edit(id,'materials.save',{item:{title:'乙',text:'第二段'}})
  const render=renderer(App,desk)
  const args={t,host:{updateBinding(){},sessionTitle:sid=>`对话 ${sid}`,...host},side,sessionId:side?'a':undefined,request:{project:id,mode:'panel'}}
  const draw=()=>render(args)
  draw();await tick();draw();await tick()
  const props=()=>find(draw(),Project)
  assert.equal(props().project.id,id)
  const navigate=async request=>{args.request=request;draw();await tick()}
  return {...f,draw,props,project,id,navigate}
}

test('右栏标题入口与原生状态回执不卸载同工程编辑器，外部切换工程不能丢弃节点或任务草稿',async ctx=>{
  const {draw,props,project:p,navigate,desk}=await mount(ctx,{side:true})
  const scroller=draw().find(n=>n.props.className==='ob-scroll').props.ref
  let blocked=0
  const editor={scrollIntoView(){blocked++},querySelector(){return null}}
  scroller.current={querySelector:()=>editor,querySelectorAll:()=>[editor]}
  props().setFilter('保留过滤')
  for(const request of [{mode:'panel',nonce:'header'},{mode:'panel',project:p.id,nonce:'status'}]){
    await navigate(request)
    assert.equal(props().filter,'保留过滤')
    assert.equal(blocked,0)
  }
  const other=desk.create({title:'另一个工程'})
  const preview=nonce=>navigate({mode:'preview',project:other.id,nonce})
  await preview('dirty')
  assert.equal(props().project.id,p.id);assert.equal(blocked,1)
  scroller.current=null
  props().open('menu',{task:'organize',body:'保留我的草稿'})
  await preview('modal')
  assert.equal(find(draw(),Dialog).modal.value.body,'保留我的草稿')
  props().close();await preview('closed');draw();await tick()
  assert.equal(props().project.id,other.id)
  assert.equal(props().readOnly,true)
})

test('主区与右栏同工程默认画板，节点编辑器只在同一窗口内互斥；原位阅读不写工程',async ctx=>{
  const {props,desk,id}=await mount(ctx),args=props()
  const p=desk.get(id),revision=p.revision
  const side=renderer(App,desk),input={t,side:true,sessionId:'a',host:args.host,request:{mode:'panel'}}
  const sidebar=()=>find(side(input),Project)
  sidebar();await tick();sidebar();await tick()
  const board=read=>{
    const render=renderer(Project,desk),draw=()=>render(read()),canvas=()=>draw().find(n=>n.type?.name==='FreeBoard')?.props
    assert.equal(read().project.id,id)
    const {renderWidget}=canvas(),editor=renderWidget(p.layout.widgets[0]).props.nodeEditor
    assert.ok(editor);assert.equal(editor,renderWidget(p.layout.widgets[1]).props.nodeEditor)
    draw().find(n=>n.props['aria-label']==='阅读模式').props.onClick()
    assert.equal(canvas().reading,true)
    assert.equal(canvas().readOnly,true)
    assert.equal(canvas().renderWidget(p.layout.widgets[0]).props.nodeEditor,editor)
    assert.ok(!draw().some(n=>n.type==='header'||n.type?.name==='Selection'||n.props.label==='在画板定位'||n.props['aria-label']==='阅读模式'))
    draw().find(n=>n.props['aria-label']==='退出阅读').props.onClick()
    assert.equal(canvas().reading,false)
    return editor
  }
  assert.notEqual(board(props),board(sidebar))
  assert.equal(desk.get(id).revision,revision)
})

test('原位阅读尊重未保存编辑，保留缩放、选区、筛选、位置；Esc 还原且没有旧单读入口',async ctx=>{
  for(const side of [false,true]){
    const {props,desk,project:p}=await mount(ctx,{side}),render=renderer(Project,desk)
    const draw=()=>render({...props(),project:{...p,legacyLayout:{revision:7,layout:p.layout}}})
    const board=()=>draw().find(n=>n.type?.name==='FreeBoard')?.props
    const id=p.layout.widgets[1].id,view={zoom:.64,x:24,y:-35,selected:[id]}
    assert.ok(!draw().some(n=>n.type?.name==='LegacyBoard'||n.props.download||n.children.some(s=>typeof s==='string'&&/旧布局|合并旧|旧侧栏/.test(s))))
    board().onView(view)
    props().toggle({recordId:p.records[0].id,widgetId:p.layout.widgets[0].id})
    props().setFilter('甲')
    const refs=props().refs
    const enter=nodes=>nodes.find(n=>n.props['aria-label']==='阅读模式').props.onClick()
    enter(render({...props(),mayLeaveField:()=>false}))
    assert.equal(board().reading,false)
    assert.equal(board().readWidget,undefined)
    enter(draw())
    for (const widget of p.layout.widgets) {
      const body=board().renderWidget(widget).props
      assert.ok(body.reading&&body.readOnly)
      assert.deepEqual(body.rows.map(r=>r.title),['甲'])
      assert.deepEqual(body.refs,[])
    }
    assert.equal(props().readOnly,true)
    await assert.rejects(props().act({action:'read'}),/只读预览/)
    const escape=extra=>draw()[0].props.onKeyDownCapture({key:'Escape',preventDefault(){},stopPropagation(){},...extra})
    escape({nativeEvent:{isComposing:true}})
    assert.equal(board().reading,true)
    escape()
    assert.equal(board().reading,false)
    assert.deepEqual(props().refs,refs)
    assert.equal(props().filter,'甲')
    assert.deepEqual(board().view,view)
    assert.equal(desk.get(p.id).revision,p.revision)
  }
})

const chatSwitch=nodes=>nodes.find(n=>n.props.role==='switch').props
const scopeControl=nodes=>nodes.find(n=>n.props.type==='checkbox').props
const pickTask=(nodes,id)=>nodes.find(n=>n.type==='button'&&n.children.some(c=>c?.type==='code'&&c.children.includes(id))).props.onClick()

test('任务菜单顶部有带状态的对话开关，整理与排版分开，底部仅保留提交任务',()=>{
  const nodes=renderer(TaskMenu)({t,project:{id:'p',code:'OB',title:'测试',goal:'目标'},host:{},initial:{task:'organize'}})
  assert.deepEqual(nodes.filter(n=>n.type==='code').map(n=>n.children[0]).slice(1),['new','search','review','organize','layout','compare','component','update'])
  for(const title of ['整理资料','排版画板','已关闭'])assert.ok(nodes.some(n=>n.children.includes(title)))
  for(const title of ['填入工程目标','取消'])assert.ok(!nodes.some(n=>n.children.includes(title)))
  const control=chatSwitch(nodes)
  assert.equal(control['aria-checked'],false)
  assert.equal(control.type,'button')
  assert.equal(control['aria-label'],'新建对话并开启')
  assert.ok(nodes.findIndex(n=>n.props===control)<nodes.findIndex(n=>n.props.className==='ob-task-list'))
  assert.ok(nodes.some(n=>n.props.id===control['aria-describedby']&&n.props.role==='status'))
  assert.equal(scopeControl(nodes).disabled,true)
  assert.equal(find(nodes,'textarea').required,true)
  const footer=nodes.find(n=>n.props.className?.includes('ob-task-bottom'))
  assert.deepEqual(elements(footer).filter(n=>n.type==='button').map(n=>n.props.type),['submit'])
})

test('任务菜单的开关、选择说明和错误均有英译，窄屏菜单样式可解析',async()=>{
  const source=await readFile(new URL('tasks.jsx',ui),'utf8')
  const labels=[...source.matchAll(/'([^'\n]*\p{Script=Han}[^'\n]*)'/gu)].map(match=>match[1])
  const en={...hostMessages,...formEnglish,...workbenchEnglish,...boardEnglish}
  for(const label of [...labels,organizeDefault,'请选择有效的资料范围','所选资料已变化，请重新选择资料','请指定要整理的资料，或明确填写全部资料。']){
    assert.match(en[label],/[a-z]/i,label)
  }
  const css=await readFile(new URL('workbench.css',ui),'utf8')
  const {warnings}=await transform(css,{loader:'css',target:'es2022'})
  assert.deepEqual(warnings,[])
  assert.match(css,/@container task-menu/)
})

test('任务窗口仍能正常关闭，右上角和 Esc 都会保护文字或勾选范围草稿',()=>{
  for(const kind of ['empty','body','selection']){
    let closed=0
    const props={t,project:{id:'p',records:[{id:'r'}]},refs:[{recordId:'r',widgetId:'library',version:1}],
      modal:{mode:'menu',value:{task:'organize',body:kind==='body'?'草稿':''}},close(){closed++}}
    const dialog=renderer(Dialog),draw=()=>dialog(props)
    const menu=renderer(TaskMenu),render=()=>menu(find(draw(),TaskMenu))
    if(kind==='selection')scopeControl(render()).onChange({target:{checked:true}})
    const form=find(render(),'form')
    const window=find(draw(),'dialog')
    window.ref.current={querySelector:selector=>selector==='[data-modified=true]'&&form['data-modified']}
    const close=()=>draw().find(n=>n.props.label==='关闭').props.onClick()
    const escape=()=>find(draw(),'dialog').onCancel({preventDefault(){}})
    close()
    if(kind!=='empty'){
      assert.equal(closed,0)
      assert.ok(draw().some(n=>n.children.includes('继续编辑')))
      escape()
      assert.ok(!draw().some(n=>n.children.includes('放弃草稿')))
      escape()
      assert.equal(closed,0)
      draw().find(n=>n.children.includes('放弃草稿')).props.onClick()
    }
    assert.equal(closed,1)
  }
})

test('同一工程的搜索摘要说明任务归属，优先本对话活跃轮次，另标出自动跟进',async ctx=>{
  const {props,desk,project}=await mount(ctx,{side:true}),render=renderer(Project,desk)
  const run=(sessionId,extra)=>({sessionId,status:'running',task:'search',started:1,prompt:'搜集 '+sessionId,...extra})
  const summary=runs=>{
    const node=render({...props(),project:{...project,runs}}).find(n=>n.type?.name==='RunSummary')
    return renderer(node.type,desk)(node.props).flatMap(n=>n.children).filter(s=>typeof s==='string').join('')
  }
  assert.match(summary([run('b'),run('a')]),/本对话.*搜集 a/)
  assert.match(summary([run('b')]),/其他对话 · 对话 b.*搜集 b/)
  assert.match(summary([run('timer',{routine:'daily'})]),/自动跟进/)
})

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

test('字段浮层保存只排除自己的表单，另有未完成编辑时保留双方输入',async ctx=>{
  const {props,draw,project:p,id,desk}=await mount(ctx)
  const item={id:p.records[0].id,title:'新标题'}, editor={}, other={scrollIntoView(){},querySelector(){return null}}
  const scroller=draw().find(n=>n.props.className==='ob-scroll').props.ref
  const editors=[editor,other]
  scroller.current={querySelectorAll:()=>editors}
  const save=()=>props().act({action:'materials.save',item},editor)
  await assert.rejects(save(),/请先保存或取消当前编辑/)
  assert.equal(desk.get(id).revision,p.revision)
  editors.pop();await save()
  assert.equal(desk.get(id).records[0].title,item.title)
})

test('异窗删除时保留画板字段编辑，取消后才能重新读取最新工程',async ctx=>{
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

test('首页快捷创建选择模板不自动提交，不显示迁移提示，模板失效不能创建',()=>{
  const library={preferences:{},templates:[{id:'one',title:'模板',layout:{widgets:[]}}]}
  const home=renderer(Home)
  const initial=home({t,library,projects:[],homeView:{},draft:'初次使用'})
  assert.equal(find(initial,'select').value,'default')
  for(const template of ['blank','one','missing']){
    const nodes=home({t,library,projects:[],homeView:{template,query:''},draft:'只创建，暂不执行',launch:()=>assert.fail()})
    assert.ok(!nodes.some(n=>n.props.role==='status'&&n.children.some(s=>/旧预设|独立侧栏/.test(s))))
    assert.equal(!!nodes.find(n=>n.props.type==='submit').props.disabled,template==='missing')
  }
})

test('概览基于真实资料按精确渠道/标记切换筛选；不受自身筛选影响，阅读时没有操作',async ctx=>{
  const {props,desk,project}=await mount(ctx), render=renderer(Project,desk), overview=renderer(Overview,desk)
  const records=[{id:'a',title:'月相',unread:true,channel:'手记'}, {id:'b',title:'草图',channel:'手记',star:true},
    {id:'c',title:'观月',star:true,channel:'手记二'}, {id:'d',title:'日记'}]
  const widget=project.layout.widgets.find(w=>w.type==='overview')
  const body=()=>{
    const p={...props(),project:{...project,records}}
    const board=render(p).find(n=>n.type?.name==='FreeBoard').props
    const b=board.renderWidget(widget)
    return find(renderer(b.type)(b.props),Overview)
  }
  const click=(name,extra)=>overview({...body(),...extra}).find(n=>n.props.title==='筛选画板 · '+name).props.onClick()
  assert.deepEqual(overviewData(body().records).counts,{all:4,star:2,unread:1})
  assert.deepEqual(overviewData(body().records).channels[0],['手记',2])
  click('已收藏',{mayLeaveField:()=>false});assert.equal(props().facet,'all')
  click('未读');assert.deepEqual(body().rows.map(r=>r.id),['a'])
  assert.equal(body().records.length,4)
  click('手记');assert.deepEqual(body().rows.map(r=>r.id),['a','b'])
  click('手记');assert.equal(body().rows.length,4)
  click('未标注渠道');assert.deepEqual(body().rows.map(r=>r.id),['d'])
  props().setFilter('月');click('已收藏')
  assert.deepEqual(body().rows.map(r=>r.id),['c'])
  assert.deepEqual(overviewData(body().records,props().filter).counts,{all:2,star:1,unread:1})
  const limited={...widget,recordIds:['c']}
  assert.ok(overview({...body(),reading:true}).some(n=>n.props['data-current']===true))
  assert.ok(overview({...body(),widget:limited}).some(n=>n.children.includes('仅统计组件内资料')))
  for(const extra of [{reading:true},{widget:limited,reading:true},{widget:limited,readOnly:true},{records:[]}])
    assert.equal(overview({...body(),...extra}).some(n=>n.type==='button'),false)
})

test('内置默认模板可预览、手动追加并定位新增内容，已有资料和个人模板不变，支持撤销',async ctx=>{
  const {props,desk,draw,project:p}=await mount(ctx)
  props().open('templates')
  const dialog=find(draw(),Dialog)
  const library=dialog.library, studio=renderer(Studio,desk)({...dialog,initial:'templates',onClose:dialog.close})
  const list=studio.find(n=>n.type?.name==='Templates')
  const render=renderer(list.type,desk), templates=()=>render(list.props)
  assert.equal(templates().some(n=>n.props.label==='删除'),false)
  templates().find(n=>n.props['aria-label']==='应用模板 默认面板').props.onClick()
  const preview=templates().find(n=>n.type?.name==='TemplateReview')
  assert.equal(preview.props.template.id,'default')
  const review=renderer(preview.type,desk)(preview.props)
  assert.equal(review.some(n=>n.children.includes('追加并避开现有组件')),true)
  const plans=review.filter(n=>n.type?.name==='LayoutMap').map(n=>renderer(n.type,desk)(n.props))
  const previewBoxes=nodes=>nodes.filter(n=>n.props.className==='os-outline').map(({props:{x,y,width,height}})=>[x,y,width,height])
  assert.deepEqual(previewBoxes(plans[0]),[[0,0,488,608],[504,216,384,392],[504,0,384,200]])
  assert.deepEqual(previewBoxes(plans[1]),previewBoxes(plans[0]))
  assert.deepEqual(previewBoxes(plans[2]).slice(-3),[[0,624,488,608],[504,840,384,392],[504,624,384,200]])
  assert.equal(plans[2].filter(n=>n.type==='g'&&n.props['data-change']==='added').length,3)
  assert.deepEqual(desk.get(p.id).layout,p.layout)
  await review.find(n=>n.children.includes('确认追加')).props.onClick()
  const after=props()
  assert.deepEqual(after.library,library)
  assert.deepEqual(after.project.records,p.records)
  assert.equal(after.project.layout.widgets.length,6)
  assert.deepEqual(after.view.canvas.jump.widgetIds,after.project.layout.widgets.slice(3).map(w=>w.id))
  await after.act({action:'undo'})
  assert.deepEqual(desk.get(p.id).layout,p.layout)
})

test('从侧栏选择另一对话或新建时保留明确目标，当前对话只开任务菜单',async ctx=>{
  const opens=[]
  const {props,draw}=await mount(ctx,{side:true,host:{introduce:async(p,sid)=>opens.push(sid)}})
  await props().ask(null,'b');await props().ask(null,null);await props().ask(null,'a')
  assert.deepEqual(opens,['b',null])
  assert.equal(find(draw(),Dialog).modal.mode,'menu')
})

test('先单独开启对话，正式任务与开关使用不同请求，回执丢失再原样重试不会二次入队',async ctx=>{
  let chat,lost=true
  const requests=[]
  const host={taskService(){},prepareSession:async(p,sid)=>sid,access:async sid=>access.status(sid),async runTask(sid,id,task,request,body){
    assert.equal(sid,chat.id)
    requests.push(request)
    chat.command(`${task} --project ${id} --request ${request}\n${body}`)
    if(task==='review'&&lost){lost=false;throw new Error('未收到回执')}
  }}
  const {props,session,desk,id,access,draw}=await mount(ctx,{host})
  chat=session('b')
  const input={task:'review',sid:'b',body:'对比两个段落'}
  await props().submitTask(input)
  assert.equal(requests.length,0)
  const linked=await props().submitTask({...input,task:'on',body:`/ob review ${input.body}\n只比较现有资料`})
  assert.equal(linked,'b',find(draw(),Alert)?.error)
  assert.equal(desk.get(id).runs.length,0)
  assert.equal(chat.inbox.length,1)
  await chat.next()
  assert.equal(chat.tool(),undefined)
  assert.match(chat.prompt(),/\/ob on/)
  assert.match(chat.prompt(),/只比较现有资料/)
  assert.match(chat.prompt(),/直接发送 \/ob new 会另建工程/)
  chat.end()
  await props().submitTask(input)
  assert.equal(chat.inbox.length,1)
  assert.equal(await props().submitTask(input),'b')
  assert.equal(requests.length,3)
  assert.notEqual(requests[0],requests[1])
  assert.equal(requests[1],requests[2])
  assert.equal(chat.inbox.length,1)
  assert.equal(desk.get(id).runs.length,1)
  assert.equal(props().sessions[0],'b')
})

test('严格模式没有可收录信源时，菜单只拦截实际需要搜集的任务',async()=>{
  const sent=[]
  const args={t,project:{id:'p',sourcePolicy:{mode:'only'}},sessionId:'a',
    library:{sources:[{url:'https://example.org/',enabled:false}]},
    host:{access:async()=>({project:'p',on:true})},async submitTask({task,body}){sent.push({task,body})}}
  for(const [task,body] of [['update','不需要联网，只整理已有资料'],['new','只建空白工程'],['search','不要联网，只看已有资料']]){
    const menu=renderer(TaskMenu),draw=()=>menu({...args,initial:{task,body:'搜集三条新闻'}})
    const send=()=>find(draw(),'form').onSubmit({preventDefault(){}})
    const disabled=()=>draw().find(n=>n.props.type==='submit').props.disabled
    draw();await tick()
    assert.equal(disabled(),true)
    await send()
    assert.equal(sent.length,0)
    find(draw(),'textarea').onChange({target:{value:'不要联网，请联网搜索'}})
    assert.equal(disabled(),true)
    find(draw(),'textarea').onChange({target:{value:body}})
    assert.equal(disabled(),false)
    await send()
    assert.deepEqual(sent.splice(0),[{task,body}])
  }
})

test('开启排队过程中不能重复开启或提交，可单独关闭并保留要求',async()=>{
  const sent=[]
  const args={t,project:{id:'p'},sessionId:'a',initial:{task:'new',body:'原目标'},
    host:{access:async()=>({project:'p',on:false,opening:true})},async submitTask(input){sent.push(input.task)}}
  const menu=renderer(TaskMenu),draw=()=>menu(args)
  draw();await tick()
  assert.ok(draw().some(n=>n.children.some(s=>typeof s==='string'&&s.includes('开启说明正在排队'))))
  assert.ok(draw().find(n=>n.props.type==='submit').props.disabled)
  assert.ok(draw().some(n=>n.children.includes('开启中')))
  assert.equal(chatSwitch(draw()).disabled,true)
  assert.equal(chatSwitch(draw())['aria-checked'],false)
  await draw().find(n=>n.children.includes('取消开启')).props.onClick()
  assert.deepEqual(sent,['off'])
  assert.equal(find(draw(),'textarea').value,'原目标')
})

test('定时侧栏只允许选择普通对话，开启回执丢失后重新核实再开放提交',async()=>{
  let enabled=false,reads=0
  const args={t,project:{id:'p',routine:{sessionId:'timer'}},sessionId:'timer',sessions:['ordinary'],initial:{task:'review',body:'阅读'},
    host:{sessionTitle:id=>id,async access(sid){assert.equal(sid,'ordinary');reads++;return {project:'p',on:enabled}}},
    async submitTask({sid,task}){assert.equal(sid,'ordinary');assert.equal(task,'on');enabled=true}}
  const menu=renderer(TaskMenu),draw=()=>menu(args)
  const submit=()=>draw().find(n=>n.props.type==='submit').props
  assert.equal(find(draw(),'select').value,'ordinary')
  await tick()
  assert.equal(submit().disabled,true)
  assert.equal(chatSwitch(draw())['aria-label'],'所选对话的观测站')
  await chatSwitch(draw()).onClick()
  assert.equal(submit().disabled,true)
  await tick()
  assert.equal(reads,2)
  assert.equal(chatSwitch(draw())['aria-checked'],true)
  assert.equal(submit().disabled,false)
})

function taskForm({draw,props,desk},initial){
  props().open('menu',initial)
  const menu=renderer(TaskMenu,desk)
  const render=()=>{
    const dialog=find(draw(),Dialog)
    assert.equal(dialog?.modal.mode,'menu')
    return menu({...dialog,initial:dialog.modal.value})
  }
  return {
    render,disabled:()=>render().find(n=>n.props.type==='submit').props.disabled,
    submit:()=>find(render(),'form').onSubmit({preventDefault(){}}),
    toggle:command=>{
      const control=chatSwitch(render())
      assert.equal(control['aria-checked'],command==='off')
      assert.ok(!control.disabled)
      return control.onClick()
    },
  }
}

test('新对话仅在用户点击开启后创建，开关保留多行要求，正式任务仍需另行提交',async ctx=>{
  const sent=[],prepared=[]
  let enabled=false
  const host={taskService(){},sessionTitle:sid=>sid,
    async prepareSession(p,sid){
      prepared.push(sid)
      if(sid)return sid
      desk.bind('fresh',p.id)
      return 'fresh'
    },
    async access(sid){return {project:desk.current(sid)?.id,on:enabled}},
    async runTask(sid,project,task,request,body){sent.push({sid,task,body});enabled=task!=='off'},
  }
  const app=await mount(ctx,{host}),{desk,props,draw}=app
  const body='/ob new 追踪星舰\n  保留限制，不联网',form=taskForm(app,{task:'new',sid:'',body})
  assert.equal(form.disabled(),true)
  await form.submit()
  await props().submitTask({task:'new',sid:'',body})
  await props().submitTask({task:'on',sid:'',body:'[ob-ref:quoted]'})
  assert.deepEqual(prepared,[])
  assert.deepEqual(sent,[])
  for(const command of ['on','off','on']){
    await form.toggle(command)
    assert.equal(form.disabled(),true)
    await tick()
    assert.equal(form.disabled(),command==='off')
    assert.equal(find(form.render(),'textarea').value,body)
    assert.equal(find(form.render(),'select').value,'fresh')
    assert.equal(draw().some(n=>n.children.includes('任务已排队')),false)
  }
  assert.deepEqual(sent,[{sid:'fresh',task:'on',body},{sid:'fresh',task:'off',body:''},{sid:'fresh',task:'on',body}])
  await form.submit()
  assert.deepEqual(prepared,['','fresh','fresh','fresh'])
  assert.deepEqual(sent.at(-1),{sid:'fresh',task:'new',body})
  assert.ok(draw().some(n=>n.children.includes('任务已排队')))
})

test('显式勾选才限定整理范围，开启只发手填要求，单独提交生成默认要求并复用原请求重试',async ctx=>{
  const sent=[]
  let enabled=false
  const host={taskService(){},prepareSession:async(p,sid)=>sid,access:async()=>({project:id,on:enabled}),
    async runTask(sid,project,task,request,body,selection){
      sent.push({sid,project,task,request,body,selection})
      if(task==='on')enabled=true
      else if(sent.length===2)throw new Error('未收到回执')
    },introduce(){assert.fail('整理任务不带入聊天引用')}}
  const app=await mount(ctx,{side:true,host}),{props,project,id,draw}=app
  const [a,b]=project.records
  props().selectMany([{recordId:a.id},{recordId:a.id,field:'title',start:0,end:1},{recordId:b.id}])
  const form=taskForm(app,{task:'organize',body:'仅概括正文'})
  assert.equal(chatSwitch(form.render())['aria-label'],'当前对话的观测站')
  await tick()
  assert.equal(scopeControl(form.render()).checked,false)
  assert.equal(find(form.render(),'textarea').required,true)
  scopeControl(form.render()).onChange({target:{checked:true}})
  await form.toggle('on')
  assert.equal(form.disabled(),true)
  await tick()
  assert.equal(sent.length,1)
  assert.partialDeepStrictEqual(sent[0],{sid:'a',project:id,task:'on',body:'仅概括正文',selection:undefined})
  assert.equal(scopeControl(form.render()).checked,true)
  const input=find(form.render(),'textarea')
  assert.equal(input.value,'仅概括正文')
  assert.equal(input.required,false)
  input.onChange({target:{value:'[ob-ref:quoted]'}})
  assert.equal(form.disabled(),true)
  find(form.render(),'textarea').onChange({target:{value:'  '}})
  assert.equal(find(form.render(),'form')['data-modified'],true)
  assert.equal(form.disabled(),false)
  await form.submit()
  const expected=[a.id,b.id].sort().map(id=>({id,version:1}))
  assert.partialDeepStrictEqual(sent[1],{sid:'a',project:id,task:'organize',body:organizeDefault,selection:expected})
  assert.equal(find(draw(),Dialog).error,'未收到回执')
  assert.equal(form.disabled(),true)
  await tick()
  assert.equal(form.disabled(),false)
  await form.submit()
  assert.equal(sent.length,3)
  assert.deepEqual(sent[2],sent[1])
  assert.equal(find(draw(),Dialog),undefined)
  assert.equal(props().refs.length,3)
})

test('整理可只填文字，未勾选、取消勾选或改成排版均不携带范围，空白要求禁止提交',async()=>{
  const sent=[],project={id:'p',records:[{id:'a'}]},refs=[{project:'p',recordId:'a',widgetId:'library',version:1}]
  const args={t,project,refs,sessionId:'a',host:{access:async()=>({project:'p',on:true})},initial:{task:'organize'},
    async submitTask(input){sent.push(input);return 'a'}}
  const menu=renderer(TaskMenu),draw=()=>menu(args),submit=()=>find(draw(),'form').onSubmit({preventDefault(){}})
  const type=value=>find(draw(),'textarea').onChange({target:{value}})
  const check=checked=>scopeControl(draw()).onChange({target:{checked}})
  draw();await tick()
  await submit()
  type('整理上周资料');await submit()
  check(true);check(false);await submit()
  check(true);await submit()
  pickTask(draw(),'layout')
  assert.ok(!draw().some(n=>n.props.type==='checkbox'))
  assert.equal(find(draw(),'textarea').required,true)
  type(' ');await submit()
  type('整理组件分组');await submit()
  assert.deepEqual(sent.map(({task,body,selection})=>[task,body,selection]),[
    ['organize','整理上周资料',undefined],['organize','整理上周资料',undefined],
    ['organize','整理上周资料',[{id:'a',version:1}]],['layout','整理组件分组',undefined],
  ])
})

test('设置返回时恢复任务和选区，刷新发现所选版本变化后阻止提交，保留草稿',async ctx=>{
  const host={access:async()=>({project:id,on:true})}
  const app=await mount(ctx,{host}),{project,id,props,draw,edit}=app
  const [a,b]=project.records
  props().selectMany([{recordId:a.id},{recordId:b.id}])
  const form=taskForm(app,{task:'organize',sid:'b',body:'保留要求'})
  scopeControl(form.render()).onChange({target:{checked:true}})
  form.render().find(n=>n.children.includes('在工程设置中允许 Agent 创建新组件')).props.onClick()
  const settings=find(draw(),Dialog)
  assert.equal(settings.modal.fromMenu,true)
  const settingsDialog=renderer(Dialog)(settings)
  find(settingsDialog,Forms).close()
  const menu=renderer(TaskMenu)
  const render=()=>{
    const dialog=find(draw(),Dialog)
    assert.equal(dialog.modal.mode,'menu')
    return menu({...dialog,initial:dialog.modal.value})
  }
  assert.equal(scopeControl(render()).checked,true)
  assert.equal(find(render(),'select').value,'b')
  await tick()
  assert.equal(render().find(n=>n.props.type==='submit').props.disabled,false)
  edit(id,'materials.save',{item:{id:a.id,title:'版本已变更',text:'新版'}})
  find(draw(),Dialog).refresh();await tick()
  assert.equal(chatSwitch(render()).disabled,true)
  await tick()
  assert.equal(chatSwitch(render())['aria-checked'],true)
  assert.equal(find(render(),'textarea').value,'保留要求')
  assert.equal(scopeControl(render()).checked,true)
  assert.ok(render().some(n=>n.children.includes('所选资料已变化，请重新选择资料')))
  assert.equal(render().find(n=>n.props.type==='submit').props.disabled,true)
  scopeControl(render()).onChange({target:{checked:false}})
  assert.equal(render().find(n=>n.props.type==='submit').props.disabled,false)
})

test('不可用时开关和提交均禁用，刷新后显示真实状态，超出选择上限仍可指定文字范围',async()=>{
  const records=Array.from({length:101},(_,i)=>({id:`r_${i}`}))
  const refs=records.map(({id})=>({recordId:id,widgetId:'library',version:1}))
  const answers=[null,{project:'other',on:true},{project:'p',on:true}]
  const args={t,sessionId:'a',project:{id:'p',records},refs,initial:{task:'organize',body:'整理上月资料'},
    host:{async access(){const answer=answers.shift();if(!answer)throw new Error('offline');return answer}}}
  const menu=renderer(TaskMenu),draw=()=>menu(args)
  assert.equal(chatSwitch(draw()).disabled,true)
  for(const hint of ['暂时无法核对对话状态','对话关联已变更，请重新选择']){
    await tick()
    assert.ok(draw().some(n=>n.children.includes('不可用')))
    assert.ok(draw().some(n=>n.children.includes(hint)))
    assert.equal(chatSwitch(draw()).disabled,true)
    assert.equal(draw().find(n=>n.props.type==='submit').props.disabled,true)
    draw().find(n=>n.children.includes('重新读取')).props.onClick()
    assert.equal(chatSwitch(draw()).disabled,true)
  }
  await tick()
  assert.ok(draw().some(n=>n.children.includes('已开启')))
  assert.equal(scopeControl(draw()).disabled,true)
  assert.ok(draw().some(n=>n.children.includes('一次最多整理 100 条已选资料，请缩小选择范围。')))
  assert.equal(draw().find(n=>n.props.type==='submit').props.disabled,false)
  args.readOnly=true
  assert.equal(chatSwitch(draw()).disabled,true)
  assert.equal(draw().find(n=>n.props.type==='submit').props.disabled,true)
})

test('提交前已关闭、已换绑或发出后被拒绝，保留任务输入，不显示排队成功',async ctx=>{
  for(const reason of ['off','rebind','rejected']){
    let active=true,attempts=0
    const host={taskService(){},prepareSession:async(p,sid)=>sid,
      async access(sid){return {project:desk.current(sid)?.id??null,on:active}},
      async runTask(){
        attempts++;active=false
        desk.bind('a',null)
        throw Object.assign(new Error('当前对话尚未开启观测站。请先发送 /ob on，本次未执行任务。'),{rejected:true})
      },
    }
    const app=await mount(ctx,{side:true,host}),{draw,desk}=app
    const body='只排版，不改内容',form=taskForm(app,{task:'layout',body})
    form.render();await tick()
    assert.equal(form.disabled(),false)
    if(reason==='off')active=false
    if(reason==='rebind')desk.bind('a',null)
    await form.submit()
    assert.equal(attempts,reason==='rejected'?1:0)
    assert.match(find(draw(),Dialog).error,reason==='rebind'?/关联已变更/:/\/ob on/)
    assert.equal(form.disabled(),true)
    await tick()
    assert.equal(form.disabled(),true)
    find(draw(),Dialog).refresh();await tick()
    assert.equal(find(form.render(),'textarea').value,body)
    assert.equal(draw().some(n=>n.children.includes('任务已排队')),false)
  }
})

test('切换目标后忽略迟到的启用状态；开关回执成功也不替代实际状态',async()=>{
  const pending=Promise.withResolvers(),sent=[]
  const args={t,project:{id:'p'},sessions:['old','new'],initial:{task:'search',body:'仅官网'},
    host:{sessionTitle:sid=>sid,access:async sid=>sid==='old'?pending.promise:{project:'p',on:false}},
    async submitTask({sid,task}){sent.push([sid,task]);return sid}}
  const menu=renderer(TaskMenu),draw=()=>menu(args)
  find(draw(),'select').onChange({target:{value:'new'}})
  draw();await tick()
  pending.resolve({project:'p',on:true});await tick()
  assert.ok(draw().find(n=>n.props.type==='submit').props.disabled)
  await chatSwitch(draw()).onClick()
  draw();await tick()
  assert.ok(draw().find(n=>n.props.type==='submit').props.disabled)
  assert.deepEqual(sent,[['new','on']])
})

function renderForm(mode,props){
  const view=renderer(Forms)({mode,t,...props}).find(n=>typeof n.type==='function')
  const render=renderer(view.type)
  return ()=>render(view.props)
}

test('移除计划只确认窗口内看到的版本，冲突后必须刷新',async()=>{
  const project={id:'p'},requests=[]
  const draw=renderForm('routine',{project,schedule:async payload=>{
    requests.push(payload)
    if(payload.operation==='view')return {id:'old',updatedAt:'v1',frequency:'daily',active:true}
    throw new Error('DSH 任务已被修改，请刷新后重试')
  }})
  draw();await tick()
  draw().find(n=>n.children.includes('移除计划')).props.onClick()
  project.routine={id:'replacement',updatedAt:'v2'}
  draw().find(n=>n.children.includes('确认移除')).props.onClick();await tick()
  assert.deepEqual(requests,[{operation:'view'},{operation:'remove',expectedRoutineId:'old',expectedUpdatedAt:'v1'}])
  assert.ok(!draw().some(n=>n.children.includes('确认移除')))
  const status=draw().find(n=>n.type?.name==='ScheduleStatus').props
  assert.equal(status.sync,'failed')
  assert.equal(status.busy,false)
  status.refresh();await tick()
  assert.ok(draw().some(n=>n.children.includes('移除计划')))
})

test('手动创建直接列出默认面板、空白和个人模板',()=>{
  const templates=[{id:'one',title:'笔记',layout:{widgets:[]}}]
  const draw=renderForm('manual',{library:{templates}})
  assert.equal(find(draw(),'select').defaultValue,'default')
  assert.deepEqual(draw().filter(n=>n.type==='option').map(n=>n.props.value).sort(),['blank','default','one'])
  assert.ok(!draw().some(n=>n.props.role==='status'))
})

test('工程搜索预算选择三档、自定义范围与草稿切换，保存后按工程回显且不影响渠道上限',ctx=>{
  const {desk}=fixture(ctx)
  const project=desk.create({title:'测试预算',limits:{讲义:2}})
  function settings(p){
    const nodes=renderForm('settings',{project:p,act:input=>desk.action({project:p.id,revision:p.revision,...input})})()
    const budget=nodes.find(n=>n.type?.name==='SearchBudget')
    const render=renderer(budget.type,desk), draw=()=>render(budget.props)
    const field=name=>draw().find(n=>n.props.name===name)?.props
    const change=(name,value)=>field(name).onChange({target:{value}})
    return {field,change,draw,save:nodes[0].props.save}
  }
  const {field,change,draw,save}=settings(project)
  assert.equal(field('budgetTier').value,'standard')
  assert.deepEqual(draw().filter(n=>n.type==='option').map(n=>n.props.value),['quick','standard','deep','custom'])
  change('budgetTier','quick')
  assert.ok(draw().some(n=>n.children.includes('查询 8 · 原文访问 15 · 3 分钟')))
  change('budgetTier','custom')
  for(const [key,max,initial,value] of [['queries',1000,8,'14'],['fetches',5000,15,'71'],['minutes',1440,3,'22']]){
    assert.partialDeepStrictEqual(field(key),{type:'number',min:1,max,step:1,required:true,value:initial})
    change(key,value)
  }
  change('budgetTier','deep')
  assert.equal(field('queries'),undefined)
  assert.ok(draw().some(n=>n.children.includes('查询 100 · 原文访问 250 · 45 分钟')))
  change('budgetTier','custom')
  const data=new FormData()
  for(const key of ['title','goal','group','instructions'])data.set(key,project[key])
  for(const key of ['budgetTier','queries','fetches','minutes'])data.set(key,field(key).value)
  for(const type of project.allowed)data.append('allowed',type)
  data.set('channel','讲义');data.set('limit','2')
  save(data)
  const saved=desk.get(project.id)
  assert.deepEqual(saved.budget,{tier:'custom',queries:14,fetches:71,minutes:22})
  assert.deepEqual(saved.limits,project.limits)
  const reopened=settings(saved)
  assert.deepEqual(['budgetTier','queries','fetches','minutes'].map(key=>reopened.field(key).value),['custom',14,71,22])
})

test('搜索预算回显排队、用量、用尽项和续搜累计用量，无计量记录的旧轮次不显示预算',ctx=>{
  const {desk}=fixture(ctx), render=renderer(RunBudget,desk)
  const text=(run,compact=false)=>render({run,t,compact}).flatMap(n=>n.children)
    .filter(x=>typeof x==='string'||typeof x==='number').join('')
  assert.equal(text({status:'completed'}),'')
  const {id}=desk.create({title:'测试回显',budget:{tier:'custom',queries:2,fetches:3,minutes:2}})
  desk.bind('a',id)
  const run=desk.start(id,'a','查找讲义',undefined,{task:'search'})
  assert.match(text(run),/等待开始/)
  desk.activateBudget(id,'a',run.id)
  desk.chargeBudget(id,'a',run.id,'web_search',{queries:['甲','乙']})
  desk.chargeBudget(id,'a',run.id,'web_fetch',{url:'https://example.org'})
  const project=desk.get(id), finished=project.runs[0]
  Object.assign(finished,{status:'completed',ended:finished.budget.activeAt+95_000})
  desk.save(project)
  assert.match(text(finished),/查询 2 \/ 2.*原文访问 1 \/ 3.*1:35 \/ 2:00/)
  assert.match(text(finished,true),/已用尽: 查询/)
  const next=desk.extendBudget(id,'a',{queries:1,fetches:0,minutes:0})
  assert.match(text(next),/续搜累计预算.*查询 2 \/ 3.*1:35 \/ 2:00/)
  assert.equal(text(next,true),'')
})
