import { randomUUID } from 'node:crypto'
import { Database } from './database.js'
import { plan } from './planner.js'
import { identify } from './links.js'
import { importItems } from './imports.js'
import { collect } from './sources.js'
import { automatic, browse, compact, evidence, ingest, overview, resolveLine, selectQuotes } from './evidence.js'
import { Runner, credentialKey, next, DAY, readSource, readTopic } from './runner.js'

const blocks=['summary','changes','alerts','records','notes']
const defaults={interval:1440,days:30,mode:'watch',exclude:'',notify:'',instructions:'',group:'',note:'',
  pinned:false,archived:false,paused:false,auto:false,discoverOnRun:false,resident:false,route:null,blocks,hidden:[]}
const flags=['pinned','archived','paused','auto','discoverOnRun','resident']
const fields={title:200,goal:4000,exclude:500,notify:500,instructions:4000,group:80,note:12000}
const toBool=n=>!!n
const fresh=()=>randomUUID().replaceAll('-','')
const asJson=value=>JSON.parse(JSON.stringify(value))
const requireValue=(valid,message='请检查输入格式')=>{ if (!valid) throw new Error(message) }
const integer=(v,min,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v) && v>=min && v<=max
const text=(v,max)=>{
  requireValue(typeof v==='string' && v.length<=max,`请填写 ${max} 字以内的文字`)
  return v.trim()
}
function config(base,patch,tool) {
  const c={...base}
  if (Object.hasOwn(patch,'route')) c.route=patch.route
  for (const [key,max] of Object.entries(fields)) if (patch[key]!=null) c[key]=text(patch[key],max)
  requireValue(c.goal && c.title,'请填写专题标题和关注的问题')
  if (patch.goal) plan(c.goal) // validate pasted links before retaining the question
  for (const key of flags) if (patch[key]!=null) {
    if (tool && ['auto','discoverOnRun','resident'].includes(key)) throw new Error('请在工作台设置自动搜索和模型授权')
    requireValue(typeof patch[key]==='boolean')
    c[key]=patch[key]
  }
  if (!c.auto) c.discoverOnRun=false
  if (patch.interval!=null) {
    requireValue(patch.interval===0||integer(patch.interval,15,525600),'间隔为 0 或 15 到 525600 分钟')
    c.interval=patch.interval
  }
  if (patch.days!=null) { requireValue(integer(patch.days,1,3650)); c.days=patch.days }
  if (patch.mode!=null) { requireValue(['study','watch'].includes(patch.mode)); c.mode=patch.mode }
  for (const k of ['blocks','hidden']) if (patch[k]!=null) {
    requireValue(Array.isArray(patch[k])&&patch[k].every(b=>blocks.includes(b)))
    c[k]=[...new Set(k==='blocks'?[...patch[k],...blocks]:patch[k])]
  }
  return c
}
function checkFilter(p) {
  if (p.offset!=null) requireValue(integer(p.offset,0))
  if (p.events!=null) requireValue(Array.isArray(p.events)&&p.events.length<=40&&p.events.every(n=>integer(n,1)))
  if (p.query) text(p.query,500)
  for (const field of ['from','until','event']) if (p[field]!=null) requireValue(integer(p[field],0))
}

export function openObservatory({file=':memory:',intelligence,credentials,now=Date.now,reader=collect}={}) {
  const db=new Database(file)
  const runner=new Runner(db,{now,collect:reader,intelligence,credentials,addSource})
  const active=new Set()
  const lifetime=new AbortController()
  const lock=new Set()
  function addSource(topic,input,discovered=false) {
    const info=identify(input.url)
    const kind=input.kind || info.kind
    requireValue(['web','link','github','feed'].includes(kind))
    requireValue(kind!=='github'||info.kind==='github','请使用 GitHub 仓库地址')
    requireValue(info.kind!=='link'||kind==='link','此平台请保留原件链接，按需补充手动摘录')
    const priority=input.priority??1
    requireValue(integer(priority,0,2))
    const url=info.url
    const existing=db.get('SELECT * FROM sources WHERE tid=? AND url=?',topic.id,url)
    if (existing) {
      if (existing.discovered && !discovered) db.run('UPDATE sources SET discovered=0,priority=?,disabled=0 WHERE id=?',priority,existing.id)
      return readSource(db,topic.id,existing.id)
    }
    const id=fresh(), title=text(input.title||'',500) || (kind==='github'?new URL(url).pathname.slice(1):new URL(url).hostname)
    db.run(`INSERT INTO sources(id,tid,url,kind,title,priority,startAt,status,discovered) VALUES(?,?,?,?,?,?,?,?,?)`,
      id,topic.id,url,kind,title,priority,now()-topic.days*DAY,automatic(kind)?'waiting':'link',+discovered)
    const source=readSource(db,topic.id,id)
    if (!automatic(kind)) ingest(db,topic,source,importItems(source,{}),now(),{manual:true})
    return source
  }
  function create(p,tool) {
    const id=fresh(), created=now(), suggestion=plan(p.goal)
    const {sources,...preset}=suggestion
    const c=config(defaults,{...preset,...p},tool)
    const inputs=p.sources ?? p.urls?.map(url=>({url})) ?? sources.filter(s=>s.selected)
    requireValue(Array.isArray(inputs)&&inputs.length<=32,'每次最多添加 32 个信源')
    db.transaction(()=>{
      db.run('INSERT INTO topics(id,created,config,due) VALUES(?,?,?,?)',id,created,JSON.stringify(c),next(c,created))
      for (const s of inputs) addSource({...c,id},s)
    })
    if (!c.paused&&!c.archived&&(inputs.length||c.discoverOnRun)) return runner.start(id,'initial')
    return {id}
  }
  function update(p,tool) {
    return db.transaction(()=>{
      const {id,due}=readTopic(db,p.topic)
      const old=db.get('SELECT config FROM topics WHERE id=?',id).config
      const before=JSON.parse(old)
      let c
      if (p.action==='undo') {
        const edit=db.get('SELECT * FROM edits WHERE tid=? ORDER BY id DESC LIMIT 1',id)
        requireValue(edit,'没有可撤销的更改')
        c=JSON.parse(edit.config)
        if (tool) requireValue(['auto','resident','discoverOnRun','route'].every(k=>JSON.stringify(c[k])===JSON.stringify(before[k])),'授权变更只能在工作台撤销')
        db.run('DELETE FROM edits WHERE id=?',edit.id)
      } else {
        c=config(before,p,tool)
        if (JSON.stringify(c)===old) return {id}
        db.run('INSERT INTO edits(tid,config) VALUES(?,?)',id,old)
        db.run('DELETE FROM edits WHERE tid=? AND id NOT IN (SELECT id FROM edits WHERE tid=? ORDER BY id DESC LIMIT 20)',id,id)
      }
      const reset=c.interval!==before.interval || c.paused!==before.paused || c.archived!==before.archived
      const scheduled=next(c,now())
      const resuming=(before.paused || before.archived) && scheduled!=null
      db.run('UPDATE topics SET config=?,due=? WHERE id=?',JSON.stringify(c),resuming?now():reset?scheduled:due,id)
      if (['goal','instructions','mode','exclude','route'].some(k=>JSON.stringify(c[k])!==JSON.stringify(before[k]))) {
        db.run('UPDATE topics SET pending=1 WHERE id=? AND lastAnalysis IS NOT NULL',id)
      }
      if (c.days!==before.days||c.exclude!==before.exclude) {
        db.run(`UPDATE sources SET since=NULL,startAt=?,etag=NULL,modified=NULL WHERE tid=?`,now()-c.days*DAY,id)
      }
      return {id}
    })
  }
  function history(tid,limit) {
    return db.all('SELECT * FROM runs WHERE tid=? ORDER BY id DESC LIMIT ?',tid,limit).map(r=>({...r,...JSON.parse(r.report),report:undefined}))
  }
  function listTopics(tool) {
    const topics=db.all('SELECT id FROM topics ORDER BY created DESC').map(({id})=>{
      const t=readTopic(db,id)
      if (tool) return {id,title:t.title,goal:t.goal,group:t.group,paused:t.paused,archived:t.archived,auto:t.auto,due:t.due,running:t.running}
      const counts=overview(db,id)
      const sourceStats=db.get(`SELECT count(*) sourcesCount,coalesce(sum(status NOT IN ('ok','waiting','link','import')),0) errors,
        max(success) lastSuccess FROM sources WHERE tid=? AND disabled=0`,id)
      const run=history(id,1)[0]
      const peek=browse(db,id,{filter:counts.unread?'unread':'',take:1},false).records[0]?.ref
      return {id,title:t.title,goal:t.goal,group:t.group,mode:t.mode,pinned:t.pinned,archived:t.archived,paused:t.paused,
        due:t.due,running:t.running,interval:t.interval,created:t.created,run:run && {status:run.status,ended:run.ended},peek,...counts,...sourceStats}
    })
    if (tool) return topics.slice(0,80)
    return topics.sort((a,b)=>+b.pinned-+a.pinned || +!!b.unread-+!!a.unread || (b.latest||b.created)-(a.latest||a.created))
  }
  function sourceList(id,tool) {
    return db.all(`SELECT id,title,url,kind,priority,disabled,authorized,status,invalid,info,success,checked,since,startAt,count,retry,discovered
      FROM sources WHERE tid=? ${tool?'AND authorized=0':''} ORDER BY discovered,priority DESC,rowid DESC`,id).map(s=>({
      ...s,disabled:toBool(s.disabled),authorized:toBool(s.authorized),discovered:toBool(s.discovered),
      capabilities:identify(s.url).capabilities
    }))
  }
  function show(topic,p,tool) {
    const id=topic.id, sources=sourceList(id,tool)
    const page=browse(db,id,{...p,take:undefined,study:topic.mode==='study'},tool)
    if (tool) return {topic:{id,title:topic.title,goal:topic.goal,interval:topic.interval,paused:topic.paused,running:topic.running,days:topic.days},
      sources:sources.slice(0,25).map(({id,title,url,status,info})=>({id,title,url,status,info})),total:page.total,more:page.more,
      records:page.records.map(r=>({...compact(r.ref),unread:r.unread,reason:r.ref.reason}))}
    const alerts=overview(db,id)
    alerts.through=db.get('SELECT max(v.id) n FROM versions v JOIN events e ON e.id=v.eid WHERE e.tid=?',id).n
    const current=browse(db,id,{filter:'confirmed',study:topic.mode==='study',sort:'time',take:4})
    const changes=alerts.unread?browse(db,id,{filter:'unread',take:5}).records:[]
    return {topic,stats:alerts,sources,...page,runs:history(id,20),summary:runner.summary(id),
      latest:current.records,changes,alerts:alerts.alerts?browse(db,id,{filter:'alerts',take:5}).records:[],
      canUndo:!!db.get('SELECT 1 FROM edits WHERE tid=? LIMIT 1',id)}
  }
  function mark(t,p) {
    requireValue(p.all===true || integer(p.event,1),'请选择要标记的资料')
    const where='tid=?'+(p.all?'':' AND id=?'), params=p.all?[t.id]:[t.id,p.event]
    db.transaction(()=>{
      if (p.read!=null) {
        // A concurrent refresh may commit after the screen opened. Leave its new versions unread.
        const limit=integer(p.through,1)?p.through:Number.MAX_SAFE_INTEGER
        db.run(`UPDATE versions SET unread=? WHERE id<=? AND eid IN (SELECT id FROM events WHERE ${where}) ${p.read?'':'AND current=1'}`,+!p.read,limit,...params)
      }
      for (const key of ['later','star']) if (p[key]!=null) db.run(`UPDATE events SET ${key}=? WHERE ${where}`,+!!p[key],...params)
    })
    return {id:t.id}
  }
  async function account(topic,p) {
    const source=readSource(db,topic.id,p.source)
    requireValue(source.kind==='github' && credentials,'当前只支持通过 DSH 凭据服务连接 GitHub 仓库')
    await runner.stop(topic.id)
    const key=credentialKey(source.id), grant=p.action==='grant'
    if (grant) requireValue(typeof p.token==='string' && /^github_pat_[a-zA-Z0-9_]{20,255}$/.test(p.token),'请使用此仓库的 GitHub 细粒度只读凭据')
    db.run(`UPDATE sources SET authorized=0,disabled=1,etag=NULL,modified=NULL,since=NULL,info=NULL,retry=NULL,status='waiting' WHERE id=?`,source.id)
    try {
      if (grant) await credentials.modifyRecord(key,async()=>({kind:'grant',payload:{token:p.token}}))
      else await credentials.deleteRecord(key)
    } catch { throw new Error('信源已停止。DSH 凭据服务操作失败，请重试。') }
    db.run(`UPDATE sources SET authorized=?,disabled=0,startAt=? WHERE id=?`,+grant,now()-topic.days*DAY,source.id)
    return {id:topic.id,authorized:grant}
  }
  function changeSource(topic,p,tool) {
    const id=topic.id
    if (p.source) {
      const s=readSource(db,id,p.source)
      requireValue(!tool||!s.authorized,'请在工作台管理授权源')
      const priority=p.priority??s.priority
      requireValue(integer(priority,0,2))
      db.run('UPDATE sources SET title=?,disabled=?,priority=?,discovered=? WHERE id=?',
        p.title?text(p.title,500):s.title,+(p.disabled??s.disabled),priority,+(p.discovered??s.discovered),s.id)
      return {id,source:s.id}
    }
    const s=db.transaction(()=>addSource(topic,p))
    if (automatic(s.kind)&&!s.disabled&&!topic.archived&&!topic.paused&&!s.authorized) runner.start(id,'single',s.id)
    return {id,source:s.id}
  }
  function manual(topic,p) {
    return db.transaction(()=>{
      const source=p.source?readSource(db,topic.id,p.source):addSource(topic,{...p,kind:'link'})
      requireValue(!source.authorized,'不能向授权源导入材料')
      const input=importItems({...source,kind:identify(source.url).medium==='video'?'subtitle':'manual'},p)
      const counts=ingest(db,topic,source,input,now(),{manual:true})
      if (!automatic(source.kind)) {
        db.run(`UPDATE sources SET status='import',success=?,count=? WHERE id=?`,now(),input.length,source.id)
        db.run("UPDATE versions SET unread=0 WHERE sid=? AND itemKey='link'",source.id)
      }
      return {id:topic.id,source:source.id,...counts}
    })
  }
  async function remove(topic,p) {
    requireValue(p.confirm===topic.title,'请核对专题名称')
    await runner.stop(topic.id)
    for (const source of sourceList(topic.id,false)) if (source.authorized) await account(topic,{action:'revoke',source:source.id})
    db.run('DELETE FROM topics WHERE id=?',topic.id)
    return {removed:true}
  }
  async function dispatch(p,tool=false) {
    requireValue(p && typeof p.action==='string' && !lifetime.signal.aborted)
    const {action}=p
    if (tool) requireValue(['list','plan','create','show','evidence','update','undo','source','refresh','mark','ask'].includes(action),'此操作仅限工作台')
    checkFilter(p)
    if (action==='wake') { runner.tick(true); return {ok:true} }
    if (action==='models') return intelligence.catalog()
    if (Object.hasOwn(p,'route')) {
      requireValue(!tool&&['plan','create','update'].includes(action),'请在工作台选择专题模型')
      if (p.route!=null) {
        requireValue(typeof p.route?.provider==='string' && typeof p.route?.model==='string','请选择 DSH 模型')
        p={...p,route:await intelligence.validateRoute(p.route)}
      }
    }
    if (action==='list') return tool?{topics:listTopics(true)}:{topics:listTopics(false),model:await intelligence.describe()}
    if (action==='plan') {
      const base=plan(p.question)
      if (p.discover&&!tool) return plan(p.question,await intelligence.discover(base.goal,AbortSignal.any([AbortSignal.timeout(45_000),lifetime.signal]),p.route))
      return base
    }
    if (action==='create') return create(p,tool)
    const t=readTopic(db,p.topic), id=t.id
    if (action==='show') return show(t,p,tool)
    if (action==='summary') return runner.summary(id,p.offset)
    if (action==='evidence') {
      const page=evidence(db,id,p,tool)
      return tool?{more:page.more,records:page.versions.flatMap(v=>v.refs.map(compact)).slice(0,14)}:page
    }
    if (action==='mark') return mark(t,p)
    if (action==='ask') {
      const question=text(p.question,4000)
      requireValue(question,'请填写问题')
      if (!p.ai||tool) {
        const refs=selectQuotes(db,id,question,{...p,external:tool})
        return tool?{records:refs.map(compact)}:{refs,local:true}
      }
      const answer=await runner.analyze(t,lifetime.signal,question,p)
      return {...answer,lines:answer.lines.map(line=>resolveLine(db,id,line))}
    }
    requireValue(!lock.has(id),'此专题正在保存，请稍后重试')
    lock.add(id)
    try {
      if (action==='refresh') {
        if (p.source) {
          const s=readSource(db,id,p.source)
          requireValue(automatic(s.kind)&&!s.disabled&&(!s.authorized||!tool),'请先启用可自动读取的公开信源')
        }
        return runner.start(id,p.source?'single':'manual',p.source)
      }
      if (action==='analyze') return runner.start(id,'analysis')
      if (action==='remove') return await remove(t,p)
      if (action==='grant'||action==='revoke') return await account(t,p)
      if (t.running && (p.paused||p.archived||action==='stop')) await runner.stop(id)
      if (action==='stop') return {id}
      if (action==='update'||action==='undo') {
        if (readTopic(db,id).running) requireValue(action==='update'&&Object.keys(p).every(k=>['topic','action','blocks','hidden','note','pinned'].includes(k)),'请等待本轮结束，或先暂停')
        return update(p,tool)
      }
      requireValue(!t.running,'正在检查，请等本轮结束后再操作')
      if (action==='source') return changeSource(t,p,tool)
      if (action==='import') return manual(t,p)
      throw new Error('未知操作')
    } finally { lock.delete(id) }
  }
  function call(p,tool=false) {
    const task=dispatch(p,tool).then(asJson).catch(e=>{
      if (e.code?.startsWith('ERR_SQLITE') || !(e instanceof Error) || !/[\u4e00-\u9fa5]/.test(e.message)) throw new Error('操作未完成，请核对输入、网络与本机存储')
      throw e
    })
    active.add(task)
    task.then(()=>active.delete(task),()=>active.delete(task))
    return task
  }
  return {call,runner,db,async close(){
    lifetime.abort()
    await runner.shutdown()
    await Promise.allSettled([...active])
    db.close()
  }}
}
