import assert from 'node:assert/strict'
import test from 'node:test'
import { projectedPosition } from '../server/board-layout.js'
import { arrange, definition, firstLayout, restoreLayout, reviseLayout, widget } from '../server/layout.js'

const project=(widgets=[])=>({layout:{columns:2,widgets},history:[],allowed:['cards','notes','path'],
  records:[{id:'r1'},{id:'r2'}],trash:[{id:'r3'}]})
const empty={components:[],templates:[]}
const position={x:81.25,y:-92,width:287.5,height:409,z:0.5}
const graph={nodes:[{id:'r1',x:24,y:0,recordIds:['r1']}],edges:[]}

test('默认面板追加组件时避开已有区域和同批的指定落点，显式重叠则不自动挪动',()=>{
  const layout=firstLayout('default',empty), p=project(layout.widgets)
  const widgets=layout.widgets.map(({id})=>({id}))
  const append=(agent,...points)=>arrange(p,{columns:layout.columns,widgets:[...widgets,...points.map(point=>({type:'cards',...point}))]},empty,agent)
  for (const agent of [false,true]) {
    const next=append(agent,{})
    assert.deepEqual(next.widgets.slice(0,3),layout.widgets)
    const [a,b,c,d]=next.widgets.map((w,i)=>projectedPosition(next,w,i))
    assert.equal(d.x,b.x)
    assert.equal(d.y-Math.max(a.y+a.height,b.y+b.height,c.y+c.height),16)
    assert.partialDeepStrictEqual(append(agent,{x:0,y:0}).widgets.at(-1),{x:0,y:0})
    const batch=append(agent,{},{x:d.x,y:d.y},{},{x:d.x,y:9000})
    const frames=batch.widgets.map((w,i)=>projectedPosition(batch,w,i))
    assert.equal(frames[3].y,frames[4].y+frames[4].height+16)
    assert.equal(frames[5].y,frames[3].y+frames[3].height+16)
    assert.equal(frames[6].y,9000)
  }
})

test('资料概览是普通内置组件，支持工程资料绑定和排除，不开放个人设计类型',()=>{
  const p=project()
  const overview=widget('overview')
  assert.equal(overview.title,'资料概览')
  assert.equal(overview.component,undefined)
  const input={columns:2,widgets:[{type:'overview',recordIds:['r1','r2'],excluded:['r2']}]}
  assert.throws(()=>arrange(p,input,empty,true),/未获授权/)
  p.allowed.push('overview')
  const [added]=arrange(p,input,empty,true).widgets
  assert.partialDeepStrictEqual(added,input.widgets[0])
  assert.throws(()=>arrange(p,{columns:2,widgets:[{type:'overview',recordIds:['other']}]},empty),/绑定/)
  assert.throws(()=>definition({kind:'overview',title:'概览',fields:['title','url'],limit:8,density:'compact',accent:false}),/组件类型/)
})

test('网格按列数投影，插入或删除前面的组件后保留锁定坐标，禁止挪动或删除锁定项',()=>{
  const first=widget('cards'), lock={...widget('timeline'),locked:true}
  const p=project([first,lock]), before=structuredClone(p)
  const location=projectedPosition(p.layout,lock,1)
  assert.deepEqual(location,{x:504,y:0,width:480,height:420,z:1})
  const next=arrange(p,{columns:2,widgets:[lock]},empty)
  assert.deepEqual(projectedPosition(next,next.widgets[0],0),location)
  const echo=arrange(p,{columns:2,widgets:[{id:first.id},{id:lock.id,...location,hidden:false}]},empty,true)
  assert.deepEqual(echo,p.layout)
  assert.deepEqual(p,before)
  assert.throws(()=>arrange(p,{columns:2,widgets:[lock,first]},empty),/位置/)
  assert.throws(()=>arrange(p,{columns:2,widgets:[first]},empty),/位置/)
  const fixed={...lock,...position,group:'g'}
  p.layout.widgets=[first,fixed]
  assert.deepEqual(arrange(p,{columns:1,widgets:[fixed]},empty).widgets,[fixed])
  for (const patch of [{x:10,locked:false},{height:10},{z:1},{group:''},{hidden:true}]) {
    assert.throws(()=>arrange(p,{columns:2,widgets:[first,{...fixed,...patch}]},empty),/位置/)
  }
  assert.equal(arrange(p,{columns:2,widgets:[first,{...fixed,locked:false}]},empty).widgets[1].locked,false)
})

test('共享布局区分所有资料、空列表和排除项，保留回收站关联',()=>{
  const p=project()
  const input={type:'path',...position,group:'g',path:graph,hidden:true,recordIds:['r1','r3'],excluded:['r2'],showRead:false}
  const layout=arrange(p,{columns:2,widgets:[input,{type:'timeline',recordIds:[]}]},empty)
  const [path,timeline]=layout.widgets
  assert.deepEqual(Object.keys(layout),['columns','widgets'])
  assert.deepEqual(path.recordIds,['r1','r3'])
  assert.deepEqual(timeline.recordIds,[])
  assert.deepEqual(path.path,graph)
  assert.notEqual(path.path,graph)
  assert.equal(path.hidden,true)
  p.layout=layout
  const changed=arrange(p,{columns:2,widgets:[{id:path.id,recordIds:null,group:'',y:0},timeline]},empty)
  const [w]=changed.widgets
  assert.equal(Object.hasOwn(w,'recordIds'),false)
  assert.equal(Object.hasOwn(w,'group'),false)
  assert.deepEqual(w.excluded,['r2'])
  assert.equal(w.showRead,false)
  assert.equal(w.y,0)
  assert.deepEqual(w.path,graph)
  assert.equal(path.y,position.y)
})

test('用户和 Agent 均不能写入废弃的画板或侧栏字段',()=>{
  const p=project(), w={type:'cards'}
  for (const patch of [{boards:[{id:'main'}]},{sideIndependent:false},{widgets:[{...w,board:'main'}]},
    {widgets:[{...w,board:'other'}]},{widgets:[{...w,side:{x:12}}]}]) {
    for (const agent of [false,true]) assert.throws(()=>arrange(p,{...p.layout,...patch},empty,agent),/共享画板/)
  }
})

test('拒绝无效版本、坐标、分组、枚举、越界引用和重复绑定',()=>{
  const p=project()
  assert.throws(()=>arrange(p,{...p.layout,schemaVersion:2},empty),/版本/)
  for (const patch of [{x:'0'},{width:0},{height:100001},{z:Infinity},{group:{}},{group:'__proto__'},{hidden:0},
    {showRead:'yes'},{disabled:'no'},{recordIds:['r2','r2']},{excluded:['other']},
    {path:{nodes:[{id:'n',x:1,y:1,recordIds:['other']}],edges:[]}},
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
  const submit=widgets=>arrange(p,{columns:2,widgets},empty,true)
  const changed=submit([{id:fixed.id,locked:false},{id:denied.id,disabled:true},
    {id:hand.id,content:'覆盖',noteStyle:{color:'mint'}},{id:cards.id,...position,recordIds:['r1'],locked:true}])
  assert.deepEqual(changed.widgets.slice(0,3),[fixed,denied,hand])
  assert.deepEqual(changed.widgets[3],{...cards,...position,recordIds:['r1']})
  assert.throws(()=>submit([fixed,{...denied,x:1},hand,cards]),/位置/)
  assert.throws(()=>submit([{...fixed,y:0},denied,hand,cards]),/位置/)
  assert.throws(()=>submit([fixed,denied,cards]),/手写/)
  assert.throws(()=>submit([fixed,denied,hand,{type:'notes',copyOf:hand.id}]))
})

test('撤销重做保留最新便签和引用及资料，真实新编辑清空重做，无需预建 redo 栈',()=>{
  const p=project(), hand={...widget('notes'),content:'第一版',x:10}
  reviseLayout(p,{columns:2,widgets:[hand]},'放置便签','user',1)
  const style={color:'mint',references:[{widgetId:'library',recordId:'r1'}]}
  const latest={...hand,x:100,content:'最新版本\n',noteStyle:style}
  reviseLayout(p,{...p.layout,widgets:[latest]},'移位','user',2)
  p.records.push({id:'added'})
  p.drafts={current:'本地草稿'}
  delete p.redo
  restoreLayout(p,false,true,3)
  assert.deepEqual(p.layout.widgets,[{...latest,x:10}])
  restoreLayout(p,false,true,4)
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
