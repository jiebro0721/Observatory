import { cleanDesign, designLimits, nodeSizes } from '../server/design.js'

export const typeLabels={container:'容器',text:'文本',image:'图片',shape:'形状',line:'线条',field:'字段槽',switch:'开关',button:'按钮'}
export const fieldLabels={title:'标题',text:'摘要',explanation:'资料说明',date:'日期',channel:'渠道',author:'作者',image:'图片',url:'原件链接',
  unread:'未读',star:'星标',checked:'开关切换后'}
export const actionLabels={read:'标为已读',star:'切换星标',detail:'资料详情',toggle:'切换显示',show:'显示',hide:'隐藏'}
export const clamp=(n,min,max)=>Math.max(min,Math.min(Math.round(n),max))
export const findNode=(design,id)=>design.nodes.find(n=>n.id===id)
export const nodeName=(n,t)=>[n.text?.trim().slice(0,18)||t(fieldLabels[n.field]||typeLabels[n.type]),n.id].join(' · ')

// An explicit null restores the standard layout on save. Undefined from undo
// or redo means there was no change to restore.
export function designHistory() {
  const before=[],after=[]
  function push(stack,current) {
    stack.push(current??null)
    if (stack.length>40) stack.shift()
  }
  function restore(from,to,current) {
    if (!from.length) return
    push(to,current)
    return from.pop()
  }
  return {
    get canUndo(){return !!before.length}, get canRedo(){return !!after.length},
    record(current,next) {
      if (JSON.stringify(current??null)===JSON.stringify(next??null)) return false
      push(before,current)
      after.length=0
      return true
    },
    undo:current=>restore(before,after,current),
    redo:current=>restore(after,before,current),
  }
}

export function componentChanged(start,draft) {
  const key=component=>JSON.stringify({...component,limit:Number(component.limit),design:component.design??null})
  return key(start)!==key(draft)
}

export function historyShortcut(event) {
  if (event.nativeEvent?.isComposing || event.altKey || !(event.ctrlKey||event.metaKey) ||
      event.target?.closest?.('input,textarea,select,[contenteditable="true"]')) return
  const key=event.key.toLowerCase()
  if (key==='z') return event.shiftKey?'redo':'undo'
  if (key==='y') return 'redo'
}

export const sampleExplanation=t=>t('重新摆放四个三角形，留白面积不变，得到 a² + b² = c²。')

export function sampleDesign(t) {
  return cleanDesign({nodes:[
    {id:'photo',type:'image',x:14,y:14,w:94,h:94},
    {id:'heading',type:'field',field:'title',x:122,y:12,w:222,h:52,size:18,bold:true},
    {id:'source',type:'field',field:'channel',x:122,y:72,w:220,h:24,color:'accent',size:12},
    {id:'summary',type:'field',field:'text',x:14,y:116,w:332,h:42,color:'muted'},
    {id:'favorite',type:'switch',x:14,y:172,w:120,text:t('星标')},
    {id:'read',type:'button',x:238,y:172,w:108,text:t('标为已读')},
  ]})
}

function contents(parent) {
  return {w:Math.max(2,(parent.w??parent.width)-2*parent.padding),h:Math.max(2,(parent.h??parent.height)-2*parent.padding)}
}

// Coordinates are always relative to a single parent. Automatic layouts keep
// the last free position so switching layouts need not destroy a composition.
export function placeNode(design,type,parent,x,y,text='') {
  if (!Object.hasOwn(nodeSizes,type) || design.nodes.length>=designLimits.nodes) return null
  const box=contents(findNode(design,parent) || design)
  let number=1
  while (findNode(design,`n${number}`)) number++
  const w=Math.min(box.w,nodeSizes[type][0]), h=Math.min(box.h,nodeSizes[type][1])
  const offset=12+design.nodes.filter(n=>n.parent===parent).length%7*16
  const n={type,id:`n${number}`,w,h,x:clamp(x??offset,0,box.w-w),y:clamp(y??offset,0,box.h-h)}
  if (parent) n.parent=parent
  if (type==='text') n.text=text
  return cleanDesign({...design,nodes:[...design.nodes,n]})
}

export function transformNode(node,parent,edge,dx,dy,grid=1) {
  const box=contents(parent)
  const snap=n=>Math.round(n/grid)*grid
  const w=Math.min(box.w,node.w),h=Math.min(box.h,node.h)
  const x=Math.min(node.x,box.w-w),y=Math.min(node.y,box.h-h)
  if (!edge) return {...node,w,h,x:clamp(snap(x+dx),0,box.w-w),y:clamp(snap(y+dy),0,box.h-h)}
  const right=edge.includes('e') ? clamp(snap(x+w+dx),x+2,box.w) : x+w
  const bottom=edge.includes('s') ? clamp(snap(y+h+dy),y+2,box.h) : y+h
  const left=edge.includes('w') ? clamp(snap(x+dx),0,right-2) : x
  const top=edge.includes('n') ? clamp(snap(y+dy),0,bottom-2) : y
  return {...node,x:left,y:top,w:right-left,h:bottom-top}
}

export function reorder(design,node,offset) {
  const nodes=design.nodes.slice(), siblings=nodes.filter(n=>n.parent===node.parent)
  const target=siblings[siblings.indexOf(node)+offset]
  if (!target) return design
  const at=nodes.indexOf(target)
  nodes.splice(nodes.indexOf(node),1)
  nodes.splice(at,0,node)
  return {...design,nodes}
}

export function removeNode(design,id) {
  const removed=new Set([id])
  for (let depth=1;depth<designLimits.depth;depth++) {
    for (const node of design.nodes) if (removed.has(node.parent)) removed.add(node.id)
  }
  const keep=command=>!removed.has(command.split(':')[1])
  const nodes=design.nodes.filter(n=>!removed.has(n.id)).map(n=>{
    const rule=n.interaction
    if (!rule) return n
    return {...n,interaction:{...rule,then:rule.then.filter(keep),else:rule.else.filter(keep)}}
  })
  return {...design,nodes}
}

export function parentOptions(design,node) {
  const byId=new Map(design.nodes.map(item=>[item.id,item]))
  const depth=item=>item?.parent ? 1+depth(byId.get(item.parent)) : 1
  const height=item=>1+Math.max(0,...design.nodes.filter(child=>child.parent===item.id).map(height))
  const needed=node ? height(node) : 1
  return design.nodes.filter(parent=>{
    if (parent.type!=='container' || depth(parent)+needed>designLimits.depth) return false
    for (let p=parent;p;p=byId.get(p.parent)) if (p===node) return false
    return true
  })
}
