import { dimensions } from './board-layout.js'
import { arrange, check, fixedForAgent, reviseLayout, text } from './layout.js'
import { hasWriting, widgetLimit } from './template-plan.js'

const frame = new Set(['id',...dimensions,'group'])
const fields = new Set([...frame,'type','title','hidden','recordIds'])
const onlyId = item => typeof item?.id==='string' && Object.keys(item).length===1

// arrange also serves manual edits, where recycled records can remain bound.
// An agent can only make a fresh selection from active project records.
function selection(item, old, ids, noBind) {
  if (!Object.hasOwn(item,'recordIds')) return item
  check(!old || !noBind,'请保留已有绑定，不要提交 recordIds')
  const type=old?.type ?? item.type
  check(type!=='notes','不能给手写笔记设置或修改已有绑定')
  check(!old?.path,'请保留已有路径图节点的绑定')
  const values=item.recordIds
  // With no hand-edited graph a path projects only its explicit list. It
  // cannot use the reset-to-all convention of a timeline or a card list.
  if (values===null) check(type!=='path','路径图请指定要展示的有效资料')
  else check(Array.isArray(values) && values.length>0 && values.length<=ids.size &&
    new Set(values).size===values.length && Array.from(values).every(id=>typeof id==='string' && ids.has(id)),
    '请指定当前工程的有效资料编号，不能为空或重复')
  // A replacement or reset supersedes the previous exclusions. The caller
  // cannot pass an exclusion list; omitted recordIds preserves both fields.
  return {...item,excluded:null}
}

export function applyAgentLayout(p,input,library,ticket,now) {
  check(Number.isSafeInteger(input.revision) && input.revision===p.revision,'面板已更新，请重新读取 current')
  const {blank,noBoard,noAdd,keepPositions,noBind,bindInPlace}=ticket.scope??{}
  check(!blank && !noBoard && !(noAdd && keepPositions) && (!ticket.actions || ticket.actions.includes('layout')),
    '本次未授权修改画板，请保留原有布局')
  const {widgets,columns}=input, before=p.layout.widgets
  check(Array.isArray(widgets) && widgets.length<=widgetLimit,'每个面板可放置 32 个组件')
  if (noAdd) check(columns===p.layout.columns && widgets.length===before.length && before.every(({id},i)=>
    widgets[i]?.id===id && Object.keys(widgets[i]).every(k=>frame.has(k))),
    '本次不可增加或删除组件，请保留原列数，按原顺序只提交已有组件的位置和布局')
  if (keepPositions) check(columns===p.layout.columns && before.every(({id},i)=>
    widgets[i]?.id===id && Object.keys(widgets[i]).every(key=>key==='id'||bindInPlace&&key==='recordIds')),
    '请保留已有组件的手动位置、顺序和列数')

  const byId=new Map(before.map(w=>[w.id,w]))
  const fixed=w=>keepPositions && !bindInPlace || fixedForAgent(w,p,ticket.created)
  // Adding a neighbour to a fixed group also changes what a group edit moves.
  const groups=new Set(before.filter(w=>keepPositions || fixed(w)).map(w=>w.group).filter(Boolean))
  const ids=new Set(p.records.map(r=>r.id))
  const items=Array.from(widgets,item=>{
    check(item && typeof item==='object' && Object.keys(item).every(k=>fields.has(k)),'请只提交组件位置和布局')
    const old=byId.get(item.id)
    check(!Object.hasOwn(item,'id') || old,'面板已变化，请刷新后重试')
    if (old && fixed(old)) check(onlyId(item),'请保留锁定或未授权组件的位置和绑定，只传 id')
    if (old && hasWriting(old)) check(!item.hidden || old.hidden,'请保留手写笔记，不要隐藏')
    if (old?.path) check(!item.hidden || old.hidden,'请保留手工路径图，不要隐藏')
    if (item.group!==undefined && item.group!==old?.group) {
      check(!groups.has(old?.group) && !groups.has(item.group),'请保留固定组件的原有分组')
    }
    return selection(item,old,ids,noBind)
  })
  const next=arrange(p,{columns,widgets:items},library,true,ticket.created)
  const retained=new Set(next.widgets.map(w=>w.id))
  check(before.every(w=>retained.has(w.id)),'请保留所有已有组件，不能删除或替换')
  reviseLayout(p,next,text(input.reason,240,true),'agent',now)
}
