import { cleanUrl, locate } from './links.js'
import { hash } from './database.js'

export const automatic = kind => ['web','github','feed'].includes(kind)
export const lead = scope => ['summary','title','link'].includes(scope)
const revoked = new Set(['restricted','missing','parse'])
const words = value => value.toLowerCase().split(/[\n,，、|；;]+/u).map(s => s.trim()).filter(Boolean)
const matches = (text, list) => words(list).some(term => text.toLowerCase().includes(term))
const clip = (value,n) => value.length > n ? value.slice(0,n) + '…' : value
const sourceFields = `s.title sourceTitle,s.url sourceUrl,s.kind,s.status,s.invalid,s.authorized,s.priority,s.disabled`
const fromVersions = `SELECT v.*,${sourceFields} FROM versions v JOIN sources s ON s.id=v.sid`
const publicOnly = `v.restricted=0 AND s.kind IN ('web','feed','github','link')`

function eventIdentity(item, access) {
  // Never group separate passages or distinct accounts solely by a shared title.
  const url = cleanUrl(item.origin || item.url)
  const key = ['subtitle','transcript','frame','manual'].includes(item.scope) ? item.key : ''
  return hash([access,url,key])
}

function classify(previous, related, item, now, source, restricted) {
  if (previous) {
    if (previous.restricted !== +restricted) return '权限变化'
    const before = JSON.parse(previous.data)
    if (before.digest && before.digest === item.digest && before.title === item.title) return '定位更新'
    if (before.digest !== item.digest && hash(before.quotes) === hash(item.quotes)) return '正文其他位置变化'
    if (item.retained && before.quotes.some(q => q.text && !item.retained.includes(q.text))) return '引文有变'
    return '原件修订'
  }
  if (related) return item.origin ? '转载' : '补充出处'
  if (item.origin) return '转载线索'
  if (lead(item.scope)) return '待核线索'
  if (!automatic(source.kind) || ['frame','manual','transcript','subtitle'].includes(item.scope)) return '用户导入'
  if (!source.success) return '首次整理'
  if ((item.published ?? item.updated ?? now) < (source.since ?? source.success)) return '历史补录'
  return '新发现'
}

// Each source's version writes and its coverage checkpoint share a transaction.
// A -> B -> A is a new revision. A repeated run against A is a no-op.
export function ingest(db,topic,source,items,now,{manual=false}={}) {
  const counts = {added:0, revised:0, related:0, ignored:0, alerts:0, analyze:false}
  for (const raw of items) {
    const {retained, ...item} = raw
    item.url = cleanUrl(item.url)
    if (!item.key || !item.title || !Array.isArray(item.quotes) || !item.quotes.length ||
        (!lead(item.scope) && !item.quotes.some(q => q.text?.trim()))) throw new Error('解析结果缺少原件或摘录')
    const restricted = !!source.authorized || (manual && item.scope !== 'link')
    const previous = db.get('SELECT * FROM versions WHERE sid=? AND itemKey=? AND current=1',source.id,item.key)
    const search = [item.title,...item.quotes.map(q=>q.text)].join('\n')
    if (!previous && !manual && topic.exclude && matches(search,topic.exclude)) { counts.ignored++; continue }
    const fingerprint = hash([item.url,item.title,item.author,item.origin,item.digest,item.quotes,item.scope,restricted])
    if (previous?.fingerprint === fingerprint) continue
    const identity = eventIdentity(item, restricted ? source.id : 'public')
    const related = !previous && db.get('SELECT id FROM events WHERE tid=? AND identity=?',topic.id,identity)
    const stamp = item.published ?? item.updated ?? now
    const eid = previous?.eid ?? related?.id ?? db.run(
      'INSERT INTO events(tid,identity,first,last,stamp) VALUES(?,?,?,?,?)',topic.id,identity,now,now,stamp).lastInsertRowid
    // Seeing a repost first does not consume the first direct source's alert.
    const upgrade = related && !item.origin && !lead(item.scope) && !db.get('SELECT 1 FROM versions WHERE eid=? AND rank=2 LIMIT 1',eid)
    const reason = classify(previous,upgrade?null:related,raw,now,source,restricted)
    const secondary = (!!related && !upgrade) || reason === '定位更新' || (!!previous && !!item.origin)
    const important = !secondary && !lead(item.scope) && !item.origin && !restricted && !manual
    const alert = important && ['新发现','引文有变','原件修订'].includes(reason) && matches(search,topic.notify)
    if (previous) db.run('UPDATE versions SET current=0 WHERE id=?',previous.id)
    const rank = item.origin ? 0 : lead(item.scope) ? 1 : 2
    db.run(`INSERT INTO versions(eid,sid,itemKey,captured,fingerprint,data,restricted,previous,reason,unread,alert,rank)
            VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`,eid,source.id,item.key,now,fingerprint,JSON.stringify(item),+restricted,
            previous?.id ?? null,reason,+!secondary,+alert,rank)
    if (!secondary) db.run('UPDATE events SET last=?,stamp=? WHERE id=?',now,stamp,eid)
    if (secondary) counts.related++
    else if (previous) counts.revised++
    else counts.added++
    if (alert) counts.alerts++
    counts.analyze ||= important
  }
  if (counts.analyze && (topic.auto || topic.lastAnalysis)) db.run('UPDATE topics SET pending=1 WHERE id=?',topic.id)
  return counts
}

function status(v) {
  if (!v.current) return '历史版本，原件可能已改变'
  if (v.restricted && v.kind === 'github' && !v.authorized) return '授权已撤销，仅保留历史记录'
  if (v.disabled && automatic(v.kind)) return '已停用，仅保留历史记录'
  if (revoked.has(v.invalid) && !['manual','frame','transcript','subtitle'].includes(JSON.parse(v.data).scope)) {
    return ({missing:'原件已失效',restricted:'读取受限，需复核',parse:'无法重新定位，需复核'})[v.invalid]
  }
  return ''
}

function cite(v, item, index = 0) {
  const quote = item.quotes[index]
  if (!quote) return null
  const invalid = status(v)
  const location = locate(item,quote)
  return {
    id:`${v.id}.${index}`, event:v.eid, source:v.sid, sourceTitle:v.sourceTitle,
    title:item.title, url:item.url, medium:item.medium, scope:item.scope,
    author:item.author, published:item.published, updated:item.updated, captured:v.captured,
    version:v.id, reason:v.reason, origin:item.origin, quote, ...location, invalid,
    private:!!v.restricted, clue:lead(item.scope) || !!item.origin,
  }
}

export function resolveLine(db,tid,line) {
  const refs = line.ids.map((id,position) => {
    const [version,index] = id.split('.').map(Number)
    const v = db.get(`${fromVersions} WHERE v.id=? AND s.tid=?`,version,tid)
    const ref=v && cite(v,JSON.parse(v.data),index)
    if (ref && line.highlights?.[position]) ref.highlight=line.highlights[position]
    return ref
  }).filter(Boolean)
  return {text:line.text,refs,stale:refs.length !== line.ids.length || refs.some(r=>r.invalid)}
}

function versions(db,tid,event,tool,current=true,limit=100,offset=0) {
  return db.all(`${fromVersions} WHERE s.tid=? AND v.eid=? ${tool ? `AND ${publicOnly}` : ''}
    ${current ? 'AND v.current=1 ORDER BY v.rank DESC, s.priority DESC, v.id DESC' : 'ORDER BY v.id DESC'} LIMIT ? OFFSET ?`,
    tid,event,limit,offset)
}

export function evidence(db,tid,{event,offset=0,version},tool) {
  const rows = versions(db,tid,event,tool,false,tool?6:26,offset)
  if (!rows.length) throw new Error('未找到可查看的证据')
  const more = rows.length > (tool?5:25)
  if (more) rows.pop()
  const nextOffset=offset+rows.length
  if (version!=null && !offset && !tool && !rows.some(v=>v.id===version)) {
    const target=db.get(`${fromVersions} WHERE s.tid=? AND v.eid=? AND v.id=?`,tid,event,version)
    if (!target) throw new Error('找不到这条引用对应的原件版本')
    rows.unshift(target)
  }
  return {event,more,nextOffset,versions:rows.map(v=>{
    const item = JSON.parse(v.data)
    return {id:v.id,current:!!v.current, sourceUrl:v.sourceUrl,kind:v.kind,method:v.restricted && v.kind==='github'?'GitHub 授权读取':v.kind,
      previous:v.previous,refs:item.quotes.map((_,i)=>cite(v,item,i))}
  })}
}

const hasUnread = `EXISTS(SELECT 1 FROM versions u WHERE u.eid=e.id AND u.unread=1)`
const hasAlert = `EXISTS(SELECT 1 FROM versions a WHERE a.eid=e.id AND a.alert=1 AND a.unread=1)`

export function browse(db,tid,args={},tool=false) {
  const {source,medium,filter,query,offset=0,from,until,events} = args
  const params=[tid], where=['e.tid=?']
  const match = ['v.eid=e.id','v.current=1']
  if (tool) match.push(publicOnly)
  if (source) { match.push('v.sid=?'); params.push(source) }
  if (medium) { match.push("json_extract(v.data,'$.medium')=?"); params.push(medium) }
  if (query) {
    match.push(`(instr(lower(json_extract(v.data,'$.title')),lower(?))>0 OR instr(lower(json_extract(v.data,'$.author')),lower(?))>0
      OR EXISTS(SELECT 1 FROM json_each(v.data,'$.quotes') q WHERE instr(lower(json_extract(q.value,'$.text')),lower(?))>0
        OR instr(lower(json_extract(q.value,'$.section')),lower(?))>0))`)
    params.push(query,query,query,query)
  }
  if (filter==='leads') match.push('v.rank<2')
  if (filter==='confirmed') match.push(`v.rank=2 AND s.invalid IS NULL AND s.disabled=0 AND NOT(v.restricted=1 AND s.kind='github' AND s.authorized=0)`)
  const matching=`FROM versions v JOIN sources s ON s.id=v.sid WHERE ${match.join(' AND ')}`
  const selectionArgs=params.slice(1)
  where.push(`EXISTS(SELECT 1 ${matching})`)
  if (filter==='unread') where.push(hasUnread)
  if (filter==='alerts') where.push(hasAlert)
  if (filter==='later') where.push('e.later=1')
  if (filter==='star') where.push('e.star=1')
  if (from) { where.push('e.last>=?'); params.push(from) }
  if (until) { where.push('e.last<?'); params.push(until) }
  if (events?.length) { where.push('e.id IN (SELECT value FROM json_each(?))'); params.push(JSON.stringify(events)) }
  const clause = `FROM events e WHERE ${where.join(' AND ')}`
  const total = db.get(`SELECT count(*) n ${clause}`,...params).n
  const limit = args.take || (tool ? 8 : 24)
  // Show the version which actually matched the selected source or quote.
  // A repost may have a different passage than the preferred original.
  const selection=`(SELECT v.id ${matching} ORDER BY v.rank DESC, s.priority DESC, v.id DESC LIMIT 1)`
  const rows = db.all(`SELECT e.*,${hasUnread} unread,${hasAlert} alert,${selection} selected ${clause}
    ORDER BY ${args.sort==='time' ? 'e.stamp DESC' : 'e.last DESC,e.stamp DESC'},e.id DESC LIMIT ? OFFSET ?`,...selectionArgs,...params,limit,offset)
  const records = rows.map(row => {
    const list=versions(db,tid,row.id,tool)
    // Keep the historical original visible when it disappears. A repost may not silently replace it.
    const v = list.find(v=>v.id===row.selected) ?? db.get(`${fromVersions} WHERE v.id=? AND s.tid=? ${tool?`AND ${publicOnly}`:''}`,row.selected,tid)
    if (!list.includes(v)) list.push(v)
    const item = JSON.parse(v.data)
    const at = query ? Math.max(0,item.quotes.findIndex(q=>[q.text,q.section].some(s=>s?.toLowerCase().includes(query.toLowerCase())))) : 0
    const ref = cite(v,item,at)
    const prev = v.previous && db.get(`${fromVersions} WHERE v.id=? ${tool?`AND ${publicOnly}`:''}`,v.previous)
    let before
    if (prev) {
      const old=JSON.parse(prev.data)
      const oldIndex=old.quotes.findIndex(q=>!item.quotes.some(n=>n.text===q.text))
      const newIndex=item.quotes.findIndex(q=>!old.quotes.some(n=>n.text===q.text))
      before=cite(prev,old,Math.max(0,oldIndex))
      if (!query && newIndex>=0) Object.assign(ref,cite(v,item,newIndex))
    }
    return {id:row.id,first:row.first,last:row.last,stamp:row.stamp,star:!!row.star,later:!!row.later,
      unread:!!row.unread,alert:!!row.alert,ref,before,count:list.reduce((n,r)=>n+JSON.parse(r.data).quotes.length,0),
      copies:list.filter(r=>r.rank===0).length,origins:new Set(list.filter(r=>r.rank===2&&!status(r)).map(r=>JSON.parse(r.data).url)).size,
      ...(args.study&&!tool && {passages:item.quotes.map((_,i)=>cite(v,item,i))})}
  })
  return {records,total,offset,more:offset+records.length<total}
}

export function overview(db,tid) {
  return db.get(`SELECT count(*) total,coalesce(sum(${hasUnread}),0) unread,coalesce(sum(${hasAlert}),0) alerts,
    coalesce(sum(later),0) later,max(e.last) latest FROM events e WHERE e.tid=?`,tid)
}

// Rank literal matches locally first. Stored/private transcripts never enter model input.
export function selectQuotes(db,tid,question,{events,external=false,source,from,until}={}) {
  const parts = [...new Intl.Segmenter('zh',{granularity:'word'}).segment(question.toLowerCase())]
    .filter(p=>p.isWordLike && p.segment.length>=2).slice(0,32).map(p=>p.segment)
  const selected = new Map(), candidates=[]
  const clauses=['s.tid=?','v.current=1','s.disabled=0','v.rank=2'], args=[tid]
  if (external) clauses.push(publicOnly)
  if (events?.length) { clauses.push('v.eid IN (SELECT value FROM json_each(?))'); args.push(JSON.stringify(events)) }
  if (source) { clauses.push('v.sid=?'); args.push(source) }
  if (from) { clauses.push('v.captured>=?'); args.push(from) }
  if (until) { clauses.push('v.captured<?'); args.push(until) }
  const recent=db.all(`${fromVersions} WHERE ${clauses.join(' AND ')} ORDER BY v.captured DESC,v.id DESC LIMIT 500`,...args)
  for (const v of recent) {
    if (status(v)) continue
    const item=JSON.parse(v.data)
    for (const [index,q] of item.quotes.entries()) {
      if (!q.text) continue
      const value=(q.text + ' ' + (q.section||'')).toLowerCase()
      const score=parts.filter(p=>value.includes(p)).length*4 + v.priority + (index===0?1:0)
      candidates.push({score,v,item,index})
    }
  }
  let size=0
  for (const {v,item,index} of candidates.sort((a,b)=>b.score-a.score)) {
    const ref=cite(v,item,index)
    const key=hash([item.url,ref.quote.text])
    if (selected.has(key)) continue
    size+=ref.quote.text.length + item.title.length
    if (size>32_000) break
    selected.set(key,ref)
    if (selected.size>=(external?32:8)) break
  }
  return [...selected.values()]
}

export function compact(ref) {
  return {id:ref.id,event:ref.event,title:ref.title,excerpt:clip(ref.quote.text||'',450),scope:ref.scope,
    original:ref.href,position:ref.label,hint:ref.hint,author:ref.author,published:ref.published,updated:ref.updated,
    captured:ref.captured,invalid:ref.invalid,clue:ref.clue,origin:ref.origin}
}
