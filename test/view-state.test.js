import assert from 'node:assert/strict'
import test from 'node:test'
import { briefStatus, canMerge, changesBetween, draftKey, loadDrafts, projectList, storeDrafts } from '../ui/view-state.js'
import { matchingRecords } from '../ui/record-view.js'

const project={id:'a',title:'月相记录',code:'B3CD23',group:'天文',goal:'每晚观察',latest:'第九晚',unread:7,pinned:true}
const archived={...project,id:'b',title:'旧工程',archived:true,group:'历史'}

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
  assert.equal(canMerge(base,next,edit),false)
  assert.equal(canMerge(base,next,{action:'widget.add'}),true)
  assert.equal(canMerge(base,{...next,layout:{widgets:[]}},{action:'layout'}),false)
  assert.equal(canMerge(base,next,{action:'undo'}),false)
  assert.equal(canMerge(base,next,{action:'template.apply'}),false)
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
