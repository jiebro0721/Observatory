// A selection describes one occurrence. Bulk writes collapse it to sources.
export const referenceKey=r=>JSON.stringify([r.project,r.widgetId,r.recordId,r.nodeId,r.field,r.start,r.end,r.version,!!r.side])
const positionKey=r=>referenceKey({...r,version:undefined})
const labels={title:'标题',text:'摘要',image:'图片',author:'作者',url:'原件',date:'日期',channel:'渠道',tags:'标签',data:'结构化数据',table:'表格',file:'本地文档'}
export function rowReferences(refs,row){
  const precise=refs.filter(x=>x.widgetId===row.widgetId&&x.recordId===row.recordId&&x.field&&!x.nodeId)
  return precise.length?precise:[row]
}

export function referenceInfo(project,ref,t){
  const r=project.records.find(x=>x.id===ref.recordId)
  const issue=referenceProblem(project,[ref])
  if(issue)return {title:r?.title||t('已移除'),source:t(issue),invalid:true}
  const widget=project.layout.widgets.find(x=>x.id===ref.widgetId)
  const graph=ref.side?widget?.side?.path??widget?.path:widget?.path
  const node=ref.nodeId?graph?.nodes.findIndex(n=>n.id===ref.nodeId):-1
  const field=project.fields?.find(x=>'values.'+x.id===ref.field)?.name||t(labels[ref.field]||'整条资料')
  const source=[widget?.title||t('资料库'),ref.side&&t('侧栏排版'),ref.nodeId&&(node>=0?`${t('节点')} ${node+1}`:t('节点')),field,ref.start!=null&&t('文字片段')].filter(Boolean).join(' · ')
  return {title:r.title,source,excerpt:ref.start!=null?r[ref.field].slice(ref.start,ref.end):''}
}
export function referenceProblem(project,refs){
  if(!refs?.length||refs.length>100)return '一次请选择 1 至 100 个引用'
  const records=new Map(project.records.map(r=>[r.id,r]))
  for(const ref of refs){
    const r=records.get(ref.recordId)
    if(!r||(ref.project&&ref.project!==project.id)||ref.version!==(r.version||1))return '部分引用版本已变化，请重新选择后再带入对话。'
    if(ref.field!=null){
      const field=project.fields?.find(x=>'values.'+x.id===ref.field)
      if(field?!Object.hasOwn(r.values||{},field.id):!Object.hasOwn(labels,ref.field)||!Object.hasOwn(r,ref.field))return '引用已过期或资料已变化，请重新选择资料'
    }
    if((ref.start!=null||ref.end!=null)&&(!['text','title'].includes(ref.field)||typeof r[ref.field]!=='string'||!Number.isInteger(ref.start)||!Number.isInteger(ref.end)||ref.start<0||ref.start>=ref.end||ref.end>r[ref.field].length))return '引用已过期或资料已变化，请重新选择资料'
    if(ref.widgetId!=='library'){
      const w=project.layout.widgets.find(w=>w.id===ref.widgetId)
      if(!w||(w.recordIds&&!w.recordIds.includes(r.id))||w.excluded?.includes(r.id))return '引用已过期或资料已变化，请重新选择资料'
      if(ref.nodeId){
        const graph=ref.side?w.side?.path??w.path:w.path
        if(ref.side&&!project.layout.sideIndependent||!['timeline','path'].includes(w.component?.kind||w.type)||
          !(graph?graph.nodes.some(n=>n.id===ref.nodeId&&n.recordIds?.includes(r.id)):ref.nodeId===`tl-${r.id}`&&(w.type!=='path'||w.recordIds?.includes(r.id))))return '引用已过期或资料已变化，请重新选择资料'
      }
    }
  }
  return ''
}
export function reference(p,ref){
  const record=p.records.find(x=>x.id===ref.recordId)
  if(!record||ref.project&&ref.project!==p.id)return null
  return {...ref,project:p.id,version:ref.version??record.version??1,widgetId:ref.widgetId||'library'}
}
export function selectReferences(p,previous,items,{append=false,toggle=false}={}){
  const next=new Map(append?previous.map(x=>[positionKey(x),x]):[])
  for(const item of items){
    const ref=reference(p,item)
    if(!ref)continue
    const key=positionKey(ref)
    if(toggle&&next.has(key))next.delete(key)
    else if(!next.has(key))next.set(key,ref)
  }
  return Array.from(next.values())
}
export const recordIds=refs=>Array.from(new Set(refs.map(x=>x.recordId)))
export { widgetRecords } from '../server/projection.js'
