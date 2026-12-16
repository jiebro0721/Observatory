import assert from 'node:assert/strict'
import test from 'node:test'
import { boardsOf, projectedPosition } from '../server/board-layout.js'
import { arrange, definition, restoreLayout, reviseLayout, widget } from '../server/layout.js'

const boards=[{id:'main',title:'画板 1'},{id:'b2',title:'阅读'}]
const project=(widgets=[])=>({layout:{columns:2,widgets},history:[],allowed:['cards','notes','path'],
  records:[{id:'r1'},{id:'r2'}],trash:[{id:'r3'}]})
const empty={components:[],templates:[]}
const position={x:81.25,y:-92,width:287.5,height:409,z:0.5}
const graph={nodes:[{id:'r1',x:24,y:0,recordIds:['r1']}],edges:[]}

test('旧布局按原列数投影，插入或删除前面的组件后保留锁定坐标，禁止挪动或删除锁定项',()=>{
  const first=widget('cards'), lock={...widget('timeline'),locked:true}
  const p=project([first,lock]), before=structuredClone(p)
  assert.deepEqual(boardsOf(p.layout),[boards[0]])
  const location=projectedPosition(p.layout,lock,1)
  assert.deepEqual(location,{x:504,y:0,width:480,height:420,z:1})
  const next=arrange(p,{columns:2,widgets:[lock]},empty)
  assert.deepEqual(projectedPosition(next,next.widgets[0],0),location)
  const echo=arrange(p,{columns:2,widgets:[{id:first.id},{id:lock.id,...location,board:'main',hidden:false}]},empty,true)
  assert.deepEqual(echo,p.layout)
  assert.deepEqual(p,before)
  assert.throws(()=>arrange(p,{columns:2,widgets:[lock,first]},empty),/位置/)
  assert.throws(()=>arrange(p,{columns:2,widgets:[first]},empty),/位置/)
  const fixed={...lock,...position,group:'g',side:{x:24,y:190}}
  p.layout.widgets=[first,fixed]
  assert.deepEqual(arrange(p,{columns:1,widgets:[fixed]},empty).widgets,[fixed])
  for (const patch of [{x:10,locked:false},{height:10},{z:1},{group:''},{side:{x:1}},{hidden:true}]) {
    assert.throws(()=>arrange(p,{columns:2,widgets:[first,{...fixed,...patch}]},empty),/位置/)
  }
  assert.equal(arrange(p,{columns:2,widgets:[first,{...fixed,locked:false}]},empty).widgets[1].locked,false)
})

test('主画板和侧栏独立编辑，区分所有资料、空列表和排除项，保留回收站关联',()=>{
  const p=project()
  const input={type:'path',...position,board:'b2',group:'g',path:graph,hidden:true,recordIds:['r1','r3'],
    excluded:['r2'],showRead:false,side:{x:140,y:-4,board:'main',group:'',path:graph,recordIds:['r2'],content:'侧栏'}}
  const layout=arrange(p,{columns:2,boards,sideIndependent:true,widgets:[input,{type:'timeline',recordIds:[]}]},empty)
  const [path,timeline]=layout.widgets
  assert.deepEqual(layout.boards,boards)
  assert.equal(layout.sideIndependent,true)
  assert.deepEqual(path.recordIds,['r1','r3'])
  assert.deepEqual(timeline.recordIds,[])
  assert.deepEqual(path.side,{x:140,y:-4,board:'main',group:'',path:graph})
  assert.deepEqual(path.path,graph)
  assert.notEqual(path.path,path.side.path)
  assert.notEqual(path.path,graph)
  assert.equal(path.hidden,true)
  p.layout=layout
  const changed=arrange(p,{columns:2,widgets:[{id:path.id,recordIds:null,group:'',side:{y:0}},timeline]},empty)
  const [w]=changed.widgets
  assert.equal(Object.hasOwn(w,'recordIds'),false)
  assert.equal(Object.hasOwn(w,'group'),false)
  assert.deepEqual(w.excluded,['r2'])
  assert.equal(w.showRead,false)
  assert.deepEqual(w.side,{...path.side,y:0})
  assert.equal(w.y,position.y)
  assert.deepEqual(changed.boards,boards)
  assert.throws(()=>arrange(p,{...layout,boards:[boards[0]]},empty),/已有画板/)
})

test('拒绝无效坐标、画板、枚举、越界引用和重复绑定',()=>{
  const p=project()
  for (const patch of [{schemaVersion:2},{boards:[]},{boards:[boards[1]]},{boards:[boards[0],boards[0]]},
    {boards:[boards[0],{id:'__proto__',title:'组'}]},{sideIndependent:1}]) {
    assert.throws(()=>arrange(p,{...p.layout,...patch},empty))
  }
  for (const patch of [{x:'0'},{width:0},{height:100001},{z:Infinity},{group:{}},{hidden:0},{board:'b2'},
    {side:{width:NaN}},{side:[]},{showRead:'yes'},{disabled:'no'},{recordIds:['r2','r2']},{excluded:['other']},
    {path:{nodes:[{id:'n',x:1,y:1,recordIds:['other']}],edges:[]}},{side:{path:{nodes:1}}},
    {type:'notes',noteStyle:{references:[{recordId:'other',widgetId:'library'}]}}]) {
    assert.throws(()=>arrange(p,{columns:2,widgets:[{type:'path',...patch}]},empty))
  }
})

test('复制使用本工程里的安装快照，个人库移除和客户端伪造的版本都不影响副本',()=>{
  const c=definition({kind:'cards',title:'卡片',limit:8,fields:['title','url'],density:'compact',accent:false,
    design:{nodes:[{id:'field',type:'field'}]}},null,1)
  const old={...widget(c.id,{components:[c]}),...position,disabled:true,recordIds:['r1']}
  const p=project([old]), copy={type:old.type,copyOf:old.id,x:0,title:'副本',component:{...c,version:999}}
  const result=arrange(p,{columns:2,widgets:[old,copy]},empty).widgets[1]
  assert.notEqual(result.id,old.id)
  assert.deepEqual(result.component,c)
  assert.notEqual(result.component.design,old.component.design)
  assert.deepEqual(result.recordIds,['r1'])
  assert.equal(result.disabled,true)
  assert.equal(result.x,0)
  assert.equal(result.title,'副本')
  for (const patch of [{id:old.id},{copyOf:'other'},{type:'cards'}]) {
    assert.throws(()=>arrange(p,{columns:2,widgets:[{...copy,...patch}]},empty))
  }
  assert.throws(()=>definition({...c,design:{nodes:[],records:['私有']}},c,2))
  assert.throws(()=>definition(c,{...c,version:Number.MAX_SAFE_INTEGER},2),/版本/)
})

test('Agent 仅能改动有授权且未锁定组件的展示，不能扩展授权、伪造副本或改写便签',()=>{
  const fixed={...widget('cards'),locked:true,...position}
  const denied={...widget('timeline'),...position}, hand={...widget('notes'),content:'我的手记'}
  const cards=widget('cards'), p=project([fixed,denied,hand,cards])
  const submit=(widgets,options)=>arrange(p,{columns:2,widgets,...options},empty,true)
  const changed=submit([{id:fixed.id,locked:false},{id:denied.id,disabled:true},
    {id:hand.id,content:'覆盖',noteStyle:{color:'mint'}},{id:cards.id,...position,recordIds:['r1'],locked:true}])
  assert.deepEqual(changed.widgets.slice(0,3),[fixed,denied,hand])
  assert.deepEqual(changed.widgets[3],{...cards,...position,recordIds:['r1']})
  assert.throws(()=>submit([fixed,{...denied,x:1},hand,cards]),/位置/)
  assert.throws(()=>submit([{...fixed,side:{y:0}},denied,hand,cards]),/位置/)
  assert.throws(()=>submit([fixed,denied,cards]),/手写/)
  assert.throws(()=>submit([fixed,denied,hand,{type:'notes',copyOf:hand.id}]))
  assert.throws(()=>submit(p.layout.widgets,{boards}),/画板/)
  assert.throws(()=>submit(p.layout.widgets,{sideIndependent:true}),/侧栏/)
})

test('撤销重做保留最新便签和引用、涉及的画板及资料，真实新编辑清空重做，旧工程无需 redo 栈',()=>{
  const p=project(), hand={...widget('notes'),board:'b2',content:'第一版',x:10}
  reviseLayout(p,{columns:2,boards,widgets:[hand]},'放置便签','user',1)
  const style={color:'mint',references:[{widgetId:'library',recordId:'r1'}]}
  const latest={...hand,x:100,content:'最新版本\n',noteStyle:style}
  reviseLayout(p,{...p.layout,widgets:[latest]},'移位','user',2)
  p.records.push({id:'added'})
  p.drafts={current:'本地草稿'}
  delete p.redo
  restoreLayout(p,false,true,3)
  assert.deepEqual(p.layout.widgets,[{...latest,x:10}])
  restoreLayout(p,false,true,4)
  assert.deepEqual(p.layout.boards,boards)
  assert.deepEqual(p.layout.widgets,[{...latest,x:10}])
  assert.equal(p.redo.length,2)
  assert.throws(()=>restoreLayout(p),/撤销/)
  restoreLayout(p,true,true,5)
  reviseLayout(p,structuredClone(p.layout),'未变化','user',6)
  assert.equal(p.redo.length,1)
  restoreLayout(p,true,true,7)
  assert.deepEqual(p.layout.widgets,[latest])
  assert.equal(p.records.at(-1).id,'added')
  assert.deepEqual(p.drafts,{current:'本地草稿'})
  restoreLayout(p)
  reviseLayout(p,{...p.layout,widgets:[...p.layout.widgets,widget('table')]},'新编辑','user',8)
  assert.throws(()=>restoreLayout(p,true),/重做/)
})

test('撤销超出组件上限时两个栈均保持原样，显式完整撤销和重做可以还原快照',()=>{
  const p=project(Array.from({length:32},()=>widget('cards')))
  reviseLayout(p,{columns:1,widgets:[{...widget('notes'),content:'新内容'}]},'替换','user',1)
  const before=structuredClone(p)
  assert.throws(()=>restoreLayout(p),/上限/)
  assert.deepEqual(p,before)
  restoreLayout(p,false,false)
  assert.equal(p.layout.widgets.length,32)
  restoreLayout(p,true,false)
  assert.deepEqual(p.layout,before.layout)
})
