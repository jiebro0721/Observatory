import assert from 'node:assert/strict'
import test from 'node:test'
import { briefStatus, canMerge, changesBetween, draftKey, loadDrafts, projectList, recallBoard, rememberBoard, storeDrafts } from '../ui/view-state.js'
import { matchingRecords } from '../ui/record-view.js'
import { taskAttempt,taskSessions,taskSession,taskBlock,ordinarySession,organizeSelection } from '../ui/view-state.js'
import { referenceInfo,rowReferences,referenceProblem } from '../ui/references.js'

const project={id:'a',title:'月相记录',code:'B3CD23',group:'天文',goal:'每晚观察',latest:'第九晚',unread:7,pinned:true}
const archived={...project,id:'b',title:'旧工程',archived:true,group:'历史'}

test('按空格组合目标、编号、分组、最近资料，归档匹配单独提示',()=>{
  const all=[archived,project]
  assert.deepEqual(projectList(all,{query:' 每晚  b3cd 天文  第九'}).shown,[project])
  const none=projectList(all,{query:'旧工程 历史'})
  assert.equal(none.archiveMatches,1)
  assert.deepEqual(none.shown,[])
  assert.equal(briefStatus({status:'running',task:'organize'}),'任务进行中')
})

test('回执未明时原样重试复用请求，换任务、项目、会话、要求或明确拒绝后使用新请求',()=>{
  const attempts=new Map()
  const first=taskAttempt(attempts,'a','review','chat','一\r\n二',[],()=>1)
  assert.equal(first.retry,false)
  assert.equal(taskAttempt(attempts,'a','review','chat',' 一\n二 ').requestId,1)
  for(const args of [['b','review','chat','一\n二'],['a','organize','chat','一\n二'],['a','review','next','一\n二'],['a','review','chat','一二']]){
    const other=taskAttempt(attempts,...args,[],()=>2)
    assert.equal(other.requestId,2)
    other.clear()
  }
  for(const key of ['on','off','on'])assert.equal(taskAttempt(attempts,'a',key,'chat','').retry,false)
  assert.equal(attempts.size,1)
  assert.equal(taskAttempt(attempts,'a','review','chat','一\n二').requestId,1)
  first.clear()
  assert.equal(taskAttempt(attempts,'a','review','chat','一\n二',[],()=>3).requestId,3)
  assert.match(taskBlock('','',true),/先选择/)
  assert.match(taskBlock('component','说明',false),/工程设置/)
  assert.match(taskBlock('organize','  ',true),/填写/)
  assert.match(taskBlock('review','[ob-ref:1]',true),/引用/)
  assert.equal(taskBlock('review','一',true),'')
})

test('整理范围先核对每处引用，再按资料编号合并字段、片段、组件和节点，排除失效或跨工程引用',()=>{
  const p={id:'p',layout:{widgets:[{id:'w'},{id:'path',type:'path',path:{nodes:[{id:'n',recordIds:['a']}]}}]},
    records:[{id:'a',title:'标题',version:2},{id:'b'},{id:'c',title:'过期引用',version:3},{id:'removed',deletedAt:1},{id:'bad:id'}]}
  const base={project:'p',widgetId:'library',recordId:'a',version:2}
  const refs=[{...base,recordId:'b',version:1},...Array(105).fill({...base,widgetId:'w'}),
    {...base,field:'title',start:0,end:1},{...base,widgetId:'path',nodeId:'n'}]
  const other={...base,recordId:'c',version:3}
  const invalid=[{...base,version:1},{...other,side:true},{...other,project:'elsewhere'},{...other,widgetId:'missing'},
    {...other,widgetId:'path',nodeId:'n'},{...other,field:'author'},{...other,field:'title',start:0,end:100},
    {...base,recordId:'missing'},{...base,recordId:'removed',version:1},{...base,recordId:'bad:id',version:1},null]
  const items=[{id:'a',version:2},{id:'b',version:1}]
  assert.deepEqual(organizeSelection(p,[...invalid,...refs]),{items,skipped:invalid.length})
  assert.deepEqual(organizeSelection(p,refs.toReversed()),{items,skipped:0})
  assert.deepEqual(organizeSelection(p),{items:[],skipped:0})
  assert.equal(taskBlock('organize','  ',true,items),'')
  assert.match(taskBlock('organize','  ',true,[]),/填写/)
  assert.match(taskBlock('organize','[ob-ref:1]',true,items),/引用/)
  for(const command of ['layout','on','off','review'])assert.match(taskBlock(command,'要求',true,items),/范围/)
  const records=Array.from({length:101},(_,i)=>({id:`r_${i}`}))
  const big=organizeSelection({...p,records},records.map(({id})=>({...base,recordId:id,version:1})))
  assert.equal(big.items.length,101)
  assert.match(taskBlock('organize','要求',true,big.items),/范围/)
  assert.equal(taskBlock('organize','',true,big.items.slice(0,100)),'')
})

test('整理任务重试区分资料范围和版本，原样重试仍能拿回原请求',()=>{
  const attempts=new Map(),a={id:'a',version:1},b={id:'b',version:2}
  const request=items=>taskAttempt(attempts,'p','organize','sid','说明',items)
  const first=request([a,b])
  for(const scope of [undefined,[a],[b],[a,{...b,version:3}]])assert.notEqual(request(scope).requestId,first.requestId)
  assert.equal(request([{...a},{...b}]).requestId,first.requestId)
  first.clear()
  assert.equal(request([a,b]).retry,false)
  assert.equal(request([a]).retry,true)
})

test('对话按最近任务排序，进展只跳本轮关联，不误用另一个新建对话',()=>{
  const runs=['detached','b','c','b'].map(sessionId=>({sessionId}))
  const choices=taskSessions(['a','b','c'],runs,'new')
  assert.deepEqual(choices,['new','b','c','a'])
  assert.equal(taskSession(runs[0],choices,'new'),null)
  assert.equal(taskSession(runs[1],choices,'new'),'b')
  assert.equal(taskSession(null,choices,'new'),'new')
  assert.deepEqual(taskSessions(['a','b','c'],runs,'c'),['b','c','a'])
  assert.equal(ordinarySession({routine:{sessionId:'timed'}},'timed'),null)
  assert.equal(ordinarySession({routine:{sessionId:'timed'}},'chat'),'chat')
  assert.equal(ordinarySession(null,'chat'),'chat')
})

test('行内引用优先选中片段，不扩大为全文、跨组件或用新版文字冒充选中片段',()=>{
  const row={widgetId:'w',recordId:'r',version:2}
  const scope={...row,field:'title',start:1,end:3}
  const p={id:'p',layout:{widgets:[{id:'w',title:'卡片'}]},records:[{title:'示例内容',id:'r',version:2,values:{a:'1'}}],fields:[{id:'a',name:'难度'}]}
  assert.deepEqual(rowReferences([row,{...scope,widgetId:'other'},scope],row),[scope])
  assert.deepEqual(rowReferences([{...scope,recordId:'other'}],row),[row])
  const t=x=>x
  assert.equal(referenceInfo(p,scope,t).excerpt,'例内')
  assert.equal(referenceInfo(p,{...scope,version:1},t).excerpt,undefined)
  assert.match(referenceInfo(p,{...row,field:'values.a'},t).source,/卡片 · 难度/)
  for(const ref of [{...scope,end:8},{...scope,field:'image'},{...row,field:'values.missing'}])assert.match(referenceProblem(p,[ref]),/过期/)
})

test('首次、仅有归档、空归档和搜索无结果各自有明确入口',()=>{
  assert.equal(projectList([]).empty,'start')
  const view=projectList([archived])
  assert.equal(view.empty,'start')
  assert.equal(view.archiveCount,1)
  assert.deepEqual(view.groups,[])
  assert.equal(projectList([archived],{query:'旧工程'}).empty,'search')
  assert.equal(projectList([project],{filter:'archived'}).empty,'archive')
  assert.deepEqual(projectList([archived],{filter:'archived'}).shown,[archived])
  assert.equal(projectList([{...project,unread:0}],{filter:'unread'}).empty,'unread')
  assert.equal(projectList([{...project,pinned:false}],{filter:'pinned'}).empty,'pinned')
})

test('首页筛选按工程数计数，保留原排序，失效的分组不会隐藏所有工程',()=>{
  const other={...project,id:'c',group:'课堂',pinned:false,unread:0,code:'123456',latest:'演示'}
  const projects=[project,archived,other]
  for(const query of [' b3cd23 ','第九晚','天文']){
    const view=projectList(projects,{query,group:'历史'})
    assert.deepEqual(view.shown,[project]);assert.equal(view.activeCount,2)
    assert.equal(view.unreadCount,1);assert.equal(view.pinnedCount,1)
    assert.equal(view.selectedGroup,'')
  }
  assert.deepEqual(projectList(projects,{filter:'pinned',group:'课堂'}).shown,[])
  assert.deepEqual(projectList(projects).shown,[project,other])
  assert.equal(briefStatus({status:'running',scheduled:true}),'收集中')
  assert.equal(briefStatus({status:'failed',scheduled:true}),'未完成')
  assert.equal(briefStatus({origin:'home',count:0}),'待开始')
  assert.equal(briefStatus({scheduled:true,status:'completed'}),'自动跟进')
})

const item={id:'one',updated:12,title:'Sketch',text:'半月',unread:true,date:'2026-04-03',channel:'手记'}
const base={id:'p',title:'A',records:[item],layout:{widgets:[{id:'w',type:'notes',content:'手写'}]}}
test('同一批资料共同用于筛选和带入对话，关键词与未读或收藏取交集',()=>{
  const saved={id:'two',star:true,title:'上弦月',author:'阿月',url:'https://example.org/test'}
  const items=[item,saved]
  assert.equal(matchingRecords(items,' '),items)
  assert.deepEqual(matchingRecords(items,'  SKETCH ','unread'),[item])
  assert.deepEqual(matchingRecords(items,'2026-04','star'),[])
  assert.deepEqual(matchingRecords(items,'阿月','star'),[saved])
  assert.deepEqual(matchingRecords(items,'EXAMPLE.ORG'),[saved])
  assert.deepEqual(matchingRecords(items,'月'),items)
  assert.deepEqual(matchingRecords(items,'半月','star'),[])
  assert.deepEqual(matchingRecords(items,'月','channel:手记'),[item])
  assert.deepEqual(matchingRecords(items,'','channel:手'),[])
  assert.deepEqual(matchingRecords(items,'','channel:'),[saved])
})

test('资料编辑可合并已读或收藏变化，正文冲突、重复切换与跨工程提交会中止',()=>{
  const edit={action:'record',item:{id:item.id,text:'草稿'}}
  const marked={...base,records:[{...item,star:true,unread:false}]}
  assert.equal(canMerge(base,marked,edit),true)
  assert.equal(canMerge(base,marked,{action:'star',record:item.id}),false)
  assert.equal(canMerge(base,marked,{action:'read'}),false)
  const updated={...base,records:[{...item,updated:13,text:'新版',url:'https://example.org'}]}
  assert.deepEqual(changesBetween(base,updated,edit),['text','url'])
  assert.equal(canMerge(base,updated,edit),false)
  assert.equal(canMerge(base,updated,{action:'read',record:item.id}),false)
  assert.equal(canMerge(base,{...marked,archived:true},edit),false)
  assert.equal(canMerge(base,{...marked,id:'q'},edit),false)
  assert.equal(canMerge(base,{...marked,records:[]},edit),false)
  assert.equal(canMerge(base,updated,{action:'record',item:{text:'新摘录'}}),true)
})

test('设置冲突列出改变的字段，移动或者更改笔记后禁止重放旧排版',()=>{
  const edit={action:'settings'},next={...base,title:'B',allowed:['table'],limits:{B站:3}}
  assert.deepEqual(changesBetween(base,next,edit),['title','limits','allowed'])
  assert.deepEqual(changesBetween(base,{...base,budget:{limit:8}},edit),['budget'])
  assert.equal(canMerge(base,next,edit),false)
  assert.equal(canMerge(base,next,{action:'widget.add'}),true)
  assert.equal(canMerge(base,{...next,layout:{widgets:[]}},{action:'layout'}),false)
  assert.equal(canMerge(base,next,{action:'undo'}),false)
  assert.equal(canMerge(base,next,{action:'template.apply'}),false)
})

test('双端默认画板，分别记住本窗口相机，遗留子画板和侧栏布局不能覆盖共享画板',()=>{
  const data = new Map(), store = {getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)}
  const main=draftKey(null,'p'),side=draftKey('s/1','p')
  const camera={x:83,y:-12,zoom:1.75,selected:['a']},other={x:3,y:7,zoom:.4,selected:['b']}
  for(const key of [main,side])assert.deepEqual(recallBoard(store,key,'p'),{tab:'board',refs:[]})
  const oldRef={project:'p',widgetId:'a',nodeId:'n',recordId:'r',version:1,side:true}
  rememberBoard(store,main,{mode:'canvas',canvas:camera},[])
  const current={project:'p',widgetId:'a',nodeId:'n',recordId:'r',version:2}
  rememberBoard(store,side,{reading:true,canvas:other,sideLayout:true,sideCanvas:camera},[oldRef,current])
  assert.deepEqual(recallBoard(store,main,'p'),{tab:'board',canvas:camera,refs:[]})
  assert.deepEqual(recallBoard(store,side,'p'),{tab:'board',canvas:other,refs:[current]})
  assert.doesNotMatch([...data.values()].join(''),/reading|focus|mode/)
  data.set(`${side}.board`,JSON.stringify({mode:'read',focus:'a',canvas:{board:'retired',...other,sheets:[{board:'main',...camera}]},sideCanvas:other}))
  assert.deepEqual(recallBoard(store,side,'p'),{tab:'board',canvas:other,refs:[]})
  data.set(`${side}.board`,JSON.stringify({canvas:{sheets:[camera]},sideCanvas:other}))
  assert.deepEqual(recallBoard(store,side,'p'),{tab:'board',refs:[]})
})

test('草稿按会话和工程隔离，校验损坏值并容忍窗口存储不可用',()=>{
  const data=new Map()
  const store={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)}
  const key=draftKey('s/1','p'),id='a'.repeat(32),draft={base:'原文',value:'手写',revision:11}
  const invalid={...draft,value:'a'.repeat(20001)}
  assert.ok(storeDrafts(store,key,{[id]:draft,['b'.repeat(32)]:invalid,bad:draft,['c'.repeat(32)]:{...draft,revision:0}}))
  assert.deepEqual(loadDrafts(store,key),{[id]:draft})
  for(const other of [draftKey(null,'p'),draftKey('s/1','q'),draftKey('s/1'),draftKey('s/2','p')])assert.deepEqual(loadDrafts(store,other),{})
  assert.ok(storeDrafts(store,key,{}));assert.equal(data.size,0)
  data.set(key,'[{');assert.deepEqual(loadDrafts(store,key),{})
  assert.deepEqual(loadDrafts(null,key),{});assert.equal(storeDrafts(null,key,{[id]:draft}),false)
})
