import assert from 'node:assert/strict'
import test from 'node:test'
import { fixture, guardCall, message, reminder } from './observatory-host.js'
import { Workbench } from '../server/workbench.js'
import { builtinSources, sourceAddress, sourceKey, sourceRows } from '../server/source-list.js'
import { effectiveSourcePolicy, matchingSource, normalizeSources } from '../server/sources.js'

const wiki={url:'https://oi-wiki.org/',description:'这是一个 OI 的 Wiki 网站'}
const directory={url:wiki.url+'ds/',name:'数据结构'}
const qr={url:builtinSources[0].url}
const globalSources=(desk,sources)=>desk.action({action:'sources.save',sources,libraryRevision:desk.library().revision})
const local=(desk,id,sourcePolicy)=>desk.action({action:'settings',project:id,revision:desk.get(id).revision,
  libraryRevision:desk.library().revision,sourcePolicy})
const active=(desk,id)=>effectiveSourcePolicy(desk.library(),desk.get(id))?.entries??[]
const item=url=>({url,title:'可核对的原件'})

test('旧工程不默认选站；只填网址即可启用，工程可逐项覆盖、停用和恢复',t=>{
  const {desk}=fixture(t),a=desk.create({title:'甲'}),b=desk.create({title:'乙'})
  assert.equal(builtinSources.length,11)
  assert.ok(builtinSources.every(row=>!row.enabled))
  assert.deepEqual(active(desk,a.id),[])
  const url='https://OI-WIKI.org:443/?utm_source=example'
  const library=globalSources(desk,[{url},qr])
  assert.deepEqual(library.sources[0],{url:wiki.url,name:'',description:'',enabled:true})
  assert.equal(active(desk,a.id)[1].name,'oi-wiki.org')
  assert.equal(active(desk,b.id)[0].referenceOnly,true)
  const p=local(desk,a.id,{entries:[{...wiki,name:'算法学习'},{...qr,enabled:false},directory]})
  assert.deepEqual(active(desk,a.id).map(r=>r.name),['算法学习',directory.name])
  assert.equal(active(desk,a.id)[0].description,wiki.description)
  assert.equal(sourceRows(library,p).find(r=>r.url===qr.url).base,'global')
  assert.equal(active(desk,b.id)[1].name,'oi-wiki.org')
  local(desk,a.id,{inherit:false,entries:[directory]})
  assert.deepEqual(active(desk,a.id).map(r=>r.name),[directory.name])
  local(desk,a.id,{})
  assert.deepEqual(active(desk,a.id),active(desk,b.id))
  const reopened=new Workbench(desk.catalog.root)
  try {assert.deepEqual(active(reopened,a.id),active(desk,a.id))}finally{reopened.close()}
  assert.equal(desk.get(a.id).runs.length,0)
  const bundle=desk.action({action:'library.transfer',operation:'export'})
  assert.doesNotMatch(JSON.stringify(bundle),/wiki\.org|qr-wechat/)
  assert.deepEqual(desk.action({action:'library.transfer',operation:'import',libraryRevision:library.revision,bundle}).library.sources,library.sources)
})

test('拒绝无效信源、重复网址、越限输入和多窗口过期写入；不回显私密参数',t=>{
  const {desk}=fixture(t),p=desk.create({title:'算法'}),before=desk.library()
  for(const entry of [{url:'file:///tmp/a'},{url:'http://127.0.0.1'},{url:'https://localhost/a'},
    {url:wiki.url+'?token=private-value'},{url:'https://user:private-value@oi-wiki.org/'},
    {...wiki,name:'constructor'},{...wiki,name:'a'.repeat(81)},{...wiki,description:'x'.repeat(301)},
    {...wiki,description:'\u202e'},{...wiki,referenceOnly:false},{...wiki,enabled:'no'},null,
    {url:wiki.url+'x'.repeat(2048)}]){
    assert.throws(()=>globalSources(desk,[entry]),err=>!err.message.includes('private-value'))
  }
  assert.throws(()=>globalSources(desk,[directory,{url:wiki.url+'ds?utm_medium=entry'}]),/重复/)
  assert.throws(()=>globalSources(desk,Array(41).fill(wiki)),/40/)
  assert.throws(()=>normalizeSources(Array.from({length:10},(_,i)=>({url:wiki.url+i+'a'.repeat(1700)}))),/16000/)
  for(const bad of [{mode:'unknown'},{inherit:1},{entries:null},{enabled:true}])assert.throws(()=>local(desk,p.id,bad))
  assert.deepEqual(desk.library(),before)
  globalSources(desk,[wiki])
  assert.throws(()=>desk.action({action:'sources.save',sources:[],libraryRevision:before.revision}),/个人库已更新/)
  assert.throws(()=>desk.action({action:'settings',project:p.id,revision:p.revision,sourcePolicy:{},libraryRevision:before.revision}),/个人库已更新/)
  assert.throws(()=>desk.catalog.save(p,p.revision,before.revision),/个人库已更新/)
  assert.equal(desk.get(p.id).revision,p.revision)
  assert.equal(sourceKey('invalid'), '')
})

test('严格模式按同源路径边界和完整查询、片段匹配，不匹配相近域名或兄弟目录',()=>{
  const question={url:'https://example.org/a?ver=1'},anchor={url:'https://example.org/b#p'}
  const policy={mode:'only',entries:[directory,question,anchor]}
  for(const url of [wiki.url+'ds',directory.url,directory.url+'stack/?topic=push#top',question.url,anchor.url])assert.ok(matchingSource(url,policy),url)
  for(const url of [wiki.url+'ds2/',wiki.url+'DS/',directory.url+'../other',wiki.url+'ds%2Fother','http://oi-wiki.org/ds/',
    'https://oi-wiki.org:8443/ds/','https://oi-wiki.org.example.org/ds/','https://en.oi-wiki.org/ds/',question.url+'&q=2',anchor.url+'2']){
    assert.equal(matchingSource(url,policy),undefined,url)
  }
})

test('预览、覆盖、保存对分享地址采用相同的跟踪参数清理规则，保留有效查询的原始编码',()=>{
  for(const url of ['https://GitHub.com/?utm_source=mail',qr.url+'?utm_source=qr',directory.url+'?utm_medium=feed',
    'https://mp.weixin.qq.com/s?__biz=AB%2FC%3D&scene=2&mid=5#post']){
    const saved=normalizeSources([{url}])[0]
    assert.equal(sourceAddress(url).href,saved.url)
    assert.equal(sourceKey(url),sourceKey(saved.url))
  }
  const github=sourceRows({sources:[{url:'https://github.com/?utm_source=mail'}]}).filter(r=>r.name==='github.com'||r.name==='GitHub')
  assert.equal(github.length,1)
  assert.equal(github[0].base,'builtin')
  assert.equal(sourceRows({sources:[{url:qr.url+'?utm_source=qr'}]})[0].referenceOnly,true)
})

for(const mode of ['prefer','only'])test(`${mode} 不缩窄 web_search 或 web_fetch 的站外访问，预算照常计数`,async t=>{
  const {desk,session,guards}=fixture(t),chat=session('fetch'),{id}=desk.create({title:'辅助阅读'})
  desk.bind(chat.id,id)
  globalSources(desk,[wiki])
  local(desk,id,{mode})
  const target=await chat.queue('search 查论文和课程')
  const cur=await chat.call('current')
  assert.equal(cur.sourcePolicy.mode,mode)
  assert.match(chat.prompt(),/选定信源仅供参考，不限制 web_search 和 web_fetch/)
  const url='https://arxiv.org/abs/2606.19348'
  assert.equal(guardCall(guards,chat,'web_search',{queries:['site:arxiv.org learning']}),undefined)
  assert.equal(guardCall(guards,chat,'web_fetch',{url}),undefined)
  const {budget}=await chat.call('current')
  assert.equal(budget.used.queries,1)
  assert.equal(budget.used.fetches,1)
  const {report}=await chat.call('collect',{...target,items:[item(url)]})
  assert.equal(report.added,mode==='prefer'?1:0)
  assert.equal(report.outOfScope,mode==='prefer'?undefined:1)
})

test('默认优先仍接受其他原件；通用网页用最具体的信源名兜底，平台识别和用户标注优先',async t=>{
  const {desk,session}=fixture(t),chat=session('prefer')
  globalSources(desk,[{...wiki,name:'OI Wiki'},directory,{url:'https://github.com/',name:'公开项目'}])
  const target=await chat.queue('new 算法课程')
  assert.doesNotMatch(chat.prompt(),/oi-wiki\.org|这是一个 OI/)
  const cur=await chat.call('current')
  assert.equal(cur.sourcePolicy.mode,'prefer')
  assert.equal(cur.sourcePolicy.entries[0].description,wiki.description)
  assert.ok(!cur.actions.includes('sources.save'))
  const {report}=await chat.call('collect',{...target,items:[item(directory.url+'stack/'),item(wiki.url+'graph/'),
    {...item(wiki.url+'dp/'),channel:'自定分类'},item('https://github.com/abc/def'),item('https://example.org/post')]})
  assert.equal(report.added,5)
  assert.equal(report.outOfScope,undefined)
  assert.deepEqual(desk.get(target.project).records.map(r=>r.channel),['数据结构','OI Wiki','自定分类','GitHub','example.org'])
  await chat.call('finish',target)
  const history=desk.get(target.project).runs[0].sourcePolicy
  assert.equal(history.count,3)
  assert.match(history.digest,/^[0-9a-f]{64}$/)
  assert.equal(history.entries,undefined)
})

test('严格收录先筛网址再去重，不允许外站别名贡献摘录；手动记录与渠道上限独立',async t=>{
  const {desk,session,edit}=fixture(t),chat=session('restricted')
  const {id}=desk.create({title:'查仓库',limits:{GitHub:1}})
  desk.bind(chat.id,id)
  const root='https://github.com/deepseek-ai/',repo=root+'demo',alias='https://api.github.com/repos/deepseek-ai/demo/releases'
  local(desk,id,{mode:'only',entries:[{url:root}]})
  const target=await chat.queue('search 新版本')
  await chat.call('current')
  const {report}=await chat.call('collect',{...target,items:[{...item(alias),text:'范围外的摘录'},
    item(repo),item(repo),item(root+'next'),{...item(wiki.url),channel:'GitHub'}]})
  assert.deepEqual({...report,ids:[]},{added:1,skipped:1,updated:0,outOfScope:2,limited:1,ids:[]})
  assert.equal(desk.get(id).records[0].text,'')
  assert.equal(desk.get(id).runs[0].outOfScope,2)
  assert.equal(edit(id,'materials.save',{item:item(wiki.url)}).records.length,2)
  await chat.call('finish',target)
  local(desk,id,{mode:'only',entries:[{url:'https://api.github.com/repos/deepseek-ai/'}]})
  const next=await chat.queue('update 新动向')
  await chat.call('current')
  const result=await chat.call('collect',{...next,items:[{...item(alias),text:'不能合入旧记录'}]})
  assert.equal(result.report.outOfScope,1)
  assert.equal(desk.get(id).records[0].text,'')
})

test('官方公众号二维码仅核验：不会放行微信平台或成为严格收录地址，指定文章可单独收录',async t=>{
  const {desk,session}=fixture(t),chat=session('wechat'),{id}=desk.create({goal:'DeepSeek 全公开动向'})
  desk.bind(chat.id,id)
  const ref={url:qr.url+'?view=1',name:'改名仍是二维码'}
  assert.throws(()=>local(desk,id,{mode:'only',entries:[ref]}),/仅供核验/)
  const article='https://mp.weixin.qq.com/s/example-post'
  local(desk,id,{mode:'only',entries:[{url:article},qr]})
  const target=await chat.queue('update 关注官方发布')
  assert.match(chat.prompt(),/待微信核对/)
  assert.equal((await chat.call('current')).sourcePolicy.entries[0].referenceOnly,true)
  const {report}=await chat.call('collect',{...target,items:[item(article+'?scene=1'),item(article+'2'),item(qr.url),item(ref.url)]})
  assert.equal(report.added,1)
  assert.equal(report.outOfScope,3)
  assert.equal(desk.get(id).records[0].channel,'微信公众号')
})

test('排队的搜集在启动前核对生效信源，拒绝更换、放宽、收紧或失去最后一个地址',async t=>{
  const {desk,session}=fixture(t),chat=session('waiting'),{id}=desk.create({title:'校报'})
  desk.bind(chat.id,id)
  await chat.enable()
  const checkStale=async change=>{
    chat.command('search 查校报新闻\n/ob review 汇总')
    const queued=desk.get(id).runs[0]
    assert.equal(queued.budget.activeAt,null)
    change()
    assert.equal((await chat.next()).kind,'reject')
    assert.equal(chat.tool(),undefined)
    chat.end();await Promise.resolve()
    assert.equal(chat.inbox.length,0)
    const failed=desk.get(id).runs[0]
    assert.equal(failed.id,queued.id)
    assert.equal(failed.status,'failed')
    assert.match(failed.summary,/信源已变化/)
    assert.equal(failed.systemSummary,true)
    assert.equal(desk.overview().projects[0].systemSummary,true)
    assert.equal(failed.budget.activeAt,null)
    assert.equal(failed.sourcePolicy?.entries,undefined)
    assert.equal(desk.get(id).records.length,0)
  }
  await checkStale(()=>local(desk,id,{mode:'only',entries:[directory]}))
  await checkStale(()=>local(desk,id,{mode:'prefer',entries:[directory]}))
  globalSources(desk,[directory]);local(desk,id,{mode:'only'})
  await checkStale(()=>globalSources(desk,[wiki]))
  await checkStale(()=>globalSources(desk,[]))
  assert.match(chat.invoke('search 再查').text,/可收录网址/)
  const offline=await chat.queue('update 不需要联网，只整理已有资料')
  const cur=await chat.call('current')
  assert.equal(cur.sourcePolicy,undefined)
  assert.equal(cur.budget,undefined)
  assert.ok(!cur.actions.includes('collect'))
  await chat.call('finish',{...offline,summary:'信源已变化，请重新提交搜集任务。'})
  assert.equal(desk.get(id).runs[0].systemSummary,undefined)
  assert.equal(desk.overview().projects[0].systemSummary,undefined)
})

test('续搜排队期间不能换源；未改变生效列表的编辑不阻断，激活后不再重验',async t=>{
  const {desk,session}=fixture(t),chat=session('waiting-extend'),{id}=desk.create({title:'查资料'})
  desk.bind(chat.id,id)
  globalSources(desk,[directory])
  const first=await chat.queue('search 查资料')
  await chat.call('finish',first);chat.end()
  chat.command('extend')
  globalSources(desk,[directory,{...wiki,enabled:false}])
  assert.equal((await chat.next()).kind,'enter')
  const cur=await chat.call('current')
  globalSources(desk,[wiki])
  desk.activateBudget(id,chat.id,cur.runId)
  assert.deepEqual((await chat.call('current')).sourcePolicy,cur.sourcePolicy)
  await chat.call('finish',{project:id,runId:cur.runId});chat.end()
  globalSources(desk,[directory])
  chat.command('extend')
  globalSources(desk,[wiki])
  assert.equal((await chat.next()).kind,'reject')
  const failed=desk.get(id).runs[0]
  assert.equal(failed.continuedFrom,cur.runId)
  assert.equal(failed.status,'failed')
  assert.match(failed.summary,/信源已变化/)
  assert.equal(failed.budget.activeAt,null)
})

test('预检与消息提交之间改源仍在激活时拒绝，同批普通输入不被丢弃',async t=>{
  const {desk,session}=fixture(t),chat=session('waiting-commit'),{id}=desk.create({title:'查资料'})
  desk.bind(chat.id,id)
  await chat.enable()
  chat.command('search 查资料')
  const step=await chat.prepare([chat.claim()])
  assert.equal(step.kind,'enter')
  globalSources(desk,[wiki]);chat.commit(step.messages)
  assert.equal(chat.tool(),undefined)
  const failed=desk.get(id).runs[0]
  assert.equal(failed.status,'failed')
  assert.match(failed.summary,/信源已变化/)
  assert.equal(failed.budget.activeAt,null)
  chat.end()
  chat.command('search 再查')
  globalSources(desk,[directory])
  const cmd=chat.claim(),ordinary=chat.claim(message('一个普通问题'),true)
  const mixed=await chat.prepare([cmd,ordinary])
  assert.equal(mixed.kind,'enter')
  assert.deepEqual(mixed.messages,[ordinary])
  assert.equal(chat.tool(),undefined)
})

test('任务快照锁定到结束；已完成的续搜只沿用同一生效配置，失去最后一个网址时不放宽',async t=>{
  const {desk,session}=fixture(t),chat=session('continue'),{id}=desk.create({title:'跟进'})
  desk.bind(chat.id,id)
  globalSources(desk,[directory])
  local(desk,id,{mode:'only'})
  const first=await chat.queue('search 搜集资料')
  const initial=(await chat.call('current')).sourcePolicy
  await chat.call('finish',first);chat.end()
  const second=await chat.queue('extend')
  globalSources(desk,[wiki])
  assert.deepEqual((await chat.call('current')).sourcePolicy,initial)
  const {report}=await chat.call('collect',{...second,items:[item(wiki.url+'graph/')]})
  assert.equal(report.outOfScope,1)
  await chat.call('finish',second);chat.end()
  assert.match(chat.invoke('extend').text,/信源已变化/)
  globalSources(desk,[])
  assert.match(chat.invoke('search 新资料').text,/可收录网址/)
  assert.equal(desk.get(id).runs.length,2)
  const review=await chat.queue('review 阅读')
  assert.equal((await chat.call('current')).sourcePolicy,undefined)
  await chat.call('finish',review)
})

test('非搜集和离线任务不携带信源，定时任务在 begin 时取当前列表并执行相同的写入检查',async t=>{
  const {desk,session,routines}=fixture(t),chat=session('private'),timer=session('daily')
  globalSources(desk,[wiki])
  const blank=await chat.queue('new 创建一个空白工程，先不要搜索')
  assert.equal((await chat.call('current')).sourcePolicy,undefined)
  await chat.call('finish',blank)
  for(const cmd of ['review','compare','update 不需要联网，只整理已有资料']){
    const target=await chat.queue(cmd)
    assert.equal((await chat.call('current')).sourcePolicy,undefined)
    assert.equal(desk.get(target.project).runs[0].sourcePolicy,undefined)
    await chat.call('finish',target)
  }
  const {project}=blank
  local(desk,project,{mode:'only'})
  desk.setRoutine(project,{id:'daily',sessionId:timer.id})
  routines.assertSession=async()=>{}
  await timer.next(reminder(project))
  assert.equal((await timer.call('current')).sourcePolicy,undefined)
  globalSources(desk,[directory])
  const run=await timer.call('begin',{project})
  assert.equal(run.sourcePolicy.entries[0].url,directory.url)
  const {report}=await timer.call('collect',{project,runId:run.runId,items:[item(directory.url),item(wiki.url)]})
  assert.equal(report.outOfScope,1)
  assert.equal(report.added,1)
  desk.fail(project,run.runId,'模拟中断')
  assert.equal(desk.get(project).runs[0].sourcePolicy.entries,undefined)
})
