import assert from 'node:assert/strict'
import test from 'node:test'
import { applyAgentLayout } from '../server/agent-layout.js'
import { definition, restoreLayout, widget } from '../server/layout.js'
import { widgetRecords } from '../server/projection.js'
import { permissions, restrictions } from '../server/tasks.js'

const personal=definition({title:'个人摘录',kind:'cards',fields:['title','url'],density:'compact',accent:false,limit:5})
const library={components:[personal]}
const cards={...widget('cards'),id:'c',recordIds:['a','b'],excluded:['b'],contentScale:1.25}
const line={...widget('timeline'),id:'t',excluded:['a']}
const note={...widget('notes'),id:'n',content:'我的笔记',noteStyle:{references:[{widgetId:'library',recordId:'b'}]}}
const graph={...widget('path'),id:'g',path:{nodes:[{id:'node',x:1,y:1,label:'手写',recordIds:['b']}],edges:[]}}
const fixed={...widget('table'),id:'f',group:'fixed',locked:true,recordIds:['a']}
const project=(widgets=[cards,line])=>({
  id:'project',revision:7,allowed:['cards','table','timeline','notes','path',personal.id],
  records:[{id:'a',title:'原题',text:'原文'},{id:'b',manual:true,text:'手工原文'}],trash:[{id:'deleted'}],
  layout:{columns:2,widgets:structuredClone(widgets)},history:[],redo:[{by:'user'}],
})
const ids=p=>p.layout.widgets.map(({id})=>({id}))
function submit(p,widgets,{task='layout',prompt='',...input}={}) {
  const scope=restrictions(task,prompt)
  const ticket={task,scope,actions:permissions(task,true,false,scope)}
  applyAgentLayout(p,{columns:2,revision:7,reason:'按主题重组',widgets,...input},library,ticket,42)
}
function denied(p,widgets,pattern,options) {
  const original=structuredClone(p)
  assert.throws(()=>submit(p,widgets,options),pattern)
  assert.deepEqual(p,original)
}

test('重组与新增展示仅改布局，显式绑定替换旧排除项，省略绑定完整保留，撤销能恢复',()=>{
  const p=project(),before=structuredClone(p),[c,t]=ids(p)
  const selected=['b','a']
  submit(p,[{...t,x:10},{...c,recordIds:selected},{type:personal.id,title:'摘录',recordIds:['a']}],
    {prompt:'不要新建个人组件，可以复用现成组件'})
  selected.pop()
  assert.deepEqual(p.layout.widgets[0],{...line,x:10})
  const [,changed,added]=p.layout.widgets
  const expected={...cards,recordIds:['b','a']}
  delete expected.excluded
  assert.deepEqual(changed,expected)
  assert.deepEqual(widgetRecords(changed,p.records).map(r=>r.id),['b','a'])
  assert.deepEqual(added.component,personal)
  assert.deepEqual(added.recordIds,['a'])
  assert.deepEqual(p.records,before.records)
  assert.deepEqual(p.trash,before.trash)
  assert.equal(p.revision,before.revision)
  assert.deepEqual(p.history,[{by:'agent',time:42,reason:'按主题重组',layout:before.layout}])
  assert.deepEqual(p.redo,[])
  restoreLayout(p)
  assert.deepEqual(p.layout,before.layout)
})

test('显式 null 恢复全部资料，未变的布局不写历史，空画板也能新增展示',()=>{
  const p=project(),before=structuredClone(p)
  submit(p,ids(p))
  assert.deepEqual(p,before)
  submit(p,ids(p).map(w=>({...w,recordIds:null})))
  for (const w of p.layout.widgets) {
    assert.ok(!Object.hasOwn(w,'recordIds') && !Object.hasOwn(w,'excluded'))
    assert.deepEqual(widgetRecords(w,p.records),p.records)
  }
  for (const initial of [[],[fixed]]) {
    const blank=project(initial)
    submit(blank,[...ids(blank),{type:'path',recordIds:['b']}])
    assert.deepEqual(blank.layout.widgets.slice(0,-1),initial)
    assert.deepEqual(blank.layout.widgets.at(-1).recordIds,['b'])
  }
})

test('不接受空集、回收站、外部、重复或无效编号，整批拒绝且不改资料和历史',()=>{
  const p=project(),[c,t]=ids(p)
  for (const recordIds of [[],['other'],['deleted'],['a','a'],['a',null],{},'a',Array(1)]) {
    denied(p,[{...c,recordIds},t],/有效资料/)
    denied(p,[{...c,recordIds:['b']},t,{type:'cards',recordIds}],/有效资料/)
  }
  for (const extra of [{excluded:null},{excluded:['a']},{locked:false},{path:null},{content:'替换'},{contentScale:1}]) {
    denied(p,[{...c,...extra},t],/位置和布局/)
  }
  denied(p,[c,t],/面板已更新/,{revision:6})
  denied(p,[{...c,recordIds:['a']},t],/必填/,{reason:' '})
  denied(p,[t],/保留所有已有组件/)
  denied(p,[t,t],/刷新/)
  denied(p,[c,t,{type:'overview'}],/未获授权/)
})

test('不得改动固定项和受保护分组，不可删除或隐藏手写内容，不改路径节点',()=>{
  const other={...widget('overview'),id:'o'}
  const p=project([fixed,other,note,graph,cards]),[f,o,n,g,c]=ids(p)
  for (const patch of [{x:20},{hidden:true},{group:'g'},{recordIds:['b']},{recordIds:null}]) {
    denied(p,[{...f,...patch},o,n,g,c],/锁定/)
    denied(p,[f,{...o,...patch},n,g,c],/未授权/)
  }
  denied(p,[o,f,n,g,c],/位置/)
  denied(p,[f,o,n,g,c],/列数/,{columns:1})
  denied(p,[f,o,n,g,{...c,group:'fixed'}],/分组/)
  denied(p,[f,o,n,g,c,{type:'table',group:'fixed'}],/分组/)
  denied(p,[f,o,g,c],/手写/)
  denied(p,[f,o,{...n,hidden:true},g,c],/手写/)
  denied(p,[f,o,n,{...g,hidden:true},c],/路径图/)
  for (const recordIds of [null,['a']]) {
    denied(p,[f,o,{...n,recordIds},g,c],/笔记/)
    denied(p,[f,o,n,{...g,recordIds},c],/节点/)
    denied(p,[f,o,n,g,c,{type:'notes',recordIds}],/笔记/)
  }
  submit(p,[f,o,{...n,x:120},{...g,width:500},{...c,recordIds:['b']}])
  assert.deepEqual(p.layout.widgets.slice(0,4),[fixed,other,{...note,x:120},{...graph,width:500}])
})

test('动态路径图可重选非空资料，禁止 null 清空路径或重绑手工编辑过的时间线',()=>{
  const path={...widget('path'),id:'path',recordIds:['a'],excluded:['b']}
  const timeline={...line,path:graph.path}
  const p=project([path,timeline]),[g,t]=ids(p)
  denied(p,[{...g,recordIds:null},t],/路径图/)
  denied(p,[g,t,{type:'path',recordIds:null}],/路径图/)
  denied(p,[g,{...t,recordIds:['b']}],/节点/)
  submit(p,[{...g,recordIds:['b']},t],{columns:1})
  assert.equal(p.layout.columns,1)
  assert.deepEqual(p.layout.widgets[0].recordIds,['b'])
  assert.ok(!Object.hasOwn(p.layout.widgets[0],'excluded'))
  assert.deepEqual(p.layout.widgets[1],timeline)
})

test('仅排版在启动、更新和排版均保留顺序、列数和绑定，允许调整外框、层级和分组',()=>{
  for (const task of ['new','update','layout']) {
    const p=project(),[c,t]=ids(p),options={task,prompt:'只调整现有组件'}
    for (const change of [{hidden:false},{title:'新标题'},{type:'cards'},{recordIds:['a']},{recordIds:null}]) {
      denied(p,[{...c,...change},t],/位置和布局/,options)
    }
    for (const widgets of [[t,c],[c],[c,t,{type:'table'}]]) denied(p,widgets,/不可增加或删除/,options)
    denied(p,[c,t],/列数/,{...options,columns:1})
    const frame={x:12,y:132,width:710,height:510,z:8,group:'new'}
    submit(p,[{...c,...frame},t],options)
    assert.deepEqual(p.layout,{columns:2,widgets:[{...cards,...frame},line]})
  }
})

test('明确要求原位重绑时仅可修改未锁定项的资料列表，固定项和原位置仍受保护',()=>{
  const p=project([cards,fixed]), [c,f]=ids(p),options={prompt:'保留手动位置，重新绑定资料'}
  denied(p,[{...c,x:100,recordIds:['b']},f],/手动位置/,options)
  denied(p,[c,{...f,recordIds:['b']}],/锁定/,options)
  denied(p,[f,c],/手动位置/,options)
  submit(p,[{...c,recordIds:['b']},f],options)
  assert.deepEqual(p.layout.widgets[0].recordIds,['b'])
  assert.deepEqual(p.layout.widgets[1],fixed)
})

test('要求保留手动位置时默认只在末尾追加，保留绑定时已有组件仅禁重绑，禁止改画板不写历史',()=>{
  const p=project(),[c,t]=ids(p),prompt='保留手动位置'
  for (const widgets of [[c],[t,c],[{...c,group:'x'},t],[c,{...t,recordIds:null}],[{type:'table'},c,t]]) {
    denied(p,widgets,/手动位置/,{prompt})
  }
  denied(p,[c,t],/手动位置/,{prompt,columns:1})
  for (const reason of ['不要动整个画板','不要新增组件，保留手动位置','只收集原件','只建空白工程']) {
    denied(p,[c,t],/未授权/,{task:'new',prompt:reason})
  }
  denied(p,[c,t],/未授权/,{task:'organize'})
  denied(p,[{...c,recordIds:null},t],/保留已有绑定/,{prompt:'不要改绑定'})
  submit(p,[c,t,{type:'table',recordIds:['a']}],{prompt})
  assert.deepEqual(p.layout.widgets.slice(0,2),[cards,line])
  submit(p,[{...c,x:100},...ids(p).slice(1),{type:'cards',recordIds:['b']}],{prompt:'不要改绑定'})
  assert.deepEqual(p.layout.widgets[0],{...cards,x:100})
})
