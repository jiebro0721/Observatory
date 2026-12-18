import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { transform } from 'esbuild'
import { cleanDesign, nodeSizes } from '../server/design.js'
import { designEnglish } from '../ui/design-english.js'
import { componentChanged, designHistory, findNode, historyShortcut, parentOptions, placeNode, removeNode, reorder, sampleDesign, transformNode } from '../ui/design-model.js'

const read=name=>readFile(new URL(`../ui/${name}`,import.meta.url),'utf8')
const sample=sampleDesign(key=>designEnglish[key]||key)

// Render the live card, not the designer's private sample. The inspector mock
// exposes its dismissal policy without opening a browser or touching a project.
async function setupCard(context,extra={}) {
  const uri=code=>`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`
  const imports={'./inspector.js':uri('export function useInspector(ref,shown,close,options){ref.inspector={shown,close,...options}}')}
  for (const file of ['icons.jsx','design-card.jsx']) {
    const source=(await read(file)).replace(/from '([^']+)'/g,(_,path)=>`from '${imports[path]??new URL(`../ui/${path}`,import.meta.url).href}'`)
    imports[`./${file}`]=uri((await transform(source,{loader:'jsx',format:'esm',target:'es2022'})).code)
  }
  const {DesignedCard}=await import(imports['./design-card.jsx'])
  const hooks=[], calls=[], previous=globalThis.React
  let cursor, nodes
  context.after(()=>{if(previous)globalThis.React=previous;else delete globalThis.React})
  globalThis.React={
    Fragment:Symbol(), useMemo:fn=>fn(), useLayoutEffect:fn=>fn(),
    useRef:initial=>hooks[cursor++]??={current:initial},
    useState(initial){
      const i=cursor++
      if(!(i in hooks))hooks[i]=typeof initial==='function'?initial():initial
      return [hooks[i],value=>{hooks[i]=value}]
    },
    createElement(type,props,...children){
      if (typeof type==='function')return type({...props,children})
      const node={type,props:props??{},children}
      nodes.push(node)
      return node
    },
  }
  const act=(...args)=>{calls.push(args)}
  const args={t:key=>key,design:sample,record:{id:'r',title:'标题值',text:'一段正文',image:'https://example.org/a'},
    onEdit:act,quote:act,onAction:act,open:act,...extra}
  const render=()=>{cursor=0;nodes=[];DesignedCard(args);return nodes}
  const find=(type,label)=>render().find(n=>n.type===type&&(!label||n.props['aria-label']===label||n.children.includes(label)))?.props
  return {args,calls,render,find}
}

test('自定义卡片的阅读只保留设计内容和内嵌图片，不触发外链、引用、字段或条件动作',async context=>{
  const {args,calls,render,find}=await setupCard(context,{reading:true})
  const view=render()
  assert.ok(find('span','标题值')&&find('span','一段正文')&&find('span','example.org'))
  assert.ok(view.every(n=>!['button','input','textarea','select','img','a'].includes(n.type)&&!n.props.popover))
  assert.ok(view.every(n=>!Object.entries(n.props).some(([key,value])=>/^on[A-Z]/.test(key)&&value)))
  args.record.image='data:image/png;base64,AA=='
  assert.equal(find('img').src,args.record.image)
  args.reading=false
  assert.ok(find('button','编辑字段 · 标题')&&find('button','选中字段 · 标题'))
  assert.ok(render().some(n=>n.props.role==='switch'))
  assert.deepEqual(calls,[])
})

test('自定义卡片阅读态保留超过 4096 字的字段原文，普通预览仍限制长度',async context=>{
  const {args,find}=await setupCard(context,{reading:true})
  const text='甲'.repeat(4095)+'🌟末尾'
  args.record.text=text
  assert.ok(find('span',text))
  args.reading=false
  assert.equal(find('span',text),undefined)
  assert.ok(find('span','甲'.repeat(4095)))
})

test('自定义字段在浮层编辑，修改后不允许外部关闭，保存仍使用原字段和记录',async context=>{
  const {calls,render,find}=await setupCard(context)
  const button=find('button','编辑字段 · 标题')
  button.onClick({currentTarget:button,stopPropagation(){}})
  const dialog=find('div','编辑字段 · 标题')
  assert.equal(dialog.className,'ow-inspector')
  assert.equal(dialog.popover,'manual')
  assert.equal(dialog.ref.inspector.trigger.current,button)
  assert.equal(typeof dialog.ref.inspector.close,'function')
  find('input').onChange({target:{value:'新标题'}})
  assert.equal(find('div','编辑字段 · 标题').ref.inspector.close,null)
  const editor=render().find(n=>n.props.className==='od-value').props
  const node=editor.ref.current={}
  assert.equal(editor['data-modified'],true)
  editor.onKeyDown({key:'Escape',nativeEvent:{},stopPropagation(){}})
  assert.equal(find('input').value,'新标题')
  assert.deepEqual(calls,[])
  find('input').ref.current={reportValidity:()=>true,focus(){}}
  editor.onKeyDown({key:'Enter',target:find('button','取消'),nativeEvent:{},stopPropagation(){}})
  assert.deepEqual(calls,[])
  await find('button','保存').onClick()
  assert.deepEqual(calls,[['title','新标题',node]])
  assert.equal(find('div','编辑字段 · 标题'),undefined)
})

test('自定义卡片切换阅读时保留同一地址的主动图片授权，不加载更新后的地址',async context=>{
  const {args,find,render}=await setupCard(context)
  const open=render().find(n=>n.type==='button'&&n.props.title==='显示图片 · example.org').props
  open.onClick({stopPropagation(){}})
  assert.equal(find('img').src,args.record.image)
  args.reading=true
  args.readOnly=true
  assert.equal(find('img').src,args.record.image)
  args.record.image='https://example.org/another.jpg'
  assert.equal(find('img'),undefined)
  assert.equal(find('button'),undefined)
})

test('内置示例只含设计和字段名，所有元素都可插入并按容器尺寸约束',()=>{
  assert.deepEqual(cleanDesign(sample),sample)
  assert.doesNotMatch(JSON.stringify(sample),/数学手记|Pythagorean|林溪|2026-|https?:|data:image|recordId/)
  for (const key of Object.keys(nodeSizes)) {
    const d=placeNode(cleanDesign({width:120,height:80,padding:6,nodes:[]}),key,undefined,300,-30,'Label')
    assert.equal(d.nodes[0].type,key)
    assert.ok(d.nodes[0].x+d.nodes[0].w<=108)
    assert.ok(d.nodes[0].h<=68)
    assert.equal(d.nodes[0].y,0)
  }
  assert.equal(placeNode(sample,'constructor'),null)
  const after=placeNode(sample,'container')
  const next=placeNode(after,'text',after.nodes.at(-1).id,8,10,'Sample')
  assert.equal(next.nodes.at(-1).parent,after.nodes.at(-1).id)
  assert.equal(next.nodes.at(-1).text,'Sample')
  assert.equal(next.nodes.at(-1).x,8)
  assert.equal(sample.nodes.length,6)
})

test('拖动与八向缩放采用父容器坐标、网格和最小尺寸',()=>{
  const n={x:20,y:20,w:60,h:40}, p={w:160,h:120,padding:10}
  assert.deepEqual(transformNode(n,p,'',200,240),{...n,x:80,y:60})
  assert.deepEqual(transformNode(n,p,'',-60,-60),{...n,x:0,y:0})
  assert.deepEqual(transformNode(n,p,'',5,10,8),{...n,x:24,y:32})
  for (const edge of ['w','nw','n','ne','e','se','s','sw']) {
    const next=transformNode(n,p,edge,5,6)
    assert.deepEqual(next,{
      x:edge.includes('w')?25:20, y:edge.includes('n')?26:20,
      w:edge.includes('e')?65:edge.includes('w')?55:60,
      h:edge.includes('s')?46:edge.includes('n')?34:40,
    })
  }
  assert.deepEqual(transformNode(n,p,'nw',800,800),{x:78,y:58,w:2,h:2})
  assert.deepEqual(transformNode(n,p,'se',800,800),{...n,w:120,h:80})
})

test('嵌套容器只允许可用父层，重排仅影响兄弟层次，删除同步清理动作目标',()=>{
  const d=cleanDesign({nodes:[{id:'a',type:'container'},{id:'b',type:'container',parent:'a'},
    {id:'c',type:'container',parent:'b'},{id:'d',type:'container',parent:'c'},
    {id:'e',type:'field',parent:'d'}, {id:'z',type:'container'},
    {id:'t',type:'button',interaction:{then:['toggle:e','read','show:z'],else:['hide:c']}}]})
  assert.deepEqual(parentOptions(d,findNode(d,'a')),[])
  assert.deepEqual(parentOptions(d,findNode(d,'b')).map(n=>n.id),['a','z'])
  const reordered=reorder(d,findNode(d,'z'),-1)
  const top=design=>design.nodes.filter(n=>!n.parent).map(n=>n.id)
  assert.deepEqual(top(d),['a','z','t'])
  assert.deepEqual(top(reordered),['z','a','t'])
  const cleaned=removeNode(d,'b')
  assert.deepEqual(cleaned,cleanDesign(cleaned))
  assert.deepEqual(cleaned.nodes.map(n=>n.id),['a','z','t'])
  assert.deepEqual(cleaned.nodes.at(-1).interaction.then,['read','show:z'])
  assert.deepEqual(cleaned.nodes.at(-1).interaction.else,[])
  assert.equal(d.nodes.length,7)
})

test('组件的标准布局与可视化设计可双向撤销重做，完全撤销后不误报未保存',()=>{
  const plain={title:'组件',limit:10,design:undefined}
  const history=designHistory()
  assert.equal(history.undo(undefined),undefined)
  assert.equal(history.record(undefined,sample),true)
  assert.equal(history.undo(sample),null)
  assert.equal(componentChanged(plain,{...plain,limit:'10',design:null}),false)
  assert.equal(history.canUndo,false)
  assert.equal(history.canRedo,true)
  assert.equal(history.redo(null),sample)
  assert.equal(componentChanged(plain,{...plain,design:sample}),true)
  assert.equal(history.record(sample,undefined),true)
  assert.equal(history.undo(undefined),sample)
  assert.equal(history.redo(sample),null)
  assert.equal(history.undo(null),sample)
  assert.equal(history.record(sample,structuredClone(sample)),false)
  assert.equal(history.canRedo,true)
  assert.equal(history.record(sample,removeNode(sample,'photo')),true)
  assert.equal(history.canRedo,false)
  assert.equal(componentChanged({...plain,design:sample},{...plain,design:null}),true)
  assert.equal(componentChanged(plain,{...plain,title:'新标题'}),true)
})

test('设计器保留最近四十步，快捷键尊重输入法和文字编辑',()=>{
  const history=designHistory()
  for(let width=120;width<170;width++)history.record({width},{width:width+1})
  for(let width=170;width>130;width--)assert.deepEqual(history.undo({width}),{width:width-1})
  assert.equal(history.canUndo,false)
  assert.equal(history.canRedo,true)
  assert.equal(historyShortcut({key:'Z',ctrlKey:true}),'undo')
  assert.equal(historyShortcut({key:'z',metaKey:true,shiftKey:true}),'redo')
  assert.equal(historyShortcut({key:'y',ctrlKey:true}),'redo')
  for(const extra of [{ctrlKey:false},{altKey:true},{nativeEvent:{isComposing:true}},{target:{closest:()=>true}}])
    assert.equal(historyShortcut({key:'z',ctrlKey:true,...extra}),undefined)
})

test('设计器和卡片前端模块可转换，样式仅作用于工作台且使用主题变量',async()=>{
  for (const name of ['design','design-card','design-inspector','studio','preset-designer']) {
    const source=await read(`${name}.jsx`)
    const output=await transform(source,{loader:'jsx',target:'es2022'})
    assert.deepEqual(output.warnings,[])
    assert.doesNotMatch(source,/dangerouslySetInnerHTML|\.innerHTML\b|\beval\(|new Function\(|\bfetch\(/)
  }
  for (const name of ['design','studio']) {
    const css=await read(`${name}.css`)
    const output=await transform(css,{loader:'css',target:'es2022'})
    assert.deepEqual(output.warnings,[])
    assert.doesNotMatch(css,/#[\da-f]{3,8}\b|\b(?:rgba?|hsla?)\(|:root\b|\b(?:html|body)\s*\{/i)
    for (const rule of output.code.matchAll(/^([^@{}\s].*?)\s*\{/gm)) assert.match(rule[1],/^\.obv\b/)
    if(name==='studio')assert.doesNotMatch(css,/\.os-studio button:not\(\.ob-btn\)/)
  }
})
