import { builtinSources, sourceKey, sourceRows } from '../server/source-list.js'
import { recordLink } from './record-view.js'

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b)

// Switching a built-in on copies its defaults into a higher layer. Only the
// matching original text at that exact source may be used as a locale key.
export function sourceText(row,key,t) {
  const preset=builtinSources.find(item=>item.url===row.url)
  return row[key]&&preset?.[key]===row[key]?t(row[key]):row[key]
}

// Keep the display-only origin, fallback and QR flags out of both write paths.
export function sourceEntry({url='',name='',description='',enabled=true}={}) {
  return {url:url.trim(),name:name.trim(),description:description.trim(),enabled}
}

export function sourceLayer(library,project) {
  const policy=project?.sourcePolicy
  const entries=(project?policy?.entries:library?.sources)??[]
  return {inherit:policy?.inherit!==false,mode:policy?.mode??'prefer',entries:entries.map(sourceEntry)}
}

export function sourceOverview(library={},project) {
  const rows=sourceRows(library,project)
  const enabled=rows.filter(row=>row.enabled)
  const eligible=enabled.filter(row=>!row.referenceOnly).length
  const mode=project?.sourcePolicy?.mode??'prefer'
  const problem=mode==='only'&&!eligible?(enabled.length?'二维码仅供核验。请另加已核实的微信文章直链或其他可收录网址。':'请先启用至少一个可收录网址，或改用「优先参考」。'):''
  return {rows,enabled,eligible,mode,problem,inherit:project?.sourcePolicy?.inherit!==false}
}

// A source name is a suggestion, not an automatic channel assignment. Keep
// stored names (including the case of Latin names) stable across locales.
export function sourceNames(library,project) {
  return [...new Set(sourceOverview(library,project).enabled.map(row=>row.name).filter(Boolean))]
}

export const modeName=mode=>mode==='only'?'只收指定信源':'优先参考'
export function runSources(run,t) {
  const policy=run.sourcePolicy
  if(!policy&&!run.budget&&run.outOfScope==null)return ''
  const count=policy?.count??policy?.entries?.length??0
  return `${t(modeName(policy?.mode))} · ${t('当轮启用信源')} ${count} · ${t('范围外拦截')} ${run.outOfScope??0}`
}

// The dialog holds a snapshot of just the two layers, never project contents.
// Re-reading a stale revision must not attach an old draft to a new baseline.
export function sourceSnapshot(library,project) {
  return {id:project?.id,global:sourceLayer(library),local:project&&sourceLayer(library,project)}
}

export function sourcePreview(snapshot,layer=snapshot.local??snapshot.global) {
  return snapshot.local?sourceOverview({sources:snapshot.global.entries},{sourcePolicy:layer}):sourceOverview({sources:layer.entries})
}

export function sourcePayload(library,project,layer) {
  const entries=layer.entries.map(sourceEntry)
  return project?{action:'settings',libraryRevision:library.revision,sourcePolicy:{inherit:layer.inherit,mode:layer.mode,entries}}:
    {action:'sources.save',sources:entries}
}

// A blank stored name displays as a hostname. Never copy that projection back
// into the form: edits to the URL must also update its default display name.
export function editSource(snapshot,layer,row) {
  if(!row)return {item:sourceEntry()}
  const own=row.scope===(snapshot.local?'project':'global')
  const raw=row.scope!=='builtin'?(own?layer:snapshot.global).entries.find(entry=>entry.url===row.url):undefined
  const item={...sourceEntry(raw??row),enabled:row.enabled}
  return {original:item,item,fixed:!own||!!row.base}
}

export function toggleSources(snapshot,layer,rows,enabled) {
  const targets=rows.filter(row=>row.enabled!==enabled)
  if(!targets.length)return layer
  const changes=new Map(targets.map(row=>[sourceKey(row.url),{...editSource(snapshot,layer,row).item,enabled}]))
  const retained=layer.entries.map(item=>{
    const key=sourceKey(item.url),next=changes.get(key)
    changes.delete(key)
    return next??item
  })
  if(retained.length+changes.size>40)return null
  return {...layer,entries:[...changes.values(),...retained]}
}

// Inherited entries are copied only on an explicit change. Removing that copy
// restores the actual parent row, including a disabled parent or disabled inheritance.
export function replaceSource(layer,previous,next) {
  const key=previous&&sourceKey(previous.url)
  const entries=layer.entries.slice()
  const index=previous?entries.findIndex(item=>sourceKey(item.url)===key):-1
  if(next)entries.splice(index<0?0:index,index<0?0:1,sourceEntry(next))
  else if(index>=0)entries.splice(index,1)
  return {...layer,entries}
}

export function entryProblem(entry,previous,rows) {
  const {url}=sourceEntry(entry)
  if(!recordLink(url)||url.length>2048)return '请填写完整的 HTTP 或 HTTPS 公开网址，不要包含登录信息。'
  const key=sourceKey(url)
  if(key!==sourceKey(previous?.url??'')&&rows.some(row=>sourceKey(row.url)===key))return '此网址已在列表中，请编辑对应信源。'
  return ''
}

// “Save” includes an open editor without requiring a separate “Done” click.
// A re-read can refresh unrelated data, but a changed source layer needs an
// explicit user decision before any other write.
export function sourceChanges({base,current,layer,overview,editor,readOnly,busy}) {
  const stale=!same(base,current)
  const changed=!!editor&&!same(editor.item,sourceEntry(editor.original))
  const issue=editor&&entryProblem(editor.item,editor.original,overview.rows)
  const next=changed&&!issue?replaceSource(layer,editor.original,editor.item):layer
  const preview=next===layer?overview:sourcePreview(base,next)
  const modified=changed||!same(layer,base.local??base.global)
  const blocked=!!(busy||readOnly||stale)
  const canSave=modified&&!blocked&&!issue&&!preview.problem&&next.entries.length<=40
  return {stale,issue,next,preview,modified,blocked,canSave}
}
