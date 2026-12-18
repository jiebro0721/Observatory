import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { transform } from 'esbuild'
import { materialsEnglish } from '../ui/material-messages.js'
import { recordMime } from '../ui/material-model.js'

const src = file => new URL(`../ui/${file}`, import.meta.url)
const uri = code => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
const unused = uri('export function PathDiagram(){} export function StickyNote(){} export function Overview(){} export const Icon=null')
const inspector = uri('export function useInspector(ref,shown,close,options){ref.inspector={shown,close,...options}}')
const modules = { './path.jsx':unused, './note.jsx':unused, './icons.jsx':unused, './overview.jsx':unused, './inspector.js':inspector }
for (const file of ['design-card.jsx','materials.jsx','widget.jsx']) {
  const code = (await readFile(src(file),'utf8')).replace(/from '([^']+)'/g, (_,path) => `from '${modules[path] ?? src(path).href}'`)
  const result = await transform(code,{ loader:'jsx', format:'esm', target:'es2022' })
  assert.deepEqual(result.warnings, [])
  modules[`./${file}`] = uri(result.code)
}
const { WidgetBody } = await import(modules['./widget.jsx'])

// Inspect handler arguments one component at a time. No DOM, project files or network.
function setup(context, type, overrides = {}) {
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
      return [current[i], value => { current[i] = value }]
    },
    useId:() => 'extra', useMemo:fn => fn(), useRef:initial => slots[cursor++] ??= {current:initial},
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
        tool:label => handlers.find(h => h.props.label === label && h.props.onClick)?.props,
        element:(tag,where = () => true) => handlers.findLast(h => h.component === tag && where(h.props))?.props,
        count:name => handlers.filter(h => (h.component?.name || h.component) === name).length,
      }
    }
  }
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

for (const type of ['cards','table']) test(`阅读中的 ${type} 展示所有正文，隐藏操作、页码、选区和远程图片加载按钮`,context=>{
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
  assert.equal(url.element('a'),undefined)
  assert.equal(url.element('span').children[0],rows[0].url)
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
  assert.match(css,/\.fb-content .*:not\(\[data-reading=true\]\) \.ow-fields>\.ow-title\s*\{ order:-1/)
  assert.match(css,/\.fb-content .*:not\(\[data-reading=true\]\) \.ow-fields>\.ow-image img\s*\{ max-height:72px/)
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
