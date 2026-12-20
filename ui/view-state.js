import { referenceIndex } from './references.js'

// Keep view filters local. Only the choice of grid/list is a saved preference.
export function projectList(projects,{query='',filter='all',group=''}={}){
  const active=projects.filter(p=>!p.archived)
  const archive=projects.filter(p=>p.archived)
  const source=filter==='archived'?archive:active
  const groups=[...new Set(source.map(p=>p.group).filter(Boolean))].sort((a,b)=>a.localeCompare(b))
  const selectedGroup=groups.includes(group)?group:''
  const needle=query.trim().toLowerCase(),words=needle.split(/\s+/)
  const matches=p=>{
    const text=[p.title,p.code,p.group,p.goal,p.latest].join(' ').toLowerCase()
    return words.every(word=>text.includes(word))
  }
  const shown=source.filter(p=>(filter!=='unread'||p.unread)&&(filter!=='pinned'||p.pinned)&&
    (!selectedGroup||selectedGroup===p.group)&&(!needle||matches(p)))
  const empty=shown.length?'':needle||selectedGroup?'search':filter==='archived'?'archive':!active.length?'start':filter
  return {shown,groups,selectedGroup,empty,activeCount:active.length,archiveCount:archive.length,
    archiveMatches:needle&&!shown.length&&filter!=='archived'?archive.filter(matches).length:0,
    unreadCount:active.filter(p=>p.unread).length,pinnedCount:active.filter(p=>p.pinned).length}
}

// Only known Host notices are locale keys, never a user's prompt or a model's summary.
export const runSummary=(run,t)=>run.interrupted||run.systemSummary?t(run.summary):run.summary

export function briefStatus(item){
  if(item.archived)return '已归档'
  if(item.status==='running')return item.task&&item.task!=='search'?'任务进行中':'收集中'
  if(item.status==='failed')return '未完成'
  if(item.scheduled)return '自动跟进'
  if(item.status==='completed')return '已完成'
  if(item.status==='cancelled')return '已停止'
  return item.origin==='home'&&!item.count?'待开始':'手动'
}

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)
const editable=['title','text','author','url','channel','date','image','type','values','tags','data','file','table']
const settings=['title','group','goal','instructions','limits','allowed','allowAgentComponents','budget']
export function changesBetween(base,latest,payload){
  if(payload.action==='settings'){
    // Source preferences are a separate partial settings write. Never replay an
    // old source list over another window's new policy, or vice versa.
    const fields=payload.sourcePolicy?['sourcePolicy',...settings.filter(key=>Object.hasOwn(payload,key))]:settings
    return fields.filter(key=>!same(base[key],latest[key]))
  }
  if(['record','materials.save'].includes(payload.action)&&payload.item.id){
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
  const edit=['record','materials.save'].includes(payload.action)
  if(edit&&payload.item.id&&(!base.records.some(x=>x.id===payload.item.id)||!latest.records.some(x=>x.id===payload.item.id)))return false
  if(edit||payload.action==='settings')return !changesBetween(base,latest,payload).length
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

// Remember camera geometry and locators in the current window, never a copy of
// the underlying records, access flags, pending commands or quote tokens.
const keyOf=key=>`${key}.board`
const id=value=>typeof value==='string'&&/^[\w-]{1,128}$/.test(value)
function camera(value){
  if(!value||![value.x,value.y,value.zoom].every(Number.isFinite)||value.zoom<=0||value.zoom>4)return
  const {x,y,zoom}=value
  return {x,y,zoom,selected:Array.isArray(value.selected)?value.selected.filter(id).slice(0,32):[]}
}
// An empty session ID is a deliberate request for a new conversation. While
// changing destinations, a previous access response cannot authorize a send.
export function taskTarget(sessionId, initial, sessions){
  return sessionId??initial?.sid??sessions[0]??''
}
export const ordinarySession=(project,sid)=>sid&&project?.routine?.sessionId===sid?null:sid
export function taskAccess(sid,status){
  const mode=!sid?'off':status?.sid===sid?status.mode:'loading'
  return {mode,enabled:mode==='on',ready:mode==='on'||mode==='off'}
}

// A field, excerpt or node still identifies one whole record for this task.
// Validate each occurrence before collapsing it. The chat limit counts quotes,
// while the organize limit counts distinct records, including across widgets.
export function organizeSelection(project,refs=[]){
  if(!refs.length)return {items:[],skipped:0}
  const {records,issue}=referenceIndex(project)
  const selected=new Map()
  let skipped=0
  for(const ref of refs){
    const record=records.get(ref?.recordId)
    if(!record||record.deletedAt!=null||!id(record.id)||!Number.isSafeInteger(ref.version)||ref.version<1||
        !ref.widgetId||issue(ref)){
      skipped++
      continue
    }
    selected.set(record.id,ref.version)
  }
  // A different traversal of the same widgets must produce the same request.
  const items=[...selected.keys()].sort().map(id=>({id,version:selected.get(id)}))
  return {items,skipped}
}

export const organizeDefault='请为每条已选资料撰写简短说明，概括主旨和关键事实。'

// An RPC can fail after the command was queued. Keep the id for that exact
// submission until a receipt arrives, even when the user reopens the menu.
export function taskAttempt(attempts, project, task, sid, body, selection=[], id=()=>crypto.randomUUID()){
  const key=JSON.stringify([project,sid,task,body.trim().replace(/\r\n?/g,'\n'),selection])
  // Access switches are independently reconciled from the current binding.
  // Replaying a cached switch could return success for a superseded state.
  const track=task!=='on'&&task!=='off'
  const retry=track&&attempts.has(key)
  const requestId=retry?attempts.get(key):id()
  if(track)attempts.set(key,requestId)
  return {requestId,retry,clear(){attempts.delete(key)}}
}

export function taskSession(run, sessions, latest){
  const wanted=run?.sessionId??latest
  return sessions.includes(wanted)?wanted:null
}

// Catalog bindings are sorted by opaque id. Prefer the most recently used
// conversation, and include a new chat while its first receipt is pending.
export function taskSessions(sessions=[],runs=[],created){
  const known=new Set(sessions)
  const recent=runs.map(run=>run.sessionId).filter(id=>known.has(id))
  const pending=created&&!recent.includes(created)?[created]:[]
  return [...new Set([...pending,...recent,...sessions])]
}

export function taskBlock(task,body,allowed,selection){
  if(!task)return '先选择一项任务'
  if(selection?.length&&(task!=='organize'||selection.length>100))return '请选择有效的资料范围'
  if(task==='off')return ''
  if(task==='component'&&!allowed)return '请先在工程设置中允许创建组件'
  if(task!=='on'&&!body.trim()&&!selection?.length)return '请填写本次任务要求'
  if(body.includes('[ob-ref:'))return '引用只能随普通消息发送，本次没有提交工程任务。'
  return ''
}
function boardSettings(view){
  const {tab,canvas}=view
  const state={tab:tab==='materials'?'materials':'board'}
  const saved=camera(canvas)
  if(saved){
    state.canvas=saved
    for(const key of ['snap','grid','minimap'])if(typeof canvas[key]==='boolean')saved[key]=canvas[key]
  }
  return state
}
function locators(refs){
  const allowed=['widgetId','project','recordId','nodeId','version','field','start','end']
  return refs.filter(r=>id(r?.project)&&!r.side&&id(r.recordId)&&id(r.widgetId)&&Number.isSafeInteger(r.version))
    .map(r=>Object.fromEntries(allowed.filter(k=>['boolean','number','string'].includes(typeof r[k])).map(k=>[k,r[k]])))
}
export function rememberBoard(storage,key,view,refs){
  try{storage?.setItem(keyOf(key),JSON.stringify({...boardSettings(view),refs:locators(refs)}))}catch{}
}
export function recallBoard(storage,key,project){
  try{
    const state=JSON.parse(storage?.getItem(keyOf(key))||'{}')
    return {...boardSettings(state),refs:locators(state.refs??[]).filter(r=>r.project===project)}
  }catch{return {}}
}
