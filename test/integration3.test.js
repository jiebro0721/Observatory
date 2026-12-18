import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Workbench } from '../server/workbench.js'
import { consumeCitations } from '../server/citations.js'
import { selectReferences, recordIds, widgetRecords, referenceProblem } from '../ui/references.js'
import { applyRecords } from '../server/records.js'
import { rememberBoard, recallBoard, draftKey, taskTarget, taskAccess } from '../ui/view-state.js'
import { projectFrames, patchFrames } from '../ui/board-math.js'
import { beginPreset,updatePreset } from '../ui/preset-model.js'

function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'ob-board-'))
  let now=1800000000000
  const desk=new Workbench(root,()=>now)
  t.after(()=>{desk.close();rmSync(root,{recursive:true,force:true})})
  const p=desk.create({title:'甲'})
  desk.bind('a',p.id);desk.bind('b',p.id)
  const edit=(action,opts={})=>desk.action({action,project:p.id,revision:desk.get(p.id).revision,...opts})
  const quote=refs=>edit('citations',{sessionId:'a',refs})
  const consume=(quotes,sid='a',kind='user')=>consumeCitations(desk,sid,{role:'user',source:{kind},content:[{type:'text',text:quotes.map(q=>'> '+q.text).join('\n')}]})
  return {desk,p,edit,quote,consume,expire:()=>now+=3600001}
}

test('三个位置引用两条原件，定向读出本次发送的部分，不能重放或跨会话使用',t=>{
  const {edit,quote,consume}=fixture(t)
  edit('materials.save',{item:{title:'A',text:'开头片段结尾',author:'不在本次引用内'}})
  const p=edit('materials.save',{item:{title:'B',text:'B 正文'}})
  const [a,b]=p.records,[cards,path]=p.layout.widgets
  const refs=selectReferences(p,[],[
    {widgetId:cards.id,recordId:a.id,field:'text',start:2,end:4},
    {widgetId:path.id,recordId:a.id,nodeId:`tl-${a.id}`,field:'title'},
    {widgetId:cards.id,recordId:b.id}, {widgetId:cards.id,recordId:b.id}
  ])
  assert.equal(refs.length,3)
  assert.deepEqual(recordIds(refs),[a.id,b.id])
  const quotes=quote(refs)
  assert.equal(quotes.length,3)
  for(const q of quotes)assert.match(q.text,/^\[ob-ref:[a-f0-9]{64}\]$/)
  assert.deepEqual(consume(quotes,'a','schedule'),[])
  assert.ok(consume(quotes,'b')[0].error)
  const result=consume(quotes)
  assert.equal(result[0].value,'片段')
  assert.equal(result[1].value,'A')
  assert.equal(result[2].value.text,'B 正文')
  assert.doesNotMatch(JSON.stringify(result),/不在本次引用内|history|runId/)
  assert.ok(consume(quotes)[0].error)
  assert.throws(()=>quote([{...refs[0],field:'history'}]))
  assert.throws(()=>quote([{...refs[1],nodeId:'unknown'}]))
  assert.throws(()=>quote([{...refs[1],widgetId:cards.id}]))
  assert.throws(()=>quote([{...refs[0],end:9}]))
  assert.throws(()=>quote([{...refs[0],version:500}]))
})

test('引用预检不创建令牌，版本变化后不能静默替换，显式取消后可重选',t=>{
  const {desk,edit}=fixture(t)
  const p=edit('materials.save',{item:{title:'A',text:'一二三四'}})
  const recordId=p.records[0].id,widgetId=p.layout.widgets[0].id
  const input={widgetId,recordId,field:'text',start:0,end:2}
  const refs=selectReferences(p,[],[input,{...input,start:1},{recordId},{recordId,widgetId}])
  assert.equal(refs.length,4)
  assert.equal(referenceProblem(p,refs),'')
  assert.equal(edit('citations.check',{refs}),true)
  assert.equal(desk.get(p.id).revision,p.revision)
  assert.match(referenceProblem(p,Array(101).fill(refs[0])),/100/)
  const updated=edit('materials.save',{item:{id:recordId,text:'甲乙丙丁'}})
  assert.throws(()=>edit('citations.check',{refs}),/过期/)
  const old=selectReferences(updated,refs,[input],{append:true})
  assert.deepEqual(old,refs)
  assert.match(referenceProblem(updated,old),/版本/)
  const rest=selectReferences(updated,old,[input],{append:true,toggle:true})
  assert.deepEqual(rest,refs.slice(1))
  const refreshed=selectReferences(updated,[],[input])
  assert.equal(refreshed[0].version,2)
  assert.equal(edit('citations.check',{refs:refreshed}),true)
})

test('两端共享组件、节点和已读状态，旧侧栏位置不能误指向当前同名节点',t=>{
  const {edit,desk}=fixture(t)
  edit('materials.save',{item:{title:'A',date:'2025-02-01'}})
  const p=edit('materials.save',{item:{title:'B',date:'2025-01-01'}})
  const [cards,w,overview]=p.layout.widgets,recordId=p.records[0].id
  const layout=patchFrames(p.layout,[{id:cards.id,x:125,y:820},{id:w.id,y:115}])
  const saved=edit('layout',{layout})
  assert.deepEqual(projectFrames(saved.layout).map(f=>f.id),[cards.id,w.id,overview.id])
  assert.deepEqual(projectFrames(desk.current('b').layout).map(f=>[f.id,f.y]),[[cards.id,820],[w.id,115],[overview.id,0]])
  const ref={recordId,widgetId:w.id,nodeId:`tl-${recordId}`}
  const refs=selectReferences(saved,[],[ref,ref])
  assert.equal(refs.length,1)
  assert.equal(referenceProblem(saved,refs),'')
  assert.equal(edit('citations.check',{refs}),true)
  const stale=[{...refs[0],side:true}]
  assert.match(referenceProblem(saved,stale),/引用已过期/)
  assert.throws(()=>edit('citations.check',{refs:stale}),/过期/)
  const shared=edit('materials.batch',{operation:'unread',ids:[recordId]})
  assert.ok(shared.records.find(r=>r.id===recordId).unread)
  const read=edit('materials.batch',{operation:'read',ids:recordIds(refs)})
  for(const view of [read,desk.current('b')])for(const f of projectFrames(view.layout))
    assert.equal(widgetRecords(f.widget,view.records).find(r=>r.id===recordId).unread,false)
  const moved=structuredClone(read)
  moved.layout.widgets[1].path={nodes:[],edges:[]}
  assert.match(referenceProblem(moved,refs),/过期/)
})

test('原位画板保留组件顺序、层级、显隐及锁定，不改写共享布局',()=>{
  const layout={columns:2,widgets:[
    {id:'x',x:6,y:2,z:2},{id:'y',x:6,y:2,z:1},{id:'z',x:2,y:2,z:9},
    {id:'b1',y:80},{id:'b2',y:79,hidden:true},
    {id:'fixed',locked:true,y:20},
  ]}
  const before=structuredClone(layout)
  const frames=projectFrames(layout).filter(f=>!f.hidden)
  assert.deepEqual(frames.map(f=>f.id),['x','y','z','b1','fixed'])
  assert.deepEqual(frames.slice(0,3).map(f=>[f.x,f.y,f.z]),[[6,2,2],[6,2,1],[2,2,9]])
  assert.equal(frames.at(-1).locked,true)
  assert.deepEqual(layout,before)
})

test('主区和侧栏先后修改路径的节点、连线与尺寸，两端可共同撤销重做',t=>{
  const {p,edit,desk}=fixture(t)
  const extra={type:'path',x:10,y:85,width:620,height:390}
  const added=edit('layout',{layout:{...p.layout,widgets:[...p.layout.widgets,extra]}})
  const w=added.layout.widgets.at(-1),path={nodes:[{id:'n',x:32,y:17},{id:'m',x:91,y:72}],
    edges:[{id:'edge',from:'n',to:'m',type:'curve',points:[{x:60,y:10},{x:85,y:47}]}]}
  const change=(project,patch)=>edit('layout',{revision:project.revision,
    layout:{...project.layout,widgets:project.layout.widgets.map(it=>it.id===w.id?{...it,...patch}:it)}})
  const moved=change(added,{x:321,y:147,width:380,height:270,contentScale:1.6,path})
  const side=desk.current('b'), pane=projectFrames(side.layout).find(item=>item.id===w.id)
  assert.deepEqual([pane.x,pane.y,pane.width,pane.height,pane.contentScale,pane.widget.path],[321,147,380,270,1.6,path])
  const graph=structuredClone(path)
  graph.nodes[0].label='侧栏修改'
  graph.edges[0].points[1].x=-56
  const latest=change(side,{y:20,contentScale:1.1,path:graph})
  assert.deepEqual(desk.details(p.id).project.layout,latest.layout)
  assert.deepEqual(latest.layout.widgets.at(-1),{...moved.layout.widgets.at(-1),y:20,contentScale:1.1,path:graph})
  assert.throws(()=>change(moved,{y:0}),/已更新/)
  assert.deepEqual(edit('undo').layout,moved.layout)
  assert.deepEqual(edit('redo').layout,latest.layout)
})

test('时间线只用主画板数据，未手动编辑时不物化节点或新建存档',t=>{
  const {edit,desk}=fixture(t)
  edit('materials.save',{item:{title:'旧记录',date:'2024-05-01'}})
  const p=edit('materials.save',{item:{title:'新记录',date:'2025-04-01'}})
  const layout={...p.layout,sideIndependent:true,widgets:p.layout.widgets.map(w=>({...w,side:{x:33}}))}
  const old=desk.catalog.save({...p,layout},p.revision)
  const view=desk.get(p.id),timeline=view.layout.widgets.find(w=>w.type==='timeline')
  assert.equal(timeline.path,undefined)
  assert.equal(timeline.side,undefined)
  assert.deepEqual(desk.catalog.get(p.id),old)
  const next=edit('layout',{layout:{...view.layout,columns:1,widgets:view.layout.widgets.map(w=>w.id===timeline.id?{...w,y:56,path:{nodes:[],edges:[]}}:w)}})
  const saved=next.layout.widgets.find(w=>w.id===timeline.id)
  assert.deepEqual([saved.side,saved.y,saved.path.nodes.length],[undefined,56,0])
  assert.equal(next.legacyLayout,undefined)
  assert.deepEqual(edit('undo').layout,p.layout)
  assert.deepEqual(edit('redo').layout,next.layout)
})

test('预设里新增组件的共享位置、缩放和路径可一次撤销',()=>{
  const base=beginPreset(),lib={components:[]}
  const update=(p,layout)=>updatePreset(p,{action:'layout',layout},lib)
  const first=update(base,{...base.layout,widgets:[{type:'path',x:25,y:16,contentScale:1.25}]})
  const next=update(first,{...first.layout,widgets:[{...first.layout.widgets[0],x:410,contentScale:.75,path:{nodes:[{id:'a',x:0,y:0}],edges:[]}}]})
  const [w]=next.layout.widgets
  assert.deepEqual([w.x,w.contentScale,w.side,w.path.nodes.length],[410,.75,undefined,1])
  assert.deepEqual(updatePreset(next,{action:'undo'},lib).layout,first.layout)
})

test('任务菜单返回时保留明确的新建选择，忽略上个会话的访问状态',()=>{
  const sessions=['old','other']
  assert.equal(taskTarget(null,null,sessions),'old')
  assert.equal(taskTarget(null,{sid:''},sessions),'')
  assert.equal(taskTarget(null,{sid:'other'},sessions),'other')
  assert.equal(taskTarget('side',{sid:'other'},sessions),'side')
  assert.equal(taskAccess('other',{sid:'old',mode:'on'}).ready,false)
  for(const mode of ['failed','unbound','loading','unknown'])assert.equal(taskAccess('old',{sid:'old',mode}).ready,false)
  assert.deepEqual(taskAccess('',{sid:'old',mode:'on'}),{mode:'off',enabled:false,ready:true})
  assert.deepEqual(taskAccess('old',{sid:'old',mode:'off'}),{mode:'off',enabled:false,ready:true})
  assert.equal(taskAccess('other',{sid:'other',mode:'on'}).enabled,true)
})

test('切换工程再返回、资料修订、超时、伪造及移出组件均使引用失效',t=>{
  const {desk,edit,quote,consume,expire}=fixture(t)
  const p=edit('materials.save',{item:{title:'A'}})
  const ref={widgetId:p.layout.widgets[0].id,recordId:p.records[0].id,version:1}
  const original=quote([ref])
  desk.bind('a',null);desk.bind('a',p.id)
  assert.ok(consume(original)[0].error)
  const stale=quote([ref]);expire()
  assert.ok(consume(stale)[0].error)
  const removed=quote([ref])
  for(const operation of ['delete','restore'])edit('materials.batch',{ids:[ref.recordId],operation})
  assert.ok(consume(removed)[0].error)
  assert.ok(consume([{text:'[ob-ref:fake]'}])[0].error)
  const prior=quote([ref])
  const latest=edit('materials.save',{item:{id:ref.recordId,title:'B'}})
  assert.ok(consume(prior)[0].error)
  const valid=quote([{...ref,version:2}])
  const layout=latest.layout
  layout.widgets[0].excluded=[ref.recordId]
  edit('layout',{layout})
  assert.ok(consume(valid)[0].error)
})

test('组件跨页标记 40 条，其他组件同步，从组件移除保留资料',t=>{
  const {desk,p,edit}=fixture(t)
  const run=desk.start(p.id,'a','验证分页'),state=desk.get(p.id)
  applyRecords(state,{items:Array.from({length:41},(_,i)=>({url:`https://example.org/${i}`,title:`材料 ${i}`})),runId:run.id})
  desk.save(state)
  const [cards,path]=state.layout.widgets
  cards.excluded=[state.records[0].id]
  const matches=widgetRecords(cards,state.records)
  assert.equal(matches.length,40);assert.equal(matches.slice(0,8).length,8)
  const next=edit('materials.batch',{operation:'read',ids:matches.map(r=>r.id)})
  assert.equal(widgetRecords(path,next.records).filter(x=>x.unread).length,1)
  assert.equal(edit('layout',{layout:{columns:1,widgets:[{id:path.id}]}}).records.length,41)
})

test('Agent 新建需工程显式允许，个人库和工程一起落盘，单个实例可停用和回退',t=>{
  const {desk,p,edit}=fixture(t)
  const proposal={title:'待阅读',design:{nodes:[{id:'mark',type:'button',text:'读完',interaction:{then:['read']}}]}}
  assert.throws(()=>desk.design(p.id,p.revision,proposal),/未允许/)
  const enabled=edit('settings',{allowAgentComponents:true})
  assert.throws(()=>desk.design(p.id,enabled.revision,{...proposal,design:{nodes:[{type:'script'}]}}))
  assert.equal(desk.overview().library.components.length,0)
  const first=desk.design(p.id,enabled.revision,proposal)
  assert.ok(first.y>=420 && first.z>1)
  assert.deepEqual(desk.get(p.id).layout.widgets.slice(0,-1),enabled.layout.widgets)
  const lib=desk.overview().library
  assert.deepEqual(lib.components[0],first.component)
  assert.throws(()=>desk.design(p.id,enabled.revision,proposal))
  const sibling=desk.create({title:'乙',template:'blank'})
  assert.equal(sibling.allowAgentComponents,false)
  assert.deepEqual(sibling.layout.widgets,[])
  desk.action({action:'component.save',libraryRevision:lib.revision,component:{...first.component,title:'第二版'}})
  assert.equal(desk.get(p.id).layout.widgets.at(-1).component.version,1)
  const second=edit('instance.version',{version:2,widget:first.id})
  assert.equal(second.layout.widgets.at(-1).component.title,'第二版')
  const layout=second.layout;layout.widgets.at(-1).disabled=true
  edit('layout',{layout})
  const restored=edit('instance.version',{version:1,widget:first.id})
  assert.deepEqual(restored.layout.widgets.at(-1).component,first.component)
  assert.equal(restored.layout.widgets.at(-1).disabled,true)
  assert.equal(desk.overview().library.components[0].version,2)
  assert.equal(edit('undo').layout.widgets.at(-1).component.version,2)
  assert.equal(edit('redo').layout.widgets.at(-1).component.version,1)
})

test('并发更改个人库会阻止组合保存，不留下半个新组件',t=>{
  const {desk,edit}=fixture(t),p=edit('settings',{allowAgentComponents:true})
  const lib=desk.overview().library
  desk.action({action:'preferences',view:'list',libraryRevision:lib.revision})
  assert.throws(()=>desk.catalog.saveDesign({...p,title:'不应写入'},lib),/版本冲突/)
  assert.deepEqual(desk.get(p.id),p)
})

test('按工程和会话恢复画板视口与引用位置，忽略正文、任务和授权信息',()=>{
  const store=new Map(),storage={setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)}
  const key=draftKey('left','P'),camera={x:53,y:-234,zoom:0.7,selected:['widget-1'],minimap:true}
  const ref={widgetId:'widget-1',project:'P',recordId:'r',field:'title',version:3}
  rememberBoard(storage,key,{sideLayout:true,canvas:camera,task:'private',access:true},[{...ref,body:'private',token:'private'}])
  assert.doesNotMatch([...store.values()].join(''),/private|access/)
  assert.deepEqual(recallBoard(storage,key,'P'),{tab:'board',canvas:camera,refs:[ref]})
  const sideCanvas={...camera,x:0,zoom:1.3,selected:['w2']}
  const main=draftKey(null,'P')
  rememberBoard(storage,main,{canvas:sideCanvas,sideCanvas:{body:'private'}},[ref])
  assert.deepEqual(recallBoard(storage,main,'P').canvas,sideCanvas)
  assert.equal(recallBoard(storage,main,'P').sideCanvas,undefined)
  assert.deepEqual(recallBoard(storage,key,'P').canvas,camera)
  assert.doesNotMatch([...store.values()].join(''),/private/)
  assert.deepEqual(recallBoard(storage,key,'Q').refs,[])
  assert.equal(recallBoard(storage,draftKey('right','P'),'P').canvas,undefined)
})

test('单独设计预设，复制和撤销不会创建工程，保存去掉占位资料和私有内容',t=>{
  const {desk}=fixture(t), {library,projects}=desk.overview()
  const base=beginPreset(),add=updatePreset(base,{action:'layout',layout:{columns:2,widgets:[{type:'notes',x:25,content:'私密'}, {type:'cards',recordIds:['私密']}] }},library)
  const copy=updatePreset(add,{action:'layout',layout:{...add.layout,widgets:[...add.layout.widgets,{type:'notes',copyOf:add.layout.widgets[0].id,x:91}]}},library)
  assert.notEqual(copy.layout.widgets[0].id,copy.layout.widgets[2].id)
  const undo=updatePreset(copy,{action:'undo'},library),redo=updatePreset(undo,{action:'redo'},library)
  assert.deepEqual(undo.layout,add.layout);assert.deepEqual(redo.layout,copy.layout)
  const saved=desk.action({action:'template.design',libraryRevision:library.revision,layout:redo.layout,title:'我的预设'})
  assert.doesNotMatch(JSON.stringify(saved.templates),/私密/)
  assert.equal(desk.overview().projects.length,projects.length)
  const created=desk.create({title:'套用',template:saved.templates[0].id})
  assert.deepEqual(created.layout.widgets.map(w=>[w.x,w.side]),[[25,undefined],[undefined,undefined],[91,undefined]])
  assert.deepEqual(created.records,[])
})
