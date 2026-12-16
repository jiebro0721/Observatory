import { randomUUID } from 'node:crypto'
import { planTemplate, templateProblem, widgetLimit } from './template-plan.js'

export const uid = () => randomUUID().replaceAll('-', '')
export const builtins = Object.freeze({cards:'资料卡', timeline:'时间线', notes:'笔记', table:'对照表'})
export const fields = ['image','title','text','channel','author','date','url']
export function check(ok, message = '请检查输入内容') {
  if (!ok) throw new Error(message)
}
export function text(value, max, required = false) {
  check(typeof value === 'string' && value.length <= max, `请填写 ${max} 字以内的文字`)
  check(!required || value.trim(), '请填写必填项')
  return value.trim()
}

function componentStyle(input) {
  check(input && ['cards','timeline','table'].includes(input.kind), '请选择组件类型')
  check(Array.isArray(input.fields) && input.fields.every(x=>fields.includes(x)) &&
    input.fields.includes('title') && input.fields.includes('url') && new Set(input.fields).size === input.fields.length,
    '请保留标题、原件入口，并去掉重复字段')
  check(['comfortable','compact'].includes(input.density) && typeof input.accent === 'boolean', '请选择组件样式')
  check(Number.isInteger(input.limit) && input.limit >= 1 && input.limit <= 50, '展示数量应在 1 到 50 之间')
  return {title:text(input.title,48,true),kind:input.kind,fields:input.fields.slice(),density:input.density,
    accent:input.accent,limit:input.limit}
}
export function definition(input, previous, now) {
  return {...previous, id:previous?.id ?? uid(), version:(previous?.version ?? 0)+1, updated:now, ...componentStyle(input)}
}
export function widget(type, library) {
  if (Object.hasOwn(builtins,type)) return {id:uid(),type,title:builtins[type],locked:false,content:''}
  const component = library.components.find(x=>x.id===type)
  check(component, '组件已移出个人库，请重新选择')
  return {id:uid(), type, title:component.title, locked:false, component:structuredClone(component)}
}

// Templates only carry appearance and component definitions. Never include a
// source, note, record, model instruction or permission from the old project.
function templateWidget({type,title,component}) {
  const copy = {id:uid(),type,title:text(title,64,true),locked:false,content:''}
  if (!Object.hasOwn(builtins,type)) {
    check(typeof type==='string' && type && component?.id===type && Number.isSafeInteger(component.version) &&
      component.version>0 && Number.isFinite(component.updated),'模板中的组件快照无效，请重新保存模板')
    const {id,version,updated} = component
    copy.component = {id,version,updated,...componentStyle(component)}
  }
  return copy
}
export function asTemplate(layout) {
  return {columns:layout.columns,widgets:layout.widgets.map(templateWidget)}
}

// The caller resolves the saved library entry by ID. Preserve its component
// revisions even if their definitions were later edited or removed from the library.
export function applyTemplate(project, template, mode) {
  const plan = planTemplate(project.layout,template,mode)
  check(!plan.error,plan.error)
  return {columns:plan.columns,widgets:plan.slots.map(({widget,added})=>
    added ? templateWidget(widget) : structuredClone(widget))}
}
export function firstLayout(template, library) {
  if (template==='blank') return {columns:2, widgets:[]}
  if (!template || template==='default') return {columns:2,widgets:[widget('cards',library),widget('timeline',library)]}
  const saved = library.templates.find(x=>x.id===template)
  const error = templateProblem(saved)
  check(!error,error)
  return asTemplate(saved.layout)
}

// Keep canonical component snapshots on the server. A client can describe
// positions and user edits, never replace an installed widget implementation.
export function arrange(project, input, library, agent=false) {
  const before = project.layout
  check(input && [1,2].includes(input.columns) && Array.isArray(input.widgets) && input.widgets.length<=widgetLimit,
    '每个面板可放置 32 个组件，选择一列或两列')
  const byId = new Map(before.widgets.map(w=>[w.id,w]))
  const seen = new Set()
  const widgets = input.widgets.map(it=>{
    check(it && typeof it==='object', '组件格式不正确')
    let w
    if (!it.id) {
      check(typeof it.type==='string' && (!agent || project.allowed.includes(it.type)),'该组件未获授权')
      w=widget(it.type,library)
      if (it.title) w.title=text(it.title,64,true)
    } else {
      w=byId.get(it.id)
      check(w && !seen.has(it.id) && (!it.type || it.type===w.type), '面板已变化，请刷新后重试')
      seen.add(it.id)
    }
    if (agent) return w
    const updated={...w}
    if (it.locked!=null) { check(typeof it.locked==='boolean'); updated.locked=it.locked }
    if (it.id && it.title!=null) updated.title=text(it.title,64,true)
    if (w.type==='notes' && it.content!=null) {
      check(typeof it.content==='string'&&it.content.length<=20000,'笔记请控制在 20000 字以内')
      updated.content=it.content
    }
    return updated
  })
  let fixed = false
  before.widgets.forEach((w,index)=>{
    const pinned = w.locked || (agent && !project.allowed.includes(w.type))
    if (pinned) {
      fixed = true
      check(widgets[index]?.id===w.id,'请保留锁定或未授权组件的位置')
    }
    if (agent && w.type==='notes' && w.content) check(seen.has(w.id),'请保留手写笔记')
  })
  if (agent && fixed) check(input.columns===before.columns,'有固定组件，请保留当前列数')
  return {...before,columns:input.columns,widgets}
}

export function reviseLayout(project, next, reason, by, now) {
  if (JSON.stringify(next)===JSON.stringify(project.layout)) return
  project.history.unshift({layout:project.layout,by,reason:text(reason||'调整面板',240),time:now})
  project.history.length=Math.min(project.history.length,30)
  project.layout=next
}
