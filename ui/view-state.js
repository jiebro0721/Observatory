// Keep view filters local. Only the choice of grid/list is a saved preference.
export function projectList(projects,{query='',filter='all',group=''}={}){
  const active=projects.filter(p=>!p.archived)
  const archive=projects.filter(p=>p.archived)
  const source=filter==='archived'?archive:active
  const groups=[...new Set(source.map(p=>p.group).filter(Boolean))].sort((a,b)=>a.localeCompare(b))
  const selectedGroup=groups.includes(group)?group:''
  const needle=query.trim().toLowerCase()
  const shown=source.filter(p=>(filter!=='unread'||p.unread)&&(filter!=='pinned'||p.pinned)&&
    (!selectedGroup||selectedGroup===p.group)&&(!needle||[p.title,p.code,p.group,p.goal,p.latest].join(' ').toLowerCase().includes(needle)))
  const empty=shown.length?'':needle||selectedGroup?'search':filter==='archived'?'archive':!active.length?'start':filter
  return {shown,groups,selectedGroup,empty,activeCount:active.length,archiveCount:archive.length,
    unreadCount:active.filter(p=>p.unread).length,pinnedCount:active.filter(p=>p.pinned).length}
}

export function briefStatus(item){
  if(item.archived)return '已归档'
  if(item.status==='running')return '收集中'
  if(item.status==='failed')return '未完成'
  if(item.scheduled)return '自动跟进'
  if(item.status==='completed')return '已完成'
  if(item.status==='cancelled')return '已停止'
  return item.origin==='home'&&!item.count?'待开始':'手动'
}

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const editable=['title','text','author','url','channel','date','image']
const settings=['title','group','goal','instructions','limits','allowed']
export function changesBetween(base,latest,payload){
  if(payload.action==='settings')return settings.filter(key=>!same(base[key],latest[key]))
  if(payload.action==='record'&&payload.item.id){
    const before=base.records.find(x=>x.id===payload.item.id),after=latest.records.find(x=>x.id===payload.item.id)
    return editable.filter(key=>!same(before?.[key],after?.[key]))
  }
  return []
}

// A save can span a poll, a second editor or an agent's collection batch.
// Only replay a write if its exact inputs are still current. Never retry a
// toggle against a new state or transfer a draft to a different project.
export function canMerge(base,latest,payload){
  if(!base||!latest||latest.id!==base.id||latest.archived)return false
  if(payload.action==='record'&&payload.item.id&&(!base.records.some(x=>x.id===payload.item.id)||!latest.records.some(x=>x.id===payload.item.id)))return false
  if(payload.action==='record'||payload.action==='settings')return !changesBetween(base,latest,payload).length
  if(payload.action==='read'||payload.action==='star'){
    const prev=base.records.find(r=>r.id===payload.record),now=latest.records.find(r=>r.id===payload.record)
    if(!prev||!now)return false
    return payload.action==='star'?!!prev.star===!!now.star:prev.updated===now.updated
  }
  return ['layout','widget.add'].includes(payload.action)&&same(base.layout,latest.layout)
}

// Session storage is scoped to one desktop window. Never send the draft to
// the host or the agent before Save. A stale base drives the note diff UI.
export function draftKey(sessionId,project){
  return `obv.v1.${sessionId?'side.'+encodeURIComponent(sessionId):'main'}.${project||'goal'}`
}
export function loadDrafts(storage,key){
  try{
    const data=JSON.parse(storage?.getItem(key)||'{}')
    return Object.fromEntries(Object.entries(data).filter(([id,d])=>/^[a-f0-9]{32}$/.test(id)&&d&&
      typeof d.base==='string'&&d.base.length<=20000&&typeof d.value==='string'&&d.value.length<=20000&&Number.isSafeInteger(d.revision)&&d.revision>=1))
  }catch{return {}}
}
export function storeDrafts(storage,key,drafts){
  try{
    if(Object.keys(drafts).length)storage.setItem(key,JSON.stringify(drafts))
    else storage.removeItem(key)
    return true
  }catch{return false}
}
