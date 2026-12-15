import { randomUUID } from 'node:crypto'
import { automatic, ingest, resolveLine, selectQuotes } from './evidence.js'
import { SourceError } from './http.js'
import { identify } from './links.js'

const MINUTE=60_000, DAY=1440*MINUTE
export const credentialKey = id => `observatory/github-${id}`
const next = (topic,now) => !topic.interval || topic.paused || topic.archived ? null : now+topic.interval*MINUTE
export function readTopic(db,id) {
  const row=db.get('SELECT * FROM topics WHERE id=?',id)
  if (!row) throw new Error('找不到这个专题')
  const {config,lease,leaseEnd,...rest}=row
  return {...rest,...JSON.parse(config),running:!!lease}
}
export function readSource(db,tid,id) {
  const source=db.get('SELECT * FROM sources WHERE id=? AND tid=?',id,tid)
  if (!source) throw new Error('此专题没有这个信源')
  return source
}
const totals = rows => rows.reduce((a,row)=>a+(row.added||0)+(row.revised||0),0)
const standalone = trigger => ['analysis','single','retry'].includes(trigger)
function summarize(rows) {
  if (!rows.length) return 'manual'
  if (rows.every(r=>r.failed)) return 'failed'
  if (rows.some(r=>r.failed || !r.complete)) return 'partial'
  return totals(rows)>0?'updated':'unchanged'
}

// The Host's ordinary schedule service delivers chat turns. Source checks are
// deterministic jobs, including in profiles with no model or open conversation.
export class Runner {
  constructor(db,{now,collect,intelligence,credentials,addSource}) {
    this.db=db
    this.now=now
    this.collect=collect
    this.intelligence=intelligence
    this.credentials=credentials
    this.addSource=addSource
    this.wakeUntil=0
    this.work=new Map()
    this.stopping=false
    this.recover()
  }
  recover() {
    const db=this.db, now=this.now()
    db.transaction(()=>{
      for (const {id,leaseEnd} of db.all('SELECT id,leaseEnd FROM topics WHERE lease IS NOT NULL AND leaseEnd<=?',now)) {
        db.run(`UPDATE runs SET status='interrupted',ended=? WHERE tid=? AND ended IS NULL`,now,id)
        const t=readTopic(db,id)
        // A quick restart can receive the only login signal while the old
        // lease is still valid. Remember that signal until recovery is safe.
        const trigger=db.get('SELECT trigger FROM runs WHERE id=? AND tid=?',t.lastRun,id)?.trigger
        const due=standalone(trigger)?t.due:this.wakeUntil && this.wakeUntil>=leaseEnd-2*MINUTE ? this.wakeUntil : now
        db.run('UPDATE topics SET lease=NULL,leaseEnd=NULL,due=? WHERE id=?',next(t,now)==null?null:due,id)
      }
    })
  }
  tick(wake=false) {
    if (this.stopping) return
    this.recover()
    const available=Math.max(0,2-this.work.size)
    const now=this.now()
    if (wake) this.wakeUntil=now
    const due=this.db.all(`SELECT t.id,t.due<=? AND (t.due<=? OR json_extract(t.config,'$.resident')=1) regular FROM topics t
      WHERE t.due IS NOT NULL AND t.lease IS NULL AND ((t.due<=? AND (t.due<=? OR json_extract(t.config,'$.resident')=1)) OR EXISTS(
         SELECT 1 FROM sources s WHERE s.tid=t.id AND s.disabled=0 AND s.retry<=?)) ORDER BY t.due LIMIT ?`,now,this.wakeUntil,now,this.wakeUntil,now,available)
    for (const {id,regular} of due) this.start(id,regular?'scheduled':'retry')
  }
  start(id,trigger='manual',sid) {
    if (this.stopping) throw new Error('正在关闭，请稍后重试')
    if (this.work.has(id)) return {id,joined:true}
    const db=this.db, now=this.now(), key=randomUUID()
    const ticket=db.transaction(()=>{
      const topic=readTopic(db,id)
      if (topic.running) return null
      if (topic.archived) throw new Error('请先恢复归档专题')
      if (sid) readSource(db,id,sid)
      const sources=trigger==='analysis'?[]:db.all('SELECT * FROM sources WHERE tid=? AND disabled=0 AND (discovered=0 OR id=? OR retry IS NOT NULL) ORDER BY priority DESC',id,sid??null)
        .filter(s=>automatic(s.kind) && (!sid || s.id===sid) && (trigger!=='retry' || s.retry && s.retry<=now))
      const run=db.run(`INSERT INTO runs(tid,started,trigger,report) VALUES(?,?,?,?)`,id,now,trigger,JSON.stringify({total:sources.length,rows:[]})).lastInsertRowid
      db.run('UPDATE topics SET lease=?,leaseEnd=?,lastRun=? WHERE id=?',key,now+2*MINUTE,run,id)
      return {topic,sources,run,key,trigger,controller:new AbortController()}
    })
    if (!ticket) return {id,joined:true}
    this.work.set(id,ticket)
    ticket.promise=Promise.resolve().then(()=>this.perform(ticket)).catch(()=>{
      // A write error may itself prevent committing a failure. The lease is
      // recoverable in that case, without advancing the next due time.
      try { this.finish(ticket,'interrupted') } catch { /* recovered on a later tick */ }
    }).finally(()=>this.work.delete(id))
    return {id,run:ticket.run}
  }
  async stop(id) {
    const job=this.work.get(id)
    if (!job) return
    job.controller.abort()
    await job.promise
  }
  async shutdown() {
    this.stopping=true
    await Promise.all([...this.work.keys()].map(id=>this.stop(id)))
  }
  owned(job) {
    return this.db.get('SELECT lease FROM topics WHERE id=?',job.topic.id)?.lease===job.key
  }
  heartbeat() {
    for (const job of this.work.values()) {
      const changed=this.db.run('UPDATE topics SET leaseEnd=? WHERE id=? AND lease=?',this.now()+2*MINUTE,job.topic.id,job.key)
      if (!changed.changes) job.controller.abort()
    }
  }
  async perform(job) {
    const {sources,controller,topic,run}=job, db=this.db, signal=controller.signal
    const rows=[], queue=sources.slice(), fullRound=!standalone(job.trigger), onlyAnalysis=job.trigger==='analysis'
    job.report={total:sources.length,rows}
    const publish=()=>db.run('UPDATE runs SET report=? WHERE id=?',JSON.stringify(job.report),run)
    if (fullRound && topic.auto && topic.discoverOnRun) {
      job.report.searching=true
      publish()
      try {
        const {query,candidates,model,provider,effort}=await this.intelligence.research(topic,AbortSignal.any([signal,AbortSignal.timeout(90_000)]))
        if (signal.aborted || !this.owned(job)) return this.finish(job,'interrupted')
        const found=[]
        for (const c of candidates) {
          if (found.length>=3) break
          const info=identify(c.url)
          if (found.includes(info.url)) continue
          const existing=db.get('SELECT * FROM sources WHERE tid=? AND url=?',topic.id,info.url)
          if (existing && (!existing.discovered || existing.disabled || existing.authorized)) continue
          const source=existing || db.transaction(()=>this.addSource(topic,{url:info.url,title:c.title,priority:0},true))
          if (automatic(source.kind) && !queue.some(s=>s.id===source.id)) queue.push(source)
          found.push(info.url)
        }
        job.report.search={query,model,provider,effort,count:candidates.length,found}
      } catch (err) {
        job.report.searchError=err.message
      }
      job.report.searching=false
      job.report.total=queue.length
      publish()
    }
    const worker=async()=>{
      while (queue.length && !signal.aborted) {
        const s=queue.shift(), now=this.now()
        const row={id:s.id,title:s.title,started:now,from:s.since??s.startAt}
        let result, failure
        try {
          let token
          if (s.authorized) {
            try { token=(await this.credentials?.readRecord(credentialKey(s.id)))?.payload?.token } catch { /* fail closed */ }
            if (!token) throw new SourceError('restricted')
          }
          const old=db.all(`SELECT itemKey,data FROM versions WHERE sid=? AND current=1 AND restricted=? ORDER BY id DESC LIMIT 250`,s.id,+!!s.authorized)
          result=await this.collect({...s,since:row.from,days:topic.days, keywords:topic.goal,
            previousQuotes:old.filter(v=>v.itemKey==='page').flatMap(v=>JSON.parse(v.data).quotes.map(q=>q.text)),
            knownKeys:old.map(v=>v.itemKey)}, {signal,now,token})
          if (!Array.isArray(result?.items) || typeof result.complete!=='boolean' || (result.unchanged && !s.success)) throw new SourceError('parse')
        } catch (error) { failure=error }
        if (signal.aborted || !this.owned(job)) return
        db.transaction(()=>{
          const live=readSource(db,topic.id,s.id)
          if (live.disabled || s.authorized!==live.authorized) return
          if (!failure) {
            // Each item is part of one indivisible source result.
            db.db.exec('SAVEPOINT ingest')
            try {
              const counts=ingest(db,readTopic(db,topic.id),live,result.items,now)
              Object.assign(row,counts,{complete:result.complete,info:result.warning||'',count:result.items.length,unchanged:!!result.unchanged})
            } catch {
              db.db.exec('ROLLBACK TO ingest')
              failure=new SourceError('parse')
            } finally { db.db.exec('RELEASE ingest') }
          }
          if (failure) {
            const code=failure.code || 'network'
            const info=new SourceError(code).message || '无法完成检查，请重试'
            const retry=now+Math.min(360,5*2**Math.min(7,s.failures))*MINUTE
            Object.assign(row,{failed:true,complete:false,info,code})
            db.run('UPDATE sources SET checked=?,status=?,info=?,retry=?,failures=failures+1 WHERE id=?',now,code,info,retry,s.id)
            if (['missing','restricted','parse'].includes(code)) {
              db.run('UPDATE sources SET invalid=?,etag=NULL,modified=NULL WHERE id=?',code,s.id)
            }
          } else {
            const full=result.complete, same=result.unchanged
            db.run(`UPDATE sources SET checked=?,status=?,info=?,count=?,retry=NULL,failures=0,invalid=NULL,
              success=?,since=?,etag=?,modified=? WHERE id=?`,now,full?'ok':'partial',row.info,same?s.count:row.count,
              now,full?now:s.since,full?(same?s.etag:result.etag??null):null,full?(same?s.modified:result.modified??null):null,s.id)
          }
          rows.push(row)
          publish()
        })
      }
    }
    const result=await Promise.allSettled(Array.from({length:Math.min(3,queue.length)},worker))
    if (!this.owned(job)) return
    if (result.some(r=>r.status==='rejected') || signal.aborted) return this.finish(job,'interrupted')
    const current=readTopic(db,topic.id)
    if (onlyAnalysis || (fullRound && current.auto && (!current.lastAnalysis || current.pending) && rows.some(r=>!r.failed))) {
      job.report.analyzing=true
      publish()
      try {
        const body=await this.analyze(current,signal)
        if (!signal.aborted && this.owned(job)) {
          this.saveAnalysis(current.id,body)
          job.report.model=body.model
          job.report.provider=body.provider
          job.report.effort=body.effort
        }
      } catch (error) {
        if (!signal.aborted && this.owned(job)) {
          job.report.analysisError=error.message
          db.run('UPDATE topics SET analysisError=?,pending=1 WHERE id=?',error.message,topic.id)
        }
      }
      job.report.analyzing=false
    }
    let status=onlyAnalysis?'analyzed':summarize(rows)
    if (job.report.searchError || job.report.analysisError) status=!rows.length || status==='failed'?'failed':'partial'
    else if (job.report.search && !rows.length) status='noMaterial'
    this.finish(job,signal.aborted?'interrupted':status)
  }
  finish(job,status) {
    const db=this.db,now=this.now(),id=job.topic.id
    db.transaction(()=>{
      if (!this.owned(job)) return
      const topic=readTopic(db,id)
      let due=next(topic,now)
      if (standalone(job.trigger)) due=topic.due
      else if (status==='interrupted' && due) due=now+MINUTE
      if (job.report && status==='interrupted') {
        job.report.analyzing=false
        job.report.searching=false
      }
      db.run('UPDATE topics SET lease=NULL,leaseEnd=NULL,due=? WHERE id=?',due,id)
      db.run(`UPDATE runs SET ended=?,status=?,report=coalesce(?,report) WHERE id=?`,now,status,job.report?JSON.stringify(job.report):null,job.run)
      db.run('DELETE FROM runs WHERE tid=? AND id NOT IN (SELECT id FROM runs WHERE tid=? ORDER BY id DESC LIMIT 300)',id,id)
    })
  }
  async analyze(topic,signal,question,scope={}) {
    const refs=selectQuotes(this.db,topic.id,question || topic.goal,{...scope,external:true})
    if (!refs.length) throw new Error('没有适用的公开正文。仅链接、摘要、手动导入和授权内容不会发送给模型。')
    const deadline=AbortSignal.timeout(210_000)
    const body=await this.intelligence.answer({goal:topic.goal,instructions:topic.instructions,route:topic.route,
      question:question || (topic.mode==='study'?'按条件、证明和例子分条整理，说明缺失环节。':'直接回答专题问题，说明最新变化及尚未确认的条件。'),
      records:refs.map(r=>({id:r.id,text:r.quote.text,title:r.title,scope:r.scope,author:r.author,published:r.published}))
    },signal?AbortSignal.any([deadline,signal]):deadline)
    return {...body,count:refs.length}
  }
  saveAnalysis(id,body) {
    const now=this.now(),db=this.db
    db.transaction(()=>{
      db.run('INSERT INTO summaries(tid,created,body) VALUES(?,?,?)',id,now,JSON.stringify(body))
      db.run('UPDATE topics SET pending=0,analysisError=NULL,lastAnalysis=? WHERE id=?',now,id)
    })
  }
  summary(tid,offset=0) {
    const rows=this.db.all('SELECT * FROM summaries WHERE tid=? ORDER BY id DESC LIMIT 2 OFFSET ?',tid,offset)
    if (!rows.length) return null
    const body=JSON.parse(rows[0].body)
    return {...body,created:rows[0].created,more:rows.length>1,offset,lines:body.lines.map(line=>resolveLine(this.db,tid,line))}
  }
}

export {next, DAY, MINUTE}
