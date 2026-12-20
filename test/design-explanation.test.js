import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { transform } from 'esbuild'
import { cleanDesign, designFields } from '../server/design.js'
import { asTemplate, definition, fields, widget } from '../server/layout.js'
import { exportLibrary, importLibrary } from '../server/library-transfer.js'
import { designEnglish } from '../ui/design-english.js'
import { sampleExplanation } from '../ui/design-model.js'
import { materialsEnglish } from '../ui/material-messages.js'

const design=cleanDesign({nodes:[{id:'info',type:'field',field:'explanation'}]})

test('个人组件可选资料说明，旧快照保留原字段次序，导入导出只携带字段名',()=>{
  const oldFields=['image','title','text','channel','author','date','url']
  const style={title:'卡片',kind:'cards',fields:oldFields,density:'comfortable',accent:false,limit:10}
  const old=definition(style)
  const all=[...oldFields,'explanation']
  assert.deepEqual(new Set(fields),new Set(all))
  assert.deepEqual(new Set(designFields),new Set(all))
  const current=definition({...style,fields:all,design},old)
  const widgets=[old,current].map(c=>widget(c.id,{components:[c]}))
  const layout=asTemplate({columns:1,widgets})
  const bundle=exportLibrary({components:[current],templates:[{id:'t',title:'模板',layout}]})
  const {library}=importLibrary({components:[],templates:[]},bundle)
  const [first,second]=library.templates[0].layout.widgets
  assert.deepEqual(first.component.fields,oldFields)
  assert.equal(first.component.design,undefined)
  assert.deepEqual(second.component.fields,all)
  assert.deepEqual(second.component.design,design)
  assert.deepEqual(second.component,library.components[0])
  for (const selected of [['title','url','explanationStale'],['title','url','explanation','explanation'],['title','explanation'],['explanation','url']]) {
    assert.throws(()=>definition({...style,fields:selected}))
  }
})

test('设计器区分同名自定义字段，说明预览有中英文示例且拒绝修改',async context=>{
  const uri=code=>`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
  const modules={'./icons.jsx':uri('export const Icon="i"'),
    './design-card.jsx':uri('export const DesignSurface="surface", DesignedCard="sample", Explanation="explanation"')}
  for (const file of ['design-inspector.jsx','design.jsx']) {
    const url=new URL(`../ui/${file}`,import.meta.url)
    const source=(await readFile(url,'utf8')).replace(/from '([^']+)'/g,(_,path)=>`from '${modules[path]??new URL(path,url).href}'`)
    modules[`./${file}`]=uri((await transform(source,{loader:'jsx',format:'esm'})).code)
  }
  const {ComponentDesigner}=await import(modules['./design.jsx'])
  const en={...materialsEnglish,...designEnglish}, t=key=>en[key]||key
  const previous=globalThis.React, hooks=new Map()
  let current, elements
  function draw(type,props){
    const parent=current
    if (!hooks.has(type)) hooks.set(type,[])
    current={state:hooks.get(type),cursor:0}
    const result=type(props)
    current=parent
    return result
  }
  context.after(()=>{if (previous) globalThis.React=previous; else delete globalThis.React})
  globalThis.React={
    useMemo:fn=>fn(),useRef:current=>({current}),
    useState(initial){
      const {state}=current, i=current.cursor++
      if (!(i in state)) state[i]=typeof initial==='function'?initial():initial
      return [state[i],next=>{state[i]=typeof next==='function'?next(state[i]):next}]
    },
    createElement(type,props,...children){
      if (typeof type==='function') return draw(type,{...props,children})
      const element={type,...props,children}
      elements.push(element)
      return element
    },
  }
  function render(){
    elements=[]
    draw(ComponentDesigner,{t,value:design,fields:[{id:'explanation',name:'Manual'}],onChange:assert.fail})
    return elements
  }
  const first=render()
  first.find(e=>e.type==='surface').edit.select('info')
  const selected=render()
  assert.ok(selected.some(e=>e.value==='explanation' && e.children.includes('Record explanation')))
  assert.ok(selected.some(e=>e.value==='values.explanation' && e.children.includes('Manual')))
  assert.ok(selected.some(e=>e.type==='p' && /read-only.*\/ob organize/.test(e.children[0])))
  selected.find(e=>e['aria-label']==='Test interactions').onClick()
  const preview=()=>render().find(e=>e.type==='sample')
  const sample=preview()
  assert.match(sampleExplanation(key=>key),/三角形/)
  assert.match(sample.record.explanation,/triangles/)
  assert.equal(sample.onEdit('explanation','替换'),false)
  sample.onEdit('values.explanation','手填')
  const next=preview().record
  assert.equal(next.explanation,sample.record.explanation)
  assert.equal(next.values.explanation,'手填')
  assert.equal(next.explanationStale,undefined)
  sample.onEdit('text','修改原文')
  assert.equal(sample.onEdit('explanationStale',false),false)
  assert.equal(preview().record.explanationStale,true)
  assert.equal(preview().record.explanation,next.explanation)
  assert.deepEqual(preview().design,design)
  sample.open()
  assert.equal(render().find(e=>e.type==='explanation').record,preview().record)
})
