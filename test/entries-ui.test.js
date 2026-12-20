import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { transform } from 'esbuild'
import { materialsEnglish } from '../ui/material-messages.js'
import { recordMime } from '../ui/material-model.js'
import { sampleExplanation } from '../ui/design-model.js'
import { designEnglish } from '../ui/design-english.js'
import { checkSelection, referenceProblem, selectReferences } from '../ui/references.js'
import { arrange, restoreLayout, reviseLayout } from '../server/layout.js'
import { projectPath, widgetRecords } from '../server/projection.js'

const src = file => new URL(`../ui/${file}`, import.meta.url)
const uri = code => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
const unused = uri('export function PathDiagram(){} export function StickyNote(){} export function Overview(){} export const Icon=null; export function RunBudget(){} export function taskName(){} export function reportsCounts(){}')
const inspector = uri('export function useInspector(ref,shown,close,options){ref.inspector={shown,close,...options}}')
const studioStubs = uri('export default ""; export function titleOf(){} export function FreeBoard(){} export function ComponentDesigner(){} export function PresetDesigner(){}')
const modules = { './path.jsx':unused, './note.jsx':unused, './icons.jsx':unused, './overview.jsx':unused, './inspector.js':inspector,
  './budget.jsx':unused, './tasks.jsx':unused,
  './studio.css':studioStubs, './free-board.jsx':studioStubs, './design.jsx':studioStubs, './preset-designer.jsx':studioStubs }
for (const file of ['design-card.jsx','materials.jsx','widget.jsx','studio.jsx','project.jsx']) {
  const code = (await readFile(src(file),'utf8')).replace(/from '([^']+)'/g, (_,path) => `from '${modules[path] ?? src(path).href}'`)
  const result = await transform(code,{ loader:'jsx', format:'esm', target:'es2022' })
  assert.deepEqual(result.warnings, [])
  modules[`./${file}`] = uri(result.code)
}
const { WidgetBody } = await import(modules['./widget.jsx'])
const { Studio,studioEnglish } = await import(modules['./studio.jsx'])
const { Project } = await import(modules['./project.jsx'])

// Inspect handler arguments one component at a time. No DOM, project files or network.
function renderer(context) {
  const previous = globalThis.React
  context.after(() => { if (previous) globalThis.React = previous; else delete globalThis.React })
  let slots, cursor, calls
  globalThis.React = {
    createElement(component,props,...children) {
      const call = {component,props:{...props,children}}
      calls.push(call)
      return call
    },
    useState(initial) {
      const current = slots, i = cursor++
      if (!(i in current)) current[i] = typeof initial === 'function' ? initial() : initial
      return [current[i], value => { current[i] = typeof value==='function' ? value(current[i]) : value }]
    },
    useId:() => 'extra', useMemo:fn => fn(), useCallback:fn => fn, useRef:initial => slots[cursor++] ??= {current:initial},
    useEffect:fn => fn(), useLayoutEffect:fn => fn(),
  }
  function inspect({ component, props }) {
    const state = []
    return () => {
      slots = state; cursor = 0; calls = []
      component(props)
      const handlers = calls
      return {
        child:(name, where = () => true) => handlers.find(h => h.component?.name === name && where(h.props)),
        children:name => handlers.filter(h => h.component?.name === name),
        tool:label => handlers.find(h => h.props.label === label && h.props.onClick)?.props,
        element:(tag,where = () => true) => handlers.findLast(h => h.component === tag && where(h.props))?.props,
        count:name => handlers.filter(h => (h.component?.name || h.component) === name).length,
      }
    }
  }
  return inspect
}

function setup(context, type, overrides = {}) {
  const inspect=renderer(context)
  const writes = [], editors = [], selections = [], chats = [], placements = []
  const rows = [{id:'a',title:'甲',text:'甲乙',created:2,version:4,values:{available:false}}, {id:'b',title:'乙',created:1,version:1}]
  const widget = {id:'w',type}
  const project = {records:rows,layout:{widgets:[widget]},fields:[{id:'available',name:'可用',type:'boolean'}]}
  const props = {t:key => key,widget,project,rows,refs:[],act:async (payload,editor) => {writes.push(payload);editors.push(editor)},mayLeaveField:() => true,
    toggle:ref => selections.push(ref),selectMany:(list,append) => selections.push([list,append]),
    place:ids => placements.push(ids),bring:list => chats.push(list),...overrides}
  const body = inspect({component:WidgetBody,props})()
  const render = body.child('Entries') && inspect(body.child('Entries'))
  const entries = render?.()
  const row = entries?.child('RecordRow') && inspect(entries.child('RecordRow'))
  const actions = row?.().child('RecordActions') && inspect(row().child('RecordActions'))
  return {body,render,row,actions,inspect,entries,writes,editors,selections,chats,placements}
}

const ref = {widgetId:'w',recordId:'a',version:4}
const excerpt = {...ref,field:'text',start:0,end:1}
const other = {...ref,recordId:'b',version:1}

// Count visits to array elements instead of relying on a machine-specific
// timing threshold. A per-row filter/find/includes loop will exceed the budget.
function measured(items) {
  let reads=0
  const list=new Proxy(items,{get(target,key,receiver){
    if(typeof key==='string'&&/^\d+$/.test(key))reads++
    return Reflect.get(target,key,receiver)
  }})
  return {list,reads:()=>reads}
}

test('连续 1201 张卡片的渲染、Shift 全选及批量合并只线性访问引用和资料',context=>{
  const rows=Array.from({length:1201},(_,i)=>({id:`r${i}`,title:`标题${i}`,created:1201-i,text:'甲乙'}))
  const all=rows.map(r=>({recordId:r.id,widgetId:'w',version:1}))
  const part={...all[600],field:'text',start:0,end:1}
  const refs=measured([...all,part,{...part,nodeId:'n'},{...part,widgetId:'other'}])
  const {entries,inspect,selections}=setup(context,'cards',{rows,refs:refs.list})
  const cards=entries.children('RecordRow')
  assert.equal(cards.length,rows.length)
  for(const [i,call] of cards.entries()) {
    const card=inspect(call)()
    assert.equal(card.element('article')['data-picked'],true)
    if(!i||i===cards.length-1)card.tool('取消选中').onClick({shiftKey:!!i})
  }
  const [range,append]=selections[1]
  assert.equal(append,true)
  assert.equal(range.length,rows.length)
  assert.deepEqual(range[600],part)
  assert.ok(refs.reads()<=rows.length*4,`读取了 ${refs.reads()} 个引用`)
  const records=measured(rows)
  const result=selectReferences({id:'p',records:records.list},[],range)
  assert.equal(result.length,rows.length)
  assert.deepEqual(result[600],{...part,project:'p'})
  assert.ok(records.reads()<=rows.length*2,`合并时读取了 ${records.reads()} 条资料`)
})

test('大选区核对清单和剔除失效引用只逐批读取资料及绑定，100 条上限仅限聊天',context=>{
  const inspect=renderer(context),opened=[],changes=[]
  const rows=Array.from({length:1201},(_,i)=>({id:`r${i}`,title:`标题${i}`}))
  const refs=rows.map(r=>({project:'p',widgetId:'w',recordId:r.id,version:1}))
  const records=measured(rows),bound=measured(rows.map(r=>r.id)),excluded=measured(rows.map(r=>`old-${r.id}`))
  const widget={id:'w',type:'cards',title:'卡片',recordIds:bound.list,excluded:excluded.list}
  const project={id:'p',revision:1,records:records.list,layout:{widgets:[widget]}}
  const props={t:key=>key,project,refs,view:{tab:'board'},open:(...args)=>opened.push(args),selectMany:list=>changes.push(list)}
  const selection=inspect({component:Project,props})().child('Selection')
  const render=inspect(selection),first=render()
  const chat=view=>view.element('button',p=>p.children.includes('带入对话'))
  assert.equal(chat(first).disabled,true)
  assert.equal(first.tool('删除资料').disabled,false)
  assert.equal(first.element('button',p=>p.children.includes('清除失效引用')),undefined)
  first.element('button',p=>p.title==='核对选中内容').onClick()
  const list=render()
  assert.equal(list.count('strong'),refs.length)
  list.element('button',p=>p.className?.includes('ow-ref-item')).onClick()
  assert.deepEqual(opened,[['detail',rows.at(-1),refs.at(-1)]])
  selection.props.refs=[...refs,{...refs[1],field:'title',version:2}]
  const stale=render()
  assert.equal(stale.tool('删除资料').disabled,true)
  stale.element('button',p=>p.children.includes('清除失效引用')).onClick()
  assert.deepEqual(changes,[refs])
  for(const data of [records,bound,excluded])assert.ok(data.reads()<=rows.length*8,`清单读取了 ${data.reads()} 个数组元素`)
  selection.props.refs=refs.slice(0,100)
  assert.equal(chat(render()).disabled,false)
  assert.equal(referenceProblem(project,selection.props.refs),'')
  assert.match(referenceProblem(project,refs.slice(0,101)),/100/)
})

test('批量验证保留节点、字段和片段来源，跨组件按本体去重，版本变化后重新校验',()=>{
  const project={id:'p',records:[{id:'a',title:'标题',text:'甲乙丙',version:4,values:{active:false}},{id:'b'}],
    fields:[{id:'active',name:'有效'}],layout:{widgets:[{id:'w',title:'卡片',excluded:['b']},
      {id:'graph',title:'图',type:'path',path:{nodes:[{id:'m'},{id:'n',recordIds:['a']}] }},
      {id:'auto',type:'timeline'},{id:'empty',type:'path'}]}}
  const node={...ref,widgetId:'graph',nodeId:'n'},field={...ref,field:'values.active'}
  const valid=[excerpt,node,field,{...ref,widgetId:'auto',nodeId:'tl-a'}]
  const stale=[other,{...ref,widgetId:'empty',nodeId:'tl-a'},{...node,nodeId:'m'},{...ref,version:3}]
  const result=checkSelection(project,[...valid,...stale])
  assert.deepEqual(result.valid,valid)
  assert.deepEqual(result.ids,['a','b'])
  assert.equal(result.problem,referenceProblem(project,stale))
  assert.equal(result.info(excerpt,x=>x).excerpt,'甲')
  assert.match(result.info(node,x=>x).source,/图 · 节点 2/)
  assert.match(result.info(field,x=>x).source,/卡片 · 有效/)
  project.records[0].version++
  const next=checkSelection(project,valid)
  assert.deepEqual(next.valid,[])
  assert.equal(next.info(excerpt,x=>x).excerpt,undefined)
})

test('卡片更多操作可以收起并返回焦点，带入只用原选区，多选拖拽仍按资料去重', context => {
  const {row,actions,entries,inspect,selections,chats,placements} = setup(context,'cards',{refs:[ref,excerpt,other]})
  assert.ok(row().tool('资料详情'))
  row().tool('取消选中').onClick({})
  inspect(entries.child('RecordRow',p => p.record.id === 'b'))().tool('取消选中').onClick({shiftKey:true})
  assert.deepEqual(selections,[ref,[[excerpt,other],true]])
  assert.equal(actions().tool('删除资料'),undefined)
  const trigger = actions().tool('更多操作')
  let focused = false
  trigger.buttonRef.current = { focus() { focused = true } }
  trigger.onClick()
  assert.equal(actions().tool('更多操作')['aria-controls'],'extra')
  actions().element('div').onKeyDown({key:'Escape',nativeEvent:{},preventDefault(){},stopPropagation(){}})
  assert.ok(focused)
  assert.equal(actions().tool('更多操作')['aria-expanded'],false)
  trigger.onClick()
  const place = actions().tool('加入画板')
  const transfer = {setData(type,value) { assert.equal(type,recordMime); assert.deepEqual(JSON.parse(value),['a','b']) }}
  place.onDragStart({dataTransfer:transfer,stopPropagation(){}})
  assert.equal(transfer.effectAllowed,'copy')
  place.onClick()
  assert.deepEqual(placements,[['a','b']])
  trigger.onClick()
  actions().tool('仅带入选中的字段或片段').onClick()
  assert.deepEqual(chats,[[excerpt]])
})

test('已收藏状态常驻，远程图片只加载主动展开的地址，更新后需要重新确认', context => {
  const record = {id:'a',title:'甲',star:true,image:'https://example.org/1.jpg'}
  const {row,actions,inspect,writes} = setup(context,'cards',{rows:[record]})
  assert.equal(actions().tool('取消收藏')['aria-pressed'],true)
  actions().tool('取消收藏').onClick()
  assert.deepEqual(writes,[{action:'materials.batch',operation:'unstar',ids:['a']}])
  const value = row().child('Value',p => p.field === 'image')
  const picture = inspect(value)
  assert.equal(picture().element('img'),undefined)
  picture().element('button').onClick()
  assert.equal(picture().element('img').src,record.image)
  assert.equal(picture().element('img').referrerPolicy,'no-referrer')
  value.props.reading=true
  assert.equal(picture().element('img').src,record.image)
  record.image = 'https://example.org/2.jpg'
  assert.equal(picture().element('img'),undefined)
  assert.equal(picture().element('button'),undefined)
  record.image = 'data:image/png;base64,AA=='
  assert.equal(picture().element('img').src,record.image)
})

test('表格选中 false 自定义值后在浮层编辑，不挤压原单元格，带编辑器提交布尔值', async context => {
  const {row,actions,inspect,selections,writes,editors} = setup(context,'table')
  actions().tool('更多操作').onClick()
  const fields = inspect(actions().child('FieldActions'))
  fields().element('select').onChange({target:{value:'values.available'}})
  assert.equal(fields().tool('选中字段 · 可用').disabled,false)
  fields().tool('选中字段 · 可用').onClick()
  assert.deepEqual(selections,[{...ref,field:'values.available'}])
  fields().tool('编辑字段 · 可用').onClick()
  assert.equal(actions().tool('更多操作')['aria-expanded'],false)
  const cell = inspect(row().child('Value',p => p.field === 'values.available'))()
  assert.equal(cell.element('select'),undefined)
  assert.equal(cell.element('span').children[0],'否')
  const editor = inspect(row().child('EditValue'))
  assert.equal(editor().element('select').value,'false')
  assert.equal(editor().element('div').popover,'manual')
  assert.equal(typeof editor().element('div').ref.inspector.close,'function')
  editor().element('select').onChange({target:{value:'true'}})
  assert.equal(editor().element('div').ref.inspector.close,null)
  const edit = editor().element('div',p=>p.className==='od-value')
  assert.equal(edit['data-modified'],true)
  const node = edit.ref.current = {}
  editor().element('select').ref.current = {reportValidity:()=>true,focus(){}}
  await editor().element('button',p=>p.children[0]==='保存').onClick()
  assert.deepEqual(writes,[{action:'materials.save',item:{id:'a',values:{available:true}}}])
  assert.equal(editors[0],node)
  assert.equal(row().child('EditValue'),undefined)
})

test('双击内置字段复用浮层，遵守长度与链接校验、输入法和外部冲突保护', async context => {
  const {row,inspect,writes} = setup(context,'cards')
  const trigger = {}, event = {target:{closest:()=>false},currentTarget:trigger,stopPropagation(){}}
  const open = field => {
    const value = row().child('Value',p=>p.field===field)
    inspect(value)().element('div').onDoubleClick(event)
    const editor = inspect(row().child('EditValue'))
    assert.equal(editor().element('div').ref.inspector.trigger.current,trigger)
    return editor
  }
  const text = open('text')
  assert.equal(text().element('textarea').maxLength,256000)
  text().element('button',p=>p.children[0]==='取消').onClick()
  const title = open('title')
  assert.equal(title().element('input').maxLength,240)
  const record = row().child('EditValue').props.record
  title().element('input').onChange({target:{value:'标题'}})
  const keydown = title().element('div',p=>p.className==='od-value').onKeyDown
  for (const [key,isComposing] of [['Enter',true],['Escape',false]]) {
    keydown({key,target:null,nativeEvent:{isComposing},stopPropagation(){}})
  }
  assert.ok(row().child('EditValue'))
  record.title='另一窗口的标题'
  assert.equal(title().element('button',p=>p.children[0]==='保存').disabled,true)
  assert.equal(title().element('span').role,'alert')
  title().element('button',p=>p.children[0]==='取消').onClick()
  record.url='https://example.org'
  const url = open('url')
  assert.equal(url().element('input').type,'url')
  assert.equal(url().element('input').maxLength,8192)
  url().element('input').onChange({target:{value:'not a url'}})
  url().element('input').ref.current={reportValidity:()=>false,focus(){}}
  await url().element('button',p=>p.children[0]==='保存').onClick()
  assert.deepEqual(writes,[])
  assert.ok(row().child('EditValue'))
})

test('保存失败不放弃浮层草稿，保存中无法由外部或取消关闭', async context=>{
  let reject
  const {row,inspect} = setup(context,'cards',{act:()=>new Promise((_,fail)=>{reject=fail})})
  const title = inspect(row().child('Value',p=>p.field==='title'))()
  title.element('div').onDoubleClick({target:{closest:()=>false},stopPropagation(){}})
  const edit = inspect(row().child('EditValue'))
  edit().element('input').onChange({target:{value:'留存的标题'}})
  edit().element('input').ref.current={reportValidity:()=>true,focus(){}}
  const pending = edit().element('button',p=>p.children[0]==='保存').onClick()
  assert.equal(edit().element('button',p=>p.children[0]==='取消').disabled,true)
  assert.equal(edit().element('div').ref.inspector.close,null)
  assert.equal(edit().element('div',p=>p.className==='od-value')['aria-busy'],true)
  reject(new Error('保存失败'))
  await pending
  assert.equal(edit().element('input').value,'留存的标题')
  assert.equal(edit().element('span').role,'alert')
  assert.equal(edit().element('button',p=>p.children[0]==='取消').disabled,false)
  assert.ok(row().child('EditValue'))
})

test('移出组件不是删除：锁定不显示移出，删除需通过草稿保护和回收站确认', context => {
  let allowed = false
  const {row,actions,writes} = setup(context,'cards',{widget:{id:'w',type:'cards',locked:true},mayLeaveField:() => allowed})
  const remove = () => { actions().tool('更多操作').onClick(); assert.equal(actions().tool('从组件移除'),undefined); actions().tool('删除资料').onClick() }
  remove()
  assert.equal(row().child('MaterialPrompt'),undefined)
  allowed = true
  remove()
  const prompt = row().child('MaterialPrompt').props
  assert.deepEqual(prompt.prompt,{kind:'delete',label:'甲'})
  prompt.cancel()
  assert.equal(row().child('MaterialPrompt'),undefined)
  assert.deepEqual(writes,[])
  remove()
  row().child('MaterialPrompt').props.confirm()
  assert.deepEqual(writes,[{action:'materials.batch',operation:'delete',ids:['a']}])
})

test('显示全部资料保留路径图的节点顺序，不受临时搜索影响，且可以撤销', context => {
  const records=['a','b','c'].map(id=>({id,title:id}))
  const graph={nodes:[{id:'one',x:0,y:0,recordIds:['a'],label:'手写'}],edges:[]}
  for(const entry of [{type:'path'},{type:'path',path:graph},{type:'timeline'},{type:'cards'}]){
    const widget={...entry,id:'w',title:'测试',recordIds:['b','a'],excluded:['b']}
    const project={records,layout:{columns:1,widgets:[widget]}}
    const {entries,body,inspect,writes}=setup(context,entry.type,{project,widget,rows:records.slice(0,1)})
    const controls=inspect((entries||body).child('Controls'))()
    const settings=inspect(controls.child('Settings'))
    settings().tool('组件设置').onClick()
    settings().element('button',b=>b.children.includes('显示全部资料')).onClick()
    reviseLayout(project,arrange(project,writes[0].layout,{}),'显示全部资料','user',1)
    const [next]=project.layout.widgets,visible=widgetRecords(next,records)
    assert.equal(visible.length,3)
    if(entry.type==='path'&&!entry.path){
      assert.deepEqual(projectPath(next,visible).nodes.map(n=>n.recordIds[0]),['b','a','c'])
    }else{
      assert.equal(next.recordIds,undefined)
      if(entry.path)assert.deepEqual(next.path,graph)
    }
    restoreLayout(project)
    assert.deepEqual(project.layout.widgets,[widget])
  }
})

test('组件设置和资料更多操作使用独立浮层，显式关闭后焦点回到原按钮', context => {
  const {entries,actions,inspect,writes} = setup(context,'cards')
  const controls = inspect(entries.child('Controls'))()
  const settings = inspect(controls.child('Settings'))
  for (const [view,label] of [[settings,'组件设置'],[actions,'更多操作']]) {
    const trigger = view().tool(label)
    assert.equal(trigger['aria-haspopup'],'dialog')
    let restored = false
    trigger.buttonRef.current = {focus(){restored=true}}
    trigger.onClick()
    const panel = inspect(view().child('ToolPanel'))()
    assert.equal(panel.element('div').popover,'manual')
    assert.match(panel.element('div').className,/ow-inspector/)
    assert.equal(panel.element('div').role,'dialog')
    assert.equal(panel.element('div').id,view().tool(label)['aria-controls'])
    panel.tool('关闭').onClick()
    assert.ok(restored)
    assert.equal(view().child('ToolPanel'),undefined)
  }
  settings().tool('组件设置').onClick()
  settings().element('input').onChange()
  assert.equal(writes[0].layout.widgets[0].showRead,false)
})

test('框选保留可见文字、用法和 Esc，支持单击、Shift 拖选、缩放命中与取消', context => {
  let allowed = false
  const {entries,render,selections} = setup(context,'cards',{mayLeaveField:()=>allowed,refs:[excerpt]})
  let focused = false, captured = null
  const activate = () => render().tool('框选').onClick({currentTarget:{focus(){focused=true}}})
  const items = () => render().element('div',p=>p.className==='ow-items')
  const root = {
    offsetWidth:100,clientWidth:100,clientHeight:100,scrollLeft:3,scrollTop:7,
    getBoundingClientRect:()=>({left:10,top:50,width:200}),
    setPointerCapture:id=>{ captured=id }, hasPointerCapture:id=>captured===id, releasePointerCapture:()=>{ captured=null },
    querySelectorAll:()=>['a','b'].map((materialId,i)=>({dataset:{materialId},
      getBoundingClientRect:()=>({left:10,right:210,top:50+100*i,bottom:150+100*i})})),
  }
  const event = {isPrimary:true,button:0,pointerId:1,clientX:40,clientY:75,shiftKey:false,metaKey:false,ctrlKey:false,currentTarget:root,
    target:{closest:query=>query==='[data-material-id]'?{dataset:{materialId:'a'}}:null},preventDefault(){}}
  assert.equal(entries.tool('框选').children[0].props.children[0],'框选')
  activate()
  assert.equal(items().onPointerDown,undefined)
  allowed = true
  activate()
  assert.ok(focused)
  assert.equal(render().tool('退出框选')['aria-pressed'],true)
  assert.equal(render().tool('退出框选').children[0].props.children[0],'退出框选')
  assert.match(render().element('div',p=>p.role==='status').children[0],/单击.*拖动.*Shift.*Esc/)
  items().onPointerDown({...event,target:{closest:query=>query.includes('button')?{}:null}})
  assert.equal(captured,null,'普通按钮仍然可以操作')
  items().onPointerDown(event)
  items().onPointerUp({...event,clientX:41})
  assert.deepEqual(selections,[[[excerpt],false]])
  assert.equal(items().onPointerDown,undefined)
  activate()
  items().onPointerDown({...event,shiftKey:true})
  items().onPointerMove({...event,clientX:80,clientY:140})
  assert.deepEqual(render().element('div',p=>p.className==='om-marquee').style,{left:18,top:19.5,width:20,height:32.5})
  items().onPointerUp({...event,clientX:80,clientY:175})
  assert.deepEqual(selections.at(-1),[[excerpt,other],true],'以松开时的位置为准')
  activate()
  items().onPointerDown(event)
  items().onLostPointerCapture({pointerId:2})
  const up = items().onPointerUp
  const escape = {key:'Escape',nativeEvent:{},preventDefault(){},stopPropagation(){}}
  render().element('div').onKeyDown({...escape,nativeEvent:{isComposing:true}})
  assert.equal(render().tool('退出框选')['aria-pressed'],true)
  render().element('div').onKeyDown(escape)
  assert.equal(captured,null)
  assert.equal(items().onPointerDown,undefined)
  up(event)
  assert.equal(selections.length,2,'按 Esc 后松开不覆盖当前选区')
})

for (const component of [undefined,{kind:'cards',fields:['title','url'],limit:2},{kind:'table',design:{nodes:[]},limit:1}]) {
  const variant=!component?'内置资料卡':component.design?'个人设计卡':'个人字段卡'
  test(`${variant}在普通和阅读模式连续显示筛选结果，保留排序、跨行选择和原绑定`,context=>{
    const rows=Array.from({length:15},(_,i)=>({id:`r${i}`,title:`标题${String(i).padStart(2,'0')}`,created:i,unread:true}))
    const widget={id:'w',type:component?'custom':'cards',recordIds:rows.slice(1).map(r=>r.id),excluded:['r2'],component}
    const original=structuredClone(widget)
    const {body,entries,render,inspect,selections,writes}=setup(context,widget.type,{widget,rows})
    assert.equal(entries.count('RecordRow'),13)
    assert.equal(entries.child('RecordRow').props.record.id,'r14')
    assert.equal(entries.element('div',p=>p.className.includes('ow-pages')),undefined)
    const controls=inspect(entries.child('Controls'))()
    assert.doesNotMatch(controls.element('button').title,/其他页/)
    entries.element('select').onChange({target:{value:'title'}})
    const ordered=render()
    assert.equal(ordered.child('RecordRow').props.record.id,'r1')
    inspect(ordered.child('RecordRow'))().tool('选中').onClick({})
    const last=inspect(ordered.child('RecordRow',p=>p.record.id==='r14'))
    last().tool('选中').onClick({shiftKey:true})
    assert.deepEqual(selections[1][0].map(r=>r.recordId),widget.recordIds.filter(id=>id!=='r2'))
    if(component?.design) assert.equal(last().child('DesignedCard').props.record.id,'r14')
    else {
      inspect(last().child('Value',p=>p.field==='title'))().element('div').onDoubleClick({target:{closest:()=>false},stopPropagation(){}})
      assert.equal(last().child('EditValue').props.record.id,'r14')
    }
    body.child('Entries').props.reading=true
    assert.equal(render().count('RecordRow'),13)
    assert.equal(render().child('Controls'),undefined)
    body.child('Entries').props.reading=false
    assert.equal(render().element('select').value,'title')
    assert.deepEqual(writes,[])
    assert.deepEqual(widget,original)
  })
}

for (const limit of [8,2]) test(`表格每页 ${limit} 条，阅读展开全部，退出后保留页码与跨页说明列`,context=>{
  const rows=Array.from({length:limit+1},(_,i)=>({id:`r${i}`,title:`资料${i}`,created:i}))
  rows[0].explanation='在最后一页'
  const widget=limit===8?{id:'w',type:'table'}:{id:'w',type:'custom',component:{kind:'table',limit,fields:['title','explanation','url']}}
  const {body,entries,render,inspect}=setup(context,widget.type,{rows,widget})
  assert.equal(entries.count('RecordRow'),limit)
  assert.ok(entries.element('th',p=>p.children[0]==='资料说明'))
  assert.match(inspect(entries.child('Controls'))().element('button').title,/包括其他页/)
  entries.element('button',p=>p.children[0]==='下一页').onClick()
  assert.equal(render().count('RecordRow'),1)
  const last=inspect(render().child('RecordRow'))()
  const cell=inspect(last.child('Explanation'))()
  assert.equal(cell.element('span',p=>p.className==='ow-value').children[0],rows[0].explanation)
  body.child('Entries').props.reading=true
  assert.equal(render().count('RecordRow'),rows.length)
  assert.equal(render().element('button'),undefined)
  body.child('Entries').props.reading=false
  assert.equal(render().child('RecordRow').props.record.id,'r0')
  rows[0].explanation='  '
  assert.equal(render().element('th',p=>p.children[0]==='资料说明'),undefined)
})

for (const type of ['cards','table']) test(`阅读中的 ${type} 展示所有正文与原件网址，隐藏操作、页码、选区和远程图片加载按钮`,context=>{
  const rows = Array.from({length:11},(_,i)=>({id:i?`r${i}`:'a',title:'甲',unread:true,created:11-i,text:'全文'.repeat(1000),image:'https://example.org/a.jpg',url:'https://example.org/article'}))
  const {entries,inspect,row} = setup(context,type,{rows,reading:true,refs:[ref,excerpt]})
  assert.equal(entries.count('RecordRow'),11)
  assert.equal(entries.child('Controls'),undefined)
  assert.equal(entries.element('button'),undefined)
  assert.equal(entries.tool('框选'),undefined)
  assert.equal(entries.element('div').onKeyDown,undefined)
  assert.equal(row().child('RecordActions'),undefined)
  assert.equal(row().element(type==='cards'?'article':'tr')['data-picked'],false)
  const text = inspect(row().child('Value',p=>p.field==='text'))()
  assert.equal(text.element('span').children[0],rows[0].text)
  assert.equal(text.element('span').onMouseUp,undefined)
  assert.equal(text.element('div').onDoubleClick,undefined)
  const url = inspect(row().child('Value',p=>p.field==='url'))()
  assert.equal(url.element('a').children[0],rows[0].url)
  assert.equal(url.element('a').href,rows[0].url)
  assert.equal(url.element('a').target,'_blank')
  assert.equal(url.element('a').rel,'noopener noreferrer')
  if(type==='table') {
    assert.equal(entries.count('th'),7)
    assert.equal(row().count('td'),7)
  } else {
    const picture = inspect(row().child('Value',p=>p.field==='image'))()
    assert.equal(picture.element('button'),undefined)
    assert.equal(picture.element('img'),undefined)
    assert.equal(picture.element('a'),undefined)
    assert.equal(picture.element('span').children[0],rows[0].image)
  }
})

for(const type of ['cards','table']) test(`阅读中的 ${type} 仅为有效的链接字段生成链接，保留长网址且不触发资料操作`,context=>{
  const url='https://example.org/'+'x'.repeat(5000)+'?a=1&b=2#end'
  const rows=[{id:'r',title:'标题',url:'javascript:alert(1)',text:url,values:{link:url,same:url,invalid:'https://user@example.org/'}}]
  const project={records:rows,fields:['link','same','invalid'].map(id=>({id,name:id,type:id==='same'?'text':'url'}))}
  const {row,inspect,writes,selections}=setup(context,type,{reading:true,rows,project})
  const read=field=>inspect(row().child('Value',p=>p.field===field))()
  const link=read('values.link').element('a')
  assert.deepEqual([link.href,link.children[0],link.target,link.rel],[url,url,'_blank','noopener noreferrer'])
  assert.equal(link.onClick,undefined)
  for(const field of ['url','text','values.same','values.invalid']) {
    const view=read(field)
    assert.equal(view.element('a'),undefined)
    assert.equal(view.element('span',p=>p.className==='ow-value').children[0],field.startsWith('values.')?rows[0].values[field.slice(7)]:rows[0][field])
  }
  assert.deepEqual([writes,selections],[[],[]])
})

test('资料说明在标题下方标记来源与待更新，保留原摘录，不允许双击、菜单编辑或引用说明',context=>{
  const record={id:'r',title:'题名',text:'原始摘录',explanation:'独立说明',explanationStale:true}
  const {row,entries,actions,inspect,writes,selections}=setup(context,'cards',{rows:[record]})
  const fields=entries.child('RecordRow').props.columns.map(c=>c.field)
  assert.deepEqual(fields.slice(1,4),['title','explanation','text'])
  const view=inspect(row().child('Explanation'))
  assert.equal(view().element('details'),undefined)
  assert.equal(view().element('span',p=>p.className==='ow-value').children[0],record.explanation)
  assert.match(view().element('span',p=>p.className==='ow-explanation-label').children.join(''),/资料说明 · Agent 整理/)
  assert.ok(view().element('strong').children.includes('待更新'))
  assert.equal(view().element('div').onDoubleClick,undefined)
  assert.equal(view().element('span',p=>p.className==='ow-value').onMouseUp,undefined)
  const original=row().child('Value',p=>p.field==='text')
  assert.equal(inspect(original)().element('span').children[0],record.text)
  original.props.begin('explanation')
  assert.equal(row().child('EditValue'),undefined)
  actions().tool('更多操作').onClick()
  const options=inspect(actions().child('FieldActions'))()
  assert.ok(options.element('option',p=>p.value==='text'))
  assert.equal(options.element('option',p=>p.value==='explanation'),undefined)
  record.explanationStale=false
  assert.equal(view().element('strong'),undefined)
  assert.deepEqual([writes,selections],[[],[]])
})

for(const kind of ['cards','table']) test(`个人 ${kind} 按字段顺序展示说明，未选择该字段时可以在原处展开`,context=>{
  const record={id:'r',title:'题名',text:'原摘录',explanation:'展开可见',explanationStale:true}
  const component={kind,fields:['text','title','url']}
  const widget={id:'w',type:'personal',component,x:20,y:90,width:320,height:410}
  const original=structuredClone(widget)
  const {render,inspect,body,writes}=setup(context,widget.type,{rows:[record],widget})
  const first=()=>inspect(render().child('RecordRow'))()
  for(const reading of [false,true]) {
    body.child('Entries').props.reading=reading
    const row=first()
    const detail=inspect(row.child('Explanation'))()
    assert.equal(detail.element('details').open,undefined)
    assert.ok(detail.element('summary'))
    assert.ok(detail.element('strong').children.includes('待更新'))
    assert.equal(detail.element('span',p=>p.className==='ow-value').children[0],record.explanation)
    assert.equal(row.element('td',p=>p['data-field']==='explanation'),undefined)
  }
  assert.deepEqual(widget,original)
  component.fields=['text','explanation','title','url']
  assert.deepEqual(render().child('RecordRow').props.columns.map(c=>c.field),component.fields)
  assert.equal(first().count('Explanation'),1)
  assert.equal(inspect(first().child('Explanation'))().element('details'),undefined)
  delete record.explanation
  assert.equal(first().child('Explanation'),undefined)
  assert.deepEqual(writes,[])
})

function openDesigner(context,component) {
  const inspect=renderer(context), writes=[]
  const studio=inspect({component:Studio,props:{library:{components:[component],templates:[]},t:key=>key,save:item=>writes.push(item)}})
  const summary=studio().element('div',p=>p.className==='os-hint'&&p.children.includes('个字段')).children.join('')
  studio().element('button',p=>p['aria-label']===`编辑组件 ${component.title}`).onClick()
  const render=inspect(studio().child('Designer'))
  const number=()=>render().element('input',p=>p.type==='number')
  const save=()=>render().element('form').onSubmit({preventDefault(){}})
  return {summary,render,inspect,number,save,writes}
}

const legacy={id:'mine',title:'旧组件',version:2,kind:'cards',fields:['title','url'],limit:3,density:'compact',accent:true}

test('从内置资料卡新建个人组件会预选说明，保存时仍符合旧快照的页数范围',context=>{
  const inspect=renderer(context), writes=[]
  const studio=inspect({component:Studio,props:{library:{components:[],templates:[]},t:key=>key,save:item=>writes.push(item)}})
  studio().element('button',p=>p['aria-label']==='自定义字段 资料卡 · 复制为新组件').onClick()
  const designer=inspect(studio().child('Designer'))()
  assert.equal(designer.element('input',p=>p.type==='number'),undefined)
  designer.element('form').onSubmit({preventDefault(){}})
  const {fields,limit}=writes[0].component
  assert.deepEqual(fields.slice(1,4),['title','explanation','text'])
  assert.ok(Number.isInteger(limit)&&limit>=1&&limit<=50)
})

test('旧卡片默认保持原字段和隐藏的每页值，勾选说明后能预览、重排和保存',context=>{
  const {summary,render,inspect,number,save,writes}=openDesigner(context,legacy)
  assert.doesNotMatch(summary,/每页条数/)
  assert.equal(number(),undefined)
  assert.equal(render().element('form')['data-modified'],false)
  const order=()=>inspect(render().child('FieldOrder'))()
  const checkbox=order().element('label',p=>p.children.includes('资料说明')).children[0].props
  assert.equal(checkbox.checked,false)
  assert.equal(checkbox.disabled,false)
  checkbox.onChange()
  order().child('IconAction',p=>p.target==='资料说明'&&p.name==='up').props.onClick()
  const sample=render().child('Sample')
  assert.deepEqual(sample.props.draft.fields,['title','explanation','url'])
  const english={...studioEnglish,...materialsEnglish,...designEnglish}
  const t=key=>english[key]||key
  assert.deepEqual(['资料说明','Agent 整理','待更新'].map(t),['Record explanation','Prepared by Agent','Needs update'])
  sample.props.t=t
  const preview=inspect(sample)()
  assert.ok(preview.element('span',p=>p.className==='os-value os-v-explanation'))
  assert.ok(preview.element('span',p=>p.children.includes('Prepared by Agent')))
  assert.match(sampleExplanation(t),/triangles/i)
  save()
  assert.equal(writes[0].component.limit,3)
  assert.deepEqual(writes[0].component.fields,['title','explanation','url'])
  assert.deepEqual(legacy.fields,['title','url'])
})

test('表格保留每页校验，切换到卡片或可视化设计后隐藏无效输入且能保存',context=>{
  const {summary,render,number,save,writes}=openDesigner(context,{...legacy,kind:'table'})
  assert.match(summary,/每页条数 3/)
  assert.equal(number().value,3)
  number().onChange({target:{value:'0'}})
  assert.ok(number()['aria-invalid'])
  save()
  assert.deepEqual(writes,[])
  const choose=kind=>render().child('Choices',p=>p.label==='显示方式').props.change(kind)
  for(const kind of ['cards','timeline']) {
    choose(kind)
    assert.equal(number(),undefined)
    assert.equal(render().element('span',p=>p.role==='alert'),undefined)
  }
  choose('table')
  render().child('ComponentDesigner').props.onChange({nodes:[]})
  assert.equal(number(),undefined)
  save()
  assert.equal(writes[0].component.limit,3)
  assert.deepEqual(writes[0].component.design,{nodes:[]})
})

test('带有旧表格类型的可视化卡片在个人库和设置均隐藏每页选项',context=>{
  const {summary,number,save,writes}=openDesigner(context,{...legacy,kind:'table',design:{nodes:[]}})
  assert.doesNotMatch(summary,/每页条数/)
  assert.equal(number(),undefined)
  save()
  assert.equal(writes[0].component.limit,legacy.limit)
})

test('阅读空状态不提供跳转或更改筛选的按钮', context=>{
  const {entries} = setup(context,'cards',{rows:[],filter:'不可见',reading:true})
  assert.equal(entries.element('span').children[0],'没有匹配的资料')
  assert.equal(entries.element('button'),undefined)
})

test('空工程的首张资料卡可直接添加或打开搜集菜单，操作本身不提交任务，预览和阅读无入口', context=>{
  const opened=[], args={rows:[],project:{records:[]},open:(...args)=>opened.push(args)}
  const {entries,inspect,writes}=setup(context,'cards',args)
  const empty=inspect(entries.child('FirstRecord'))()
  for (const label of ['添加资料','打开搜集菜单']) empty.element('button',p=>p.children.includes(label)).onClick()
  assert.deepEqual(opened,[['record'],['menu',{task:'search'}]])
  assert.deepEqual(writes,[])
  for(const extra of [{readOnly:true},{reading:true},{widget:{id:'w',type:'cards',recordIds:[]}}]){
    assert.equal(setup(context,'cards',{...args,...extra}).entries.child('FirstRecord'),undefined)
  }
})

test('概览只受组件范围限制，不受当前搜索与画板筛选影响，转发自治操作', context=>{
  const setFilter=()=>{}, setFacet=()=>{}, open=()=>{}
  const {body} = setup(context,'overview',{rows:[],facet:'unread',filter:'qq',setFilter,setFacet,open,
    widget:{id:'w',type:'overview',recordIds:['a','b'],excluded:['b']}})
  assert.equal(body.child('Controls'),undefined)
  const {props} = body.child('Overview')
  assert.deepEqual(props.records,[props.project.records[0]])
  assert.equal(props.facet,'unread')
  assert.equal(props.setFacet,setFacet)
  assert.equal(props.setFilter,setFilter)
  assert.equal(props.open,open)
  assert.equal(typeof props.patch,'function')
  assert.equal(typeof props.mayLeaveField,'function')
})

for(const [type,component] of [['timeline','PathDiagram'],['notes','StickyNote'],['overview','Overview'],['custom','DesignedCard']]) {
  test(`组件 ${component} 显式收到 reading 及 readOnly`,context=>{
    const opened=[]
    const overrides={reading:true,open:(...args)=>opened.push(args)}
    if(type==='custom')overrides.widget={id:'w',type,component:{kind:'cards',design:{}}}
    const {body,row}=setup(context,type,overrides)
    const {props}=(row?row():body).child(component)
    assert.equal(props.reading,true)
    assert.equal(props.readOnly,true)
    assert.equal(body.child('Controls'),undefined)
    if(type==='timeline'){
      props.open('record')
      assert.deepEqual(opened,[['record',undefined,undefined]])
    }
  })
}

test('正文截断和窄卡缩略图只作用于编辑画板，窄卡不隐藏框选文字',async()=>{
  const css = await readFile(src('entries.css'),'utf8')
  const limits = css.split('\n').filter(line => line.includes('line-clamp:'))
  assert.ok(limits.some(line=>line.includes('line-clamp:5')))
  assert.ok(limits.some(line=>line.includes('line-clamp:3')))
  assert.ok(limits.every(line=>line.startsWith('.obv .fb-content .ow-entries:not([data-reading=true])')))
  assert.match(css,/\.fb-content .*:not\(\[data-reading=true\]\) \.ow-fields\[data-builtin=true\]>:is\(\.ow-title,\.ow-explanation\)\s*\{ order:-1/)
  assert.match(css,/\.fb-content .*:not\(\[data-reading=true\]\) \.ow-fields>\.ow-image img\s*\{ max-height:72px/)
  assert.match(css,/\[data-reading=true\] \.ow-cell a\s*\{[^}]*overflow-wrap:anywhere[^}]*text-decoration:underline/)
  assert.doesNotMatch(css,/\.om-box[^{}\n]*span[^{}\n]*\{[^}]*display:\s*none/)
})

test('只读展示保留选中和详情，字段不再依赖悬浮图层，样式限定在主题容器内', async context => {
  const {row,actions} = setup(context,'table',{readOnly:true})
  assert.ok(row().tool('选中')); assert.ok(row().tool('资料详情'))
  assert.equal(actions().tool('更多操作'),undefined)
  for (const key of ['更多','详情','字段操作']) assert.ok(materialsEnglish[key])
  const css = await readFile(src('entries.css'),'utf8')
  const result = await transform(css,{loader:'css',target:'es2022'})
  assert.deepEqual(result.warnings,[])
  assert.doesNotMatch(css,/ow-value-actions|#[\da-f]{3,8}\b|\b(?:rgba?|hsla?)\(|:root\b/i)
  for (const rule of result.code.matchAll(/^([^@{}\s].*?)\s*\{/gm)) assert.match(rule[1],/^\.obv\b/)
  assert.match(css,/@container ow-widget \(max-width:/)
})
