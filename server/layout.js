import { randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
import { boardOptions, boardsOf, checkBoards, geometryKeys, preservePosition, preserveSidebar, projectedPosition, setPosition } from './board-layout.js'
import { cleanDesign } from './design.js'
import { cleanNoteStyle, noteLimit } from './note.js'
import { cleanPath } from './path.js'
import { hasWriting, planTemplate, templateProblem, unsupported, widgetLimit } from './template-plan.js'

export const uid = () => randomUUID().replaceAll('-', '')
export const builtins = Object.freeze({cards:'资料卡', timeline:'时间线', notes:'笔记', table:'对照表', path:'路径图'})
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
  check(!unsupported(input,true),'无法识别组件版本，请升级观测站')
  check(input && ['cards','timeline','table'].includes(input.kind), '请选择组件类型')
  check(Array.isArray(input.fields) && input.fields.length<=fields.length && Array.from(input.fields).every(x=>fields.includes(x)) &&
    input.fields.includes('title') && input.fields.includes('url') && new Set(input.fields).size === input.fields.length,
    '请保留标题、原件入口，并去掉重复字段')
  check(['comfortable','compact'].includes(input.density) && typeof input.accent === 'boolean', '请选择组件样式')
  check(Number.isInteger(input.limit) && input.limit >= 1 && input.limit <= 50, '展示数量应在 1 到 50 之间')
  const style = {title:text(input.title,48,true),kind:input.kind,fields:input.fields.slice(),density:input.density,
    accent:input.accent,limit:input.limit}
  if (input.design!==undefined) style.design=cleanDesign(input.design)
  return style
}
export function definition(input, previous, now=Date.now()) {
  check(!unsupported(previous,true),'无法识别组件版本，请升级观测站')
  const version = (previous?.version ?? 0)+1
  check(Number.isSafeInteger(version) && version>0 && version<Number.MAX_SAFE_INTEGER,'组件版本无效，请另存为新组件')
  const style=componentStyle(input?.design===null ? {...input,design:undefined} : input)
  if (input.design===undefined && previous?.design) style.design=cleanDesign(previous.design)
  return {id:previous?.id ?? uid(), version, updated:now, ...style}
}
export function widget(type, library) {
  if (Object.hasOwn(builtins,type)) return {id:uid(),type,title:builtins[type],locked:false,content:''}
  const component = library.components.find(x=>x.id===type)
  check(component, '组件已移出个人库，请重新选择')
  return {id:uid(), type, title:component.title, locked:false, component:snapshot(type,component)}
}
function snapshot(type, component) {
  check(typeof type==='string' && type && component?.id===type && Number.isSafeInteger(component.version) &&
    component.version>0 && component.version<Number.MAX_SAFE_INTEGER && Number.isFinite(component.updated),
    '模板中的组件快照无效，请重新保存模板')
  const {id,version,updated}=component
  return {id,version,updated,...componentStyle(component)}
}

// Templates only carry appearance and component definitions. Never include a
// source, note, record, model instruction or permission from the old project.
export function templateAppearance(input) {
  const target={type:input.type}
  if (!Object.hasOwn(builtins,input.type)) target.component=input.component
  setAppearance(target,input,true)
  const {type,component,...appearance}=target
  return appearance
}
function templateWidget(input) {
  const {type,title,component}=input
  const copy = {id:uid(),type,title:text(title,64,true),locked:false,content:'',...templateAppearance(input)}
  if (!Object.hasOwn(builtins,type)) copy.component=snapshot(type,component)
  return copy
}
export function asTemplate(layout) {
  const error=templateProblem({id:'draft',layout})
  check(!error,error)
  return {columns:layout.columns,...boardOptions(layout),widgets:layout.widgets.map(templateWidget)}
}

// A stand-alone board can have temporary widget IDs. Only an exact source
// instance can reuse a detached snapshot. All other definitions come from the
// current library, never from the editor's placeholder data.
export function designTemplate(input, library, sourceId) {
  checkLayout(input)
  let source
  if (sourceId!=null) {
    source=library.templates.find(t=>t.id===sourceId)
    const error=templateProblem(source)
    check(!error,error)
  }
  const originals=new Map(source?.layout.widgets.filter(w=>w.id).map(w=>[w.id,w]))
  const widgets=Array.from(input.widgets,it=>{
    check(isObject(it),'组件格式不正确')
    const old=originals.get(it.copyOf ?? it.id)
    const type=it.type ?? old?.type
    check(typeof type==='string' && type && (!old || old.type===type),'请重新选择模板中的组件')
    const trusted=old ?? widget(type,library)
    if (it.component && trusted.component) {
      check(it.component.id===type && it.component.version===trusted.component.version,'模板组件版本已变化，请重新选择')
    }
    return {...it,type,title:it.title ?? trusted.title,component:trusted.component}
  })
  return asTemplate({...input,widgets})
}

// The caller resolves the saved library entry by ID. Preserve its component
// revisions even if their definitions were later edited or removed from the library.
export function applyTemplate(project, template, mode) {
  const plan = planTemplate(project.layout,template,mode)
  check(!plan.error,plan.error)
  const next={columns:plan.columns,...boardOptions(plan)}
  next.widgets=plan.slots.map(({widget,added},i)=>{
    if (added) return templateWidget(widget)
    const copy=structuredClone(widget)
    if (widget.locked) preservePosition(project.layout,widget,project.layout.widgets.indexOf(widget),next,copy,i)
    return copy
  })
  const result=preserveSidebar(project,next)
  checkBoards(result)
  return result
}
export function firstLayout(template, library) {
  if (template==='blank') return {columns:2, widgets:[]}
  if (!template || template==='default') return {columns:2,widgets:[widget('cards',library),widget('timeline',library)]}
  const saved = library.templates.find(x=>x.id===template)
  const error = templateProblem(saved)
  check(!error,error)
  return asTemplate(saved.layout)
}

const isObject = value=>value && typeof value==='object' && [Object.prototype,null].includes(Object.getPrototypeOf(value))
function checkLayout(input) {
  check(isObject(input) && [1,2].includes(input.columns) && Array.isArray(input.widgets) && input.widgets.length<=widgetLimit,
    '每个面板可放置 32 个组件，选择一列或两列')
  check(!unsupported(input),'无法识别布局版本，请升级观测站')
}

// The same whitelist is used for project edits and for the two independent
// geometries of a preset. Never spread client-supplied state into a widget.
function setGeometry(target, input, pathAllowed, template) {
  setPosition(target,input)
  if (input.path!==undefined) {
    check(pathAllowed,'只有路径图可以设置节点和连线')
    if (input.path===null) delete target.path
    else target.path=cleanPath(input.path,template)
  }
}
function setAppearance(target, input, template=false, agent=false) {
  // A custom component may temporarily switch from a timeline revision to a
  // card revision. Its dormant graph must still survive layout edits.
  const pathAllowed = target.component || ['timeline','path'].includes(target.type)
  setGeometry(target,input,pathAllowed,template)
  if (input.side!==undefined) {
    if (input.side===null) delete target.side
    else {
      check(isObject(input.side),'请检查侧栏设置')
      const side={...target.side}
      setGeometry(side,input.side,pathAllowed,template)
      if (input.side.group==='') side.group=''
      target.side=side
    }
  }
  if (!agent && input.noteStyle!==undefined) {
    check(target.type==='notes','请检查便签样式')
    const style=cleanNoteStyle(input.noteStyle,template)
    if (style) target.noteStyle=style
    else delete target.noteStyle
  }
  for (const key of agent ? ['showRead'] : ['showRead','disabled']) {
    if (input[key]===undefined) continue
    check(typeof input[key]==='boolean','请检查组件设置')
    target[key]=input[key]
  }
}

function setBindings(w, input, ids) {
  const valid=id=>typeof id==='string' && ids.has(id)
  for (const key of ['recordIds','excluded']) {
    const values=input[key]
    if (values===undefined) continue
    if (values===null) delete w[key]
    else {
      check(Array.isArray(values) && values.length<=ids.size && new Set(values).size===values.length &&
        Array.from(values).every(valid),'请检查组件绑定的工程资料')
      w[key]=values.slice()
    }
  }
  for (const graph of [w.path,w.side?.path]) {
    for (const node of graph?.nodes ?? []) check(!node.recordIds || node.recordIds.every(valid),'路径节点引用了其他工程资料')
  }
  for (const ref of w.noteStyle?.references ?? []) check(!ref.recordId || valid(ref.recordId),'便签引用了其他工程资料')
}

const fixedMessage='请保留锁定或未授权组件的位置'
function protectPositions(before, next, pinned, agent) {
  const indices = new Map(next.widgets.map((w,i)=>[w.id,i]))
  before.widgets.forEach((w,index)=>{
    const to = indices.get(w.id)
    if (agent && hasWriting(w)) check(to!==undefined,'请保留手写笔记')
    if (!pinned(w)) return
    check(to!==undefined,fixedMessage)
    if (agent) check(next.columns===before.columns,'有固定组件，请保留当前列数')
    // Reordering a legacy grid still moves the locked item. Inserting or
    // deleting a neighbour can instead preserve its projected coordinates.
    if (to!==index && (agent || w.x===undefined || w.y===undefined)) {
      check(!before.widgets.some((item,i)=>i!==index && indices.has(item.id) &&
        (i<index)!==(indices.get(item.id)<to)),fixedMessage)
    }
    const updated=next.widgets[to]
    preservePosition(before,w,index,next,updated,to)
    check((w.board??'main')===(updated.board??'main') && !!w.hidden===!!updated.hidden,fixedMessage)
    for (const key of ['contentScale','group','path','side']) {
      check(isDeepStrictEqual(w[key],updated[key]),fixedMessage)
    }
  })
}

// Keep canonical component snapshots on the server. A client can describe
// positions and user edits, never replace an installed widget implementation.
export function arrange(project, input, library, agent=false) {
  checkLayout(input)
  const before=project.layout, byId=new Map(before.widgets.map(w=>[w.id,w]))
  check(!unsupported(before),'无法识别布局版本，请升级观测站')
  const seen=new Set(), allowed=new Set(project.allowed)
  const pinned=w=>w.locked || agent && !allowed.has(w.type)
  const ids=new Set([...(project.records??[]),...(project.trash??[])].map(r=>r.id))
  const options=boardOptions(input)
  if (agent) {
    if (options.boards) check(isDeepStrictEqual(options.boards,boardsOf(before)),'请保留当前画板')
    if (options.sideIndependent!==undefined) check(options.sideIndependent===!!before.sideIndependent,'请保留侧栏设置')
  }
  const next={...before,...(agent ? {} : options),columns:input.columns}
  next.widgets=Array.from(input.widgets,it=>{
    check(isObject(it),'组件格式不正确')
    check(!unsupported(it),'无法识别布局版本，请升级观测站')
    const old=it.id==null ? undefined : byId.get(it.id)
    let w
    if (it.id!=null) {
      check(old && !seen.has(it.id) && it.copyOf===undefined && (it.type===undefined || it.type===old.type),
        '面板已变化，请刷新后重试')
      seen.add(it.id)
      if (agent && pinned(old)) {
        // `current` exposes projected values even for pre-board projects. An
        // exact echo is harmless and should not write defaults to the widget.
        const frame={board:'main',group:'',hidden:false,...old,...projectedPosition(before,old,before.widgets.indexOf(old))}
        for (const key of [...geometryKeys,'side']) if (it[key]!==undefined) check(isDeepStrictEqual(frame[key],it[key]),fixedMessage)
        return {...old}
      }
      w={...old}
    } else {
      check(typeof it.type==='string' && (!agent || allowed.has(it.type)),'该组件未获授权')
      if (it.copyOf!==undefined) {
        const source=byId.get(it.copyOf)
        check(!agent && source && source.type===it.type,'找不到可复制的组件')
        w={...structuredClone(source),id:uid(),locked:false}
      } else w=widget(it.type,library)
    }
    if ((!agent || it.id==null) && it.title!=null) w.title=text(it.title,64,true)
    if (!agent && it.locked!==undefined) { check(typeof it.locked==='boolean'); w.locked=it.locked }
    if (!agent && w.type==='notes' && it.content!=null) {
      check(typeof it.content==='string' && it.content.length<=noteLimit,`笔记请控制在 ${noteLimit} 字以内`)
      w.content=it.content
    }
    setAppearance(w,it,false,agent)
    // Agent layout edits may resize a frame but must preserve both user scales.
    if (agent) check(w.contentScale===old?.contentScale && w.side?.contentScale===old?.side?.contentScale,fixedMessage)
    setBindings(w,it,ids)
    return w
  })
  protectPositions(before,next,pinned,agent)
  const result=preserveSidebar(project,next,pinned)
  checkBoards(result)
  return result
}

function remember(stack, entry) {
  return [entry,...(stack??[]).slice(0,29)]
}
export function reviseLayout(project, next, reason, by, now) {
  if (isDeepStrictEqual(next,project.layout)) return
  project.history=remember(project.history,{layout:structuredClone(project.layout),by,reason:text(reason||'调整面板',240),time:now})
  project.layout=next
  project.redo=[]
}

function keepNotes(current, previous) {
  const latest=new Map(current.widgets.filter(w=>w.type==='notes').map(w=>[w.id,w]))
  for (const w of previous.widgets) {
    const note=latest.get(w.id)
    if (w.type!=='notes' || !note) continue
    w.content=note.content
    if (note.noteStyle) w.noteStyle=structuredClone(note.noteStyle)
    else delete w.noteStyle
    latest.delete(w.id)
  }
  const kept=[...latest.values()].filter(hasWriting)
  check(previous.widgets.length+kept.length<=widgetLimit,'撤销会超出组件上限，请先保存笔记并移出其他组件')
  previous.widgets.push(...structuredClone(kept))
  const used=new Set(kept.flatMap(w=>[w.board,w.side?.board]))
  const existing=boardsOf(previous)
  const missing=boardsOf(current).filter(b=>used.has(b.id) && !existing.some(x=>x.id===b.id))
  if (missing.length) previous.boards=boardOptions({boards:[...existing,...missing]}).boards
}

export function restoreLayout(p, redo=false, layoutOnly=true, now=Date.now()) {
  const from=redo?'redo':'history', to=redo?'history':'redo'
  const entry=p[from]?.[0]
  check(entry,redo?'没有可以重做的排版':'没有可以撤销的排版')
  checkLayout(entry.layout)
  boardOptions(entry.layout)
  const next=structuredClone(entry.layout)
  if (layoutOnly!==false) keepNotes(p.layout,next)
  checkBoards(next)
  p[to]=remember(p[to],{...entry,layout:p.layout,time:now})
  p[from]=p[from].slice(1)
  p.layout=next
}
