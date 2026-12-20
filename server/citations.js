import { createHash, randomBytes } from 'node:crypto'
import { imageRef } from './attachment-ref.js'
import { sourceValue } from './attachments.js'

// Keep only a locator and a content digest until the owner sends the quote.
// A restart, a new binding, deletion or a changed excerpt invalidates the chip.
const pending = new WeakMap()
const fields = ['title','channel','url','author','date','image','text','tags','data','table','file']
const invalid = '引用已过期或资料已变化，请重新选择资料'
const valid = ok=>{ if(!ok)throw new Error(invalid) }
const digest = obj=>createHash('sha256').update(JSON.stringify(obj)).digest('hex')

function locate(p, ref) {
  // A stale sidebar locator may name a different node with the same ID. It
  // cannot authorize access via either the shared graph or the recovery copy.
  valid(ref && typeof ref==='object' && !ref.side && (!ref.project || ref.project===p.id))
  const r=p.records.find(x=>x.id===ref.recordId)
  valid(r && ref.version===(r.version||1))
  const w=p.layout.widgets.find(x=>x.id===ref.widgetId)
  valid(w ? (!w.recordIds||w.recordIds.includes(r.id)) && !w.excluded?.includes(r.id) : ref.widgetId==='library')
  const loc={project:p.id,widgetId:ref.widgetId,recordId:r.id,version:ref.version}
  if(ref.nodeId!=null){
    valid(w && ['timeline','path'].includes(w.component?.kind||w.type) && typeof ref.nodeId==='string')
    const graph=w.path
    valid(graph ? graph.nodes.some(n=>n.id===ref.nodeId&&n.recordIds?.includes(r.id)) :
      ref.nodeId===`tl-${r.id}` && (w.type!=='path'||w.recordIds?.includes(r.id)))
    loc.nodeId=ref.nodeId
  }
  let value, caption=w?.title||'资料库'
  if(ref.field!=null){
    valid(typeof ref.field==='string')
    loc.field=ref.field
    const custom=p.fields?.find(f=>'values.'+f.id===ref.field)
    if(custom){
      valid(r.values && Object.hasOwn(r.values,custom.id))
      value=r.values[custom.id]
      caption+=' · '+custom.name
    }else{
      valid(fields.includes(ref.field) && Object.hasOwn(r,ref.field))
      value=r[ref.field]
      caption+=' · '+ref.field
    }
  }else{
    value=Object.fromEntries([...fields,'values','type'].filter(k=>Object.hasOwn(r,k)).map(k=>[k,r[k]]))
    if(typeof r.explanation==='string'&&r.explanation){
      value.explanation=r.explanation
      value.explanationStale=r.explanationStale===true
    }
  }
  if(ref.start!=null||ref.end!=null){
    valid(['text','title'].includes(ref.field)&&typeof value==='string'&&Number.isInteger(ref.start)&&Number.isInteger(ref.end)
      &&ref.start>=0&&ref.start<ref.end&&ref.end<=value.length)
    loc.start=ref.start;loc.end=ref.end
    value=value.slice(loc.start,loc.end)
  }
  valid(value!==undefined)
  return {loc,value,summary:{label:caption.slice(0,60),title:r.title,detail:`${p.code} · v${loc.version}${loc.nodeId?' · '+loc.nodeId:''}`,
    body:(typeof value==='string'&&!value.startsWith('data:')&&!imageRef(value)?value:r.title).replace(/\s+/g,' ').slice(0,80)}}
}

export function revokeCitations(desk,sid){
  const store=pending.get(desk)
  if(store)for(const [token,item] of store)if(item.sid===sid)store.delete(token)
}
export function revokeDeleted(desk,project,ids){
  const store=pending.get(desk), invalidated=new Set(ids)
  if(store)for(const [key,{loc}] of store)if(loc.project===project&&invalidated.has(loc.recordId))store.delete(key)
}

export function validateCitations(p,refs){
  valid(p&&!p.archived)
  if(!Array.isArray(refs)||!refs.length||refs.length>100)throw new Error('一次请选择 1 至 100 个引用')
  return refs.map(ref=>locate(p,ref))
}
export function issueCitations(desk,{sessionId:sid,project,refs}){
  const p=desk.current(sid)
  valid(p && !p.archived && p.id===project && p.routine?.sessionId!==sid)
  const quotes=validateCitations(p,refs)
  const now=desk.now(),store=pending.get(desk)??new Map()
  pending.set(desk,store)
  for(const [key,item] of store)if(item.expires<=now)store.delete(key)
  while(store.size+quotes.length>1000)store.delete(store.keys().next().value)
  return quotes.map(({loc,value,summary})=>{
    const token=randomBytes(32).toString('hex')
    store.set(token,{sid,expires:now+60*60*1000,loc,hash:digest(value)})
    return {text:`[ob-ref:${token}]`,summary}
  })
}

export function consumeCitations(desk,sid,message){
  if(message?.role!=='user'||message.source?.kind!=='user')return []
  const content=message.content
  const body=typeof content==='string'?content:Array.isArray(content)?content.filter(x=>x.type==='text').map(x=>x.text).join('\n'):''
  if(!body.includes('[ob-ref:'))return []
  const store=pending.get(desk)
  const matches=[...body.matchAll(/>\s*\[ob-ref:([0-9a-f]{64})\]/g)]
  const failure=[{error:invalid}]
  if(!store||matches.length!==body.split('[ob-ref:').length-1||matches.length>100)return failure
  const items=matches.map(([,token])=>{
    const item=store.get(token)
    if(item?.sid!==sid)return null
    store.delete(token)
    return item
  })
  try{
    const p=desk.current(sid)
    valid(p&&!p.archived&&p.routine?.sessionId!==sid)
    return items.map(item=>{
      valid(item&&item.expires>desk.now()&&item.loc.project===p.id)
      const {loc,value}=locate(p,item.loc)
      valid(item.hash===digest(value))
      return {...loc,value:sourceValue(desk.catalog,p.id,value,loc.field)}
    })
  }catch{return failure}
}
