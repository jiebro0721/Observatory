import assert from 'node:assert/strict'
import test from 'node:test'
import { fixture, reminder } from './observatory-host.js'
import { readGuide, permissions } from '../server/tasks.js'

const selected=(project,records,request='menu')=>`organize --project ${project} --request ${request} --selection ${records.map(r=>`${r.id}:${r.version}`).join(',')}`
const note=({id,version},explanation='3 路公交的末班车延后到 23 点。')=>({id,version,explanation})
const item=n=>({title:`线路 ${n}`,url:`https://example.org/bus/${n}`,text:`${n} 路原始摘录`})
const personal={title:'个人摘录',kind:'cards',fields:['title','url'],density:'compact',accent:false,limit:3}

test('菜单整理在选区内读写资料本体，保留跨组件展示、原始字段、个人库和历史布局',async t=>{
  const {desk,edit,session}=fixture(t),chat=session('selected')
  const {id}=desk.create({goal:'观测公交'})
  desk.bind(chat.id,id)
  edit(id,'settings',{allowAgentComponents:true})
  edit(id,'materials.save',{item:{...item(3),text:'试行期间 3 路延长服务至 23 点。',tags:['周末']}})
  const before=edit(id,'materials.save',{item:item(4)}),library=desk.overview().library
  const [r,other]=before.records,[card,line]=before.layout.widgets
  const raw=selected(id,[r])+'\n写资料说明，不要修改摘要'
  const target=await chat.queue(raw),cur=await chat.call('current',target)
  assert.equal(cur.selected,1)
  assert.deepEqual(cur.actions,['current','read','guide','explain','finish'])
  assert.deepEqual(chat.tool().parameters.properties.topic.enum,['evidence','explain'])
  assert.doesNotMatch(JSON.stringify(cur),/延长服务|原始摘录/)
  const first=await chat.call('read',{...target,widget:card.id,compact:true})
  assert.equal(first.total,1)
  assert.partialDeepStrictEqual(first.records[0],{id:r.id,version:1,hasExplanation:false})
  for(const field of ['text','values','file','image','explanation'])assert.ok(!(field in first.records[0]))
  assert.equal((await chat.call('read',{...target,record:other.id})).total,0)
  const [row]=(await chat.call('read',{...target,widget:line.id})).records
  assert.equal(row.text,r.text)
  for(const action of ['layout','design','collect'])await assert.rejects(chat.call(action,target),/未授权/)
  await assert.rejects(chat.call('explain',{...target,explanations:[note(row),note(other)]}),/选定范围/)
  assert.deepEqual(desk.get(id).records,before.records)
  const result=await chat.call('explain',{...target,explanations:[note(row)]})
  assert.deepEqual(result.report,{updated:1,skipped:0,ids:[r.id]})
  for(const widget of [card,line]){
    const read=await chat.call('read',{...target,widget:widget.id})
    assert.partialDeepStrictEqual(read.records[0],{...note(row),version:2,explanationStale:false})
  }
  assert.equal((await chat.call('finish',target)).explained,1)
  const after=desk.get(id)
  assert.deepEqual(after.layout,before.layout)
  assert.deepEqual(after.history,before.history)
  assert.deepEqual(desk.overview().library,library)
  assert.deepEqual(after.records[1],other)
  const original={...r}
  delete original.history
  assert.deepEqual(after.records[0].history,[original])
  for(const field of ['title','text','url','channel','tags','manual','unread','runId'])assert.deepEqual(after.records[0][field],r[field])
  assert.equal(chat.invoke(raw).kind,'success')
  assert.match(chat.invoke(selected(id,[other])+'\n写资料说明，不要修改摘要').text,/另一项操作/)
  assert.equal(desk.get(id).runs.length,1)
  assert.equal(chat.inbox.length,0)
})

test('范围缺失、重复、跨工程或过期的选择不能开始整理，原授权继续可用',async t=>{
  const {desk,edit,session}=fixture(t),chat=session('invalid')
  const {id}=desk.create({goal:'全部资料'}),foreign=desk.create({goal:'其他资料'})
  desk.bind(chat.id,id)
  const [r]=edit(id,'materials.save',{item:item(1)}).records
  const [f]=edit(foreign.id,'materials.save',{item:item(2)}).records
  const active=await chat.queue('review 阅读')
  const before=desk.get(id)
  for(const raw of ['organize','review 先读\n/ob organize','new 不应创建\n/ob organize',
    selected(id,[r,r]),selected(id,[f],'foreign'),selected(id,[{...r,version:3}],'stale'),
    selected(id,[r]).replace('organize','layout'),selected(id,[{...r,version:0}]),
    selected(id,[{...r,version:2**53}]),selected(id,Array.from({length:101},(_,i)=>({id:'s'+i,version:1})))]){
    assert.equal(chat.invoke(raw).kind,'error',raw)
    assert.equal(chat.inbox.length,0)
  }
  assert.equal(desk.overview().projects.length,2)
  assert.deepEqual(desk.get(id),before)
  assert.equal((await chat.call('current')).runId,active.runId)
  await chat.call('finish',active)
  const [,unchanged]=edit(id,'materials.save',{item:item(4)}).records
  const target=await chat.queue(selected(id,[r,unchanged],'valid'))
  edit(id,'materials.save',{item:{id:r.id,text:'用户刚修改的摘要'}})
  await assert.rejects(chat.call('read',target),/变化.*重新选择/)
  await assert.rejects(chat.call('explain',{...target,explanations:[note(unchanged)]}),/变化.*重新选择/)
  await assert.rejects(chat.call('explain',{...target,explanations:[note(r)]}),/版本冲突|重新选择/)
  await assert.rejects(chat.call('explain',{...target,explanations:[note({...r,version:2})]}),/范围|重新选择/)
  assert.equal(desk.get(id).records[0].explanation,undefined)
  edit(id,'materials.batch',{operation:'delete',ids:[r.id]})
  await assert.rejects(chat.call('read',target),/重新选择/)
})

test('同批收录的资料可以跨页整理，前页说明写回不会打乱后页或让选区失效',async t=>{
  const {desk,session}=fixture(t),chat=session('pages')
  const first=await chat.queue('new 公交线路')
  await chat.call('current')
  await chat.call('collect',{...first,items:Array.from({length:25},(_,i)=>item(i))})
  await chat.call('finish',first)
  const records=desk.get(first.project).records
  const target=await chat.queue(selected(first.project,records))
  const seen=[]
  for(const offset of [0,12,24]){
    const page=await chat.call('read',{...target,offset})
    assert.equal(page.total,25)
    assert.ok(page.records.every(r=>r.version===1))
    seen.push(...page.records.map(r=>r.id))
    await chat.call('explain',{...target,explanations:page.records.map(r=>note(r,`已核实 ${r.title}`))})
  }
  assert.deepEqual(seen,records.map(r=>r.id))
  assert.equal((await chat.call('finish',target)).explained,25)
  assert.ok(desk.get(first.project).records.every(r=>r.explanation && r.version===2 && !r.manual))
})

test('按条件读取可交叉筛选组件、收录日期、星标和未读，收录时间与原件日期分开',async t=>{
  let now=Date.parse('2026-05-01T23:59:50')
  const {desk,edit,session}=fixture(t,{now:()=>now++}),chat=session('dates')
  const p=desk.create({goal:'研究公告'})
  desk.bind(chat.id,p.id)
  edit(p.id,'materials.save',{item:item(1)})
  now=Date.parse('2026-05-02T00:00:00')
  const [,b]=edit(p.id,'materials.save',{item:{...item(2),date:'2024-01-15'}}).records
  edit(p.id,'star',{record:b.id})
  now=Date.parse('2026-05-03T00:00:00')
  const [a,,c]=edit(p.id,'materials.save',{item:item(3)}).records
  const target=await chat.queue('organize 整理本周新增的星标资料')
  assert.equal((await chat.call('current')).today,'2026-05-03')
  const read=options=>chat.call('read',{...target,...options})
  const filtered=await read({widget:p.layout.widgets[0].id,query:'线路',createdFrom:'2026-05-02',createdBefore:'2026-05-03',star:true,unread:false,compact:true})
  assert.equal(filtered.total,1)
  assert.partialDeepStrictEqual(filtered.records[0],{id:b.id,date:'2024-01-15',star:true})
  assert.deepEqual((await read({star:false})).records.map(r=>r.id),[c.id,a.id])
  assert.equal((await read({unread:true})).total,0)
  for(const args of [{createdFrom:'2026-02-31'},{createdBefore:'tomorrow'},{createdFrom:'2026-05-02',createdBefore:'2026-05-02'},
    {widget:'other'},{compact:'yes'},{star:1},{offset:-1}])await assert.rejects(read(args))
})

test('启动与更新复用刚核实的原件编号与版本，重复收录不产生待办，搜集不附带写说明的指引',async t=>{
  const {desk,session}=fixture(t),chat=session('reused')
  const source={...item(3),text:'3 路末班车延长到 23 点。'}
  let previous
  for(const [task,hour,version] of [['new',23,1],['update',22,3]]){
    const target=await chat.queue(`${task} 公交公告`)
    const current=await chat.call('current')
    const topics=chat.tool().parameters.properties.topic.enum
    assert.deepEqual(topics,['evidence','collect','explain','layout'])
    for(const topic of topics){
      const content=readGuide(current.actions,topic)
      assert.ok(!chat.prompt().includes(content))
      assert.deepEqual(await chat.call('guide',{...target,topic}),{topic,content})
    }
    const items=[{...source,text:`3 路末班车延长到 ${hour} 点。`}]
    const result=await chat.call('collect',{...target,items})
    const [changed]=result.report.changed
    assert.deepEqual(changed,{id:previous??result.report.ids[0],version,url:source.url})
    if(previous)assert.equal(desk.get(target.project).records[0].explanationStale,true)
    const summary=`这份公告说明了 3 路末班车延长到 ${hour} 点。`
    await chat.call('explain',{...target,explanations:[note(changed,summary)]})
    const same=await chat.call('collect',{...target,items})
    assert.equal(same.report.skipped,1)
    assert.equal(same.report.changed,undefined)
    const [r]=desk.get(target.project).records
    assert.partialDeepStrictEqual(r,{version:version+1,explanation:summary,explanationStale:false,manual:false,runId:target.runId})
    previous=r.id
    await chat.call('finish',target)
  }
  const target=await chat.queue('search 补充公告')
  await chat.call('current')
  assert.deepEqual(chat.tool().parameters.properties.topic.enum,['evidence','collect'])
  assert.equal((await chat.call('read',{...target,query:source.url,compact:true})).records[0].hasExplanation,true)
  assert.equal((await chat.call('collect',{...target,items:[item(4)]})).report.changed,undefined)
  for(const topic of ['layout','explain','../evidence','constructor',undefined])await assert.rejects(chat.call('guide',{...target,topic}),/指引/)
  await chat.call('finish',target)
  assert.throws(()=>readGuide(permissions('review',true),'design'),/指引/)
})

test('只看概况即可排版，禁止新设计时可复用已获准的个人组件，重绑支持按组件核对和撤销',async t=>{
  const {desk,session,edit}=fixture(t),chat=session('layout-only')
  const lib=desk.action({action:'component.save',libraryRevision:0,component:personal}),type=lib.components[0].id
  const p=desk.create({goal:'公告',template:'blank'})
  desk.bind(chat.id,p.id)
  edit(p.id,'settings',{allowAgentComponents:true,allowed:[type,'cards']})
  edit(p.id,'materials.save',{item:item(1)})
  const [a,b]=edit(p.id,'materials.save',{item:item(2)}).records
  const prior=edit(p.id,'layout',{layout:{columns:2,widgets:[{type:'cards',excluded:[b.id]}]}})
  const target=await chat.queue('layout 帮我排版，不要新建个人组件')
  const cur=await chat.call('current'),[card]=cur.widgets
  assert.partialDeepStrictEqual(card,{binding:'filtered',count:1,fixed:false})
  assert.deepEqual(cur.actions,['current','read','guide','layout','finish'])
  assert.ok(!JSON.stringify(cur).includes(a.id)&&!JSON.stringify(cur).includes(b.text))
  assert.ok(!chat.tool().parameters.properties.topic.enum.includes('design'))
  await assert.rejects(chat.call('design',{...target,revision:cur.revision,component:personal}),/未授权/)
  await chat.call('layout',{...target,columns:2,revision:cur.revision,widgets:[{id:card.id,x:16,y:16},{type,x:520,y:16}],reason:'对齐资料卡'})
  await chat.call('finish',target)
  assert.deepEqual(desk.overview().library,lib)
  const before=desk.get(p.id)
  assert.deepEqual(before.layout.widgets[0].excluded,[b.id])
  const next=await chat.queue('layout 保留手动位置，按来源重组资料绑定')
  const view=await chat.call('current'),[first,second]=view.widgets
  const read=widget=>chat.call('read',{...next,widget,compact:true})
  assert.deepEqual((await read(first.id)).records.map(r=>r.id),[a.id])
  await chat.call('layout',{...next,columns:2,revision:view.revision,widgets:[{id:first.id,recordIds:[b.id]},{id:second.id}],reason:'按来源展示'})
  assert.deepEqual((await read(first.id)).records.map(r=>r.id),[b.id])
  const saved=desk.get(p.id)
  assert.deepEqual(saved.records,prior.records)
  assert.equal(saved.layout.widgets[0].x,16)
  assert.deepEqual(edit(p.id,'undo').layout,before.layout)
})

test('新设计可在本轮排版并指定资料，不放宽工程允许的类型，下一轮仍需工程授权',async t=>{
  const {desk,session,edit}=fixture(t),chat=session('design')
  const p=desk.create({goal:'本次试用',template:'blank'})
  desk.bind(chat.id,p.id)
  edit(p.id,'settings',{allowAgentComponents:true})
  const [r]=edit(p.id,'materials.save',{item:item(7)}).records
  const target=await chat.queue('layout 设计一张个人卡展示第七条线路并放到画板左上角')
  const current=await chat.call('current')
  const component={...personal,fields:['title','explanation','url']}
  const {widgetId:id,revision}=await chat.call('design',{...target,component,revision:current.revision})
  const [card]=(await chat.call('current')).widgets
  assert.equal(card.fixed,false)
  const put=widgets=>chat.call('layout',{...target,revision,columns:2,widgets,reason:'放到左上角'})
  await assert.rejects(put([{id},{type:card.type}]),/未获授权/)
  await put([{id,x:0,y:0,recordIds:[r.id]}])
  await chat.call('finish',target)
  assert.deepEqual(desk.get(p.id).allowed,p.allowed)
  assert.partialDeepStrictEqual(desk.get(p.id).layout.widgets[0],{id,x:0,y:0,recordIds:[r.id]})
  const later=await chat.queue('layout 继续排版'),view=await chat.call('current')
  assert.equal(view.widgets[0].fixed,true)
  await assert.rejects(chat.call('layout',{...later,revision:view.revision,columns:2,widgets:[{id,x:42}],reason:'移动'}),/未授权/)
})

test('按组件定位资料跟随个人组件当前版本，切回时间线仍可使用保留的手工节点',async t=>{
  const {desk,session,edit}=fixture(t),chat=session('kind')
  const lib=desk.action({action:'component.save',libraryRevision:0,component:{...personal,kind:'timeline'}})
  const [c]=lib.components,{id}=desk.create({title:'组件版本',template:'blank'})
  desk.bind(chat.id,id)
  const [a]=edit(id,'materials.save',{item:item(1)}).records
  const path={nodes:[{id:'one',x:0,y:0,recordIds:[a.id]}],edges:[]}
  const [w]=edit(id,'layout',{layout:{columns:1,widgets:[{type:c.id,path}]}}).layout.widgets
  edit(id,'materials.save',{item:item(2)})
  desk.action({action:'component.save',libraryRevision:lib.revision,component:{...c,kind:'table'}})
  const target=await chat.queue('organize 整理个人摘录组件中的资料')
  for(const [version,kind,count] of [[1,'timeline',1],[2,'table',2],[1,'timeline',1]]){
    edit(id,'instance.version',{widget:w.id,version})
    const cur=await chat.call('current')
    assert.partialDeepStrictEqual(cur.widgets[0],{kind,count,binding:kind==='table'?'all':'nodes',bindingLocked:true})
    assert.equal((await chat.call('read',{...target,widget:w.id})).total,count)
  }
})

test('定时跟进复用增量收录、说明和排版，仍然不能设计个人组件',async t=>{
  const {desk,session,edit,routines}=fixture(t),timer=session('timer')
  const {id:project}=desk.create({title:'定期跟进'})
  edit(project,'settings',{allowAgentComponents:true})
  desk.setRoutine(project,{id:'daily',sessionId:timer.id})
  routines.assertSession=async()=>{}
  await timer.next(reminder(project))
  const {runId,actions}=await timer.call('begin',{project})
  assert.deepEqual(actions,['current','read','guide','limits','collect','explain','layout','finish'])
  assert.deepEqual(timer.tool().parameters.properties.topic.enum,['evidence','collect','explain','layout'])
  const {report}=await timer.call('collect',{project,runId,items:[item(1)]})
  await timer.call('explain',{project,runId,explanations:[note(report.changed[0],'这条公告介绍 1 路。')]})
  await timer.call('finish',{project,runId})
  assert.equal(desk.get(project).runs[0].explained,1)
})
