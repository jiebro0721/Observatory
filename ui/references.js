// A selection describes one occurrence. Bulk writes collapse it to sources.
export const referenceKey=r=>JSON.stringify([r.project,r.widgetId,r.recordId,r.nodeId,r.field,r.start,r.end,r.version,!!r.side])
const positionKey=r=>referenceKey({...r,version:undefined})
const labels={title:'标题',text:'摘要',image:'图片',author:'作者',url:'原件',date:'日期',channel:'渠道',tags:'标签',data:'结构化数据',table:'表格',file:'本地文档'}
// A row can be selected as a whole and have several precise excerpts. Keep the
// two independent so Shift and marquee selection never broaden an excerpt.
export function selectedRows(refs,widgetId){
  const picked=new Set(),precise=new Map()
  for(const ref of refs){
    if(ref.widgetId!==widgetId)continue
    if(!ref.field)picked.add(ref.recordId)
    else if(!ref.nodeId){
      if(!precise.has(ref.recordId))precise.set(ref.recordId,[])
      precise.get(ref.recordId).push(ref)
    }
  }
  return {picked,quotes:row=>precise.get(row.recordId)||[row]}
}
export function rowReferences(refs,row){
  return selectedRows(refs,row.widgetId).quotes(row)
}

const recordIndex=project=>new Map((project?.records||[]).map(r=>[r.id,r]))
const countProblem=refs=>!refs?.length||refs.length>100?'一次请选择 1 至 100 个引用':''
const expired='引用已过期或资料已变化，请重新选择资料'

// One project snapshot per batch. Build large bindings and graph lookups only
// for widgets referenced by that batch. Do not retain them across revisions.
export function referenceIndex(project){
  const records=recordIndex(project)
  const widgets=new Map((project?.layout?.widgets||[]).map(w=>[w.id,w]))
  const fields=new Map((project?.fields||[]).map(f=>['values.'+f.id,f]))
  const bindings=new Map(),paths=new Map()
  function includes(ids,id){
    if(!ids)return false
    if(!bindings.has(ids))bindings.set(ids,new Set(ids))
    return bindings.get(ids).has(id)
  }
  function nodeAt(graph,id){
    if(!graph)return
    if(!paths.has(graph))paths.set(graph,new Map(graph.nodes.map((n,i)=>[n.id,{number:i+1,ids:n.recordIds}])))
    return paths.get(graph).get(id)
  }
  function issue(ref){
    if(!ref||ref.side)return expired
    const r=records.get(ref.recordId)
    if(!r||(ref.project&&ref.project!==project.id)||ref.version!==(r.version||1))return '部分引用版本已变化，请重新选择后再带入对话。'
    if(ref.field!=null){
      const field=fields.get(ref.field)
      if(field?!Object.hasOwn(r.values||{},field.id):!Object.hasOwn(labels,ref.field)||!Object.hasOwn(r,ref.field))return expired
    }
    if((ref.start!=null||ref.end!=null)&&(!['text','title'].includes(ref.field)||typeof r[ref.field]!=='string'||!Number.isInteger(ref.start)||!Number.isInteger(ref.end)||ref.start<0||ref.start>=ref.end||ref.end>r[ref.field].length))return expired
    if(ref.widgetId!=='library'){
      const w=widgets.get(ref.widgetId)
      if(!w||(w.recordIds&&!includes(w.recordIds,r.id))||includes(w.excluded,r.id))return expired
      if(ref.nodeId){
        const graph=w.path
        if(!['timeline','path'].includes(w.component?.kind||w.type)||
          !(graph?includes(nodeAt(graph,ref.nodeId)?.ids,r.id):ref.nodeId===`tl-${r.id}`&&(w.type!=='path'||includes(w.recordIds,r.id))))return expired
      }
    }
    return ''
  }
  function info(ref,t){
    const r=records.get(ref.recordId),problem=issue(ref)
    if(problem)return {title:r?.title||t('已移除'),source:t(problem),invalid:true}
    const widget=widgets.get(ref.widgetId)
    const node=ref.nodeId&&nodeAt(widget?.path,ref.nodeId)
    const field=fields.get(ref.field)?.name||t(labels[ref.field]||'整条资料')
    const source=[widget?.title||t('资料库'),ref.nodeId&&(node?`${t('节点')} ${node.number}`:t('节点')),field,ref.start!=null&&t('文字片段')].filter(Boolean).join(' · ')
    return {title:r.title,source,excerpt:ref.start!=null?r[ref.field].slice(ref.start,ref.end):''}
  }
  return {records,issue,info}
}
export function referenceInfo(project,ref,t){
  return referenceIndex(project).info(ref,t)
}
export function referenceProblem(project,refs){
  const count=countProblem(refs)
  if(count)return count
  const {issue}=referenceIndex(project)
  for(const ref of refs){
    const problem=issue(ref)
    if(problem)return problem
  }
  return ''
}
// The chat count limit does not invalidate a selection for bulk operations.
export function checkSelection(project,refs){
  const {records,issue,info}=referenceIndex(project)
  const ids=new Set(),valid=[]
  let problem=countProblem(refs)
  for(const ref of refs){
    ids.add(ref.recordId)
    const error=issue(ref)
    if(!error)valid.push(ref)
    else problem ||= error
  }
  return {records,info,valid,problem,ids:[...ids]}
}
export function reference(p,ref,records){
  const record=records?records.get(ref.recordId):p.records.find(x=>x.id===ref.recordId)
  if(!record||ref.project&&ref.project!==p.id)return null
  return {...ref,project:p.id,version:ref.version??record.version??1,widgetId:ref.widgetId||'library'}
}
export function selectReferences(p,previous,items,{append=false,toggle=false}={}){
  const next=new Map(append?previous.map(x=>[positionKey(x),x]):[])
  const records=items.length>1?recordIndex(p):null
  for(const item of items){
    const ref=reference(p,item,records)
    if(!ref)continue
    const key=positionKey(ref)
    if(toggle&&next.has(key))next.delete(key)
    else if(!next.has(key))next.set(key,ref)
  }
  return Array.from(next.values())
}
export const recordIds=refs=>Array.from(new Set(refs.map(x=>x.recordId)))
export { widgetRecords } from '../server/projection.js'
