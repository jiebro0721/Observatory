// A portable description of one card. Keep this module free of host imports so
// the editor and the library importer can use exactly the same grammar.
export const designLimits = {nodes:64, depth:5, actions:6, tests:6, width:[120,1600], height:[80,1600]}
export const designFields = ['title','text','explanation','channel','author','date','url','image']
export const conditionFields = ['unread','star','checked']
export const backgrounds = ['none','card','soft','tint','accent','ink','line','muted','base']
export const colors = ['ink','muted','accent','base']
export const operators = ['eq','ne','contains','gt','gte','lt','lte','empty','filled']
export const nodeSizes = {
  container:[224,128], text:[156,32], image:[100,86], shape:[76,64],
  line:[160,8], field:[188,32], switch:[108,34], button:[100,34],
}

function check(valid, message='组件设计格式无效') {
  if (!valid) throw new Error(message)
}

// Reject extra keys even on nested values. In particular, no transport data,
// runtime state, DOM attributes, CSS strings or URLs are copied into a design.
function object(value, keys) {
  check(value && typeof value==='object' && [Object.prototype,null].includes(Object.getPrototypeOf(value)))
  for (const key of Reflect.ownKeys(value)) {
    const property=Object.getOwnPropertyDescriptor(value,key)
    check(keys.includes(key) && property.enumerable && 'value' in property, '组件设计含有不支持的属性')
  }
}

function list(items, max, parse) {
  check(Array.isArray(items) && Object.getPrototypeOf(items)===Array.prototype &&
    items.length<=max && Reflect.ownKeys(items).length===items.length+1,
    '请检查组件元素、条件或动作的数量')
  return Array.from({length:items.length}, (_,i)=>{
    const item=Object.getOwnPropertyDescriptor(items,i)
    check(item?.enumerable && Object.hasOwn(item,'value'))
    return parse(item.value)
  })
}

function integer(n, min, max) {
  check(Number.isInteger(n) && n>=min && n<=max, '组件尺寸或位置超出范围')
  return n
}
function one(value, choices) {
  check(choices.includes(value), '组件设计选项无效')
  return value
}
function label(value, max) {
  check(typeof value==='string' && value.length<=max && value.isWellFormed() &&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\p{Bidi_Control}]/u.test(value),
    '请检查组件文字长度和内容')
  return value
}
function identifier(id) {
  check(typeof id==='string' && /^[\w-]{1,32}$/.test(id) && !Object.hasOwn(Object.prototype,id) && id!=='prototype',
    '请使用 1 到 32 位字母、数字、下划线或连字符作为元素编号')
  return id
}
export function validDesignField(key) {
  if (designFields.includes(key)) return true
  if (typeof key!=='string' || !/^values\.[\w-]{1,64}$/.test(key)) return false
  const id=key.slice(7)
  return id!=='prototype' && !Object.hasOwn(Object.prototype,id)
}

function test(value) {
  object(value,['field','op','value'])
  const {field,op}=value
  check(validDesignField(field) || conditionFields.includes(field), '请选择有效的条件字段')
  one(op,operators)
  if (op==='empty' || op==='filled') {
    check(value.value===undefined || value.value==='')
    return {field,op}
  }
  return {field,op,value:label(value.value,120)}
}

function action(value) {
  if (['read','star','detail'].includes(value)) return value
  check(typeof value==='string' && /^(?:toggle|show|hide):[\w-]{1,32}$/.test(value), '不支持该组件动作')
  return value
}
function interaction(value, type) {
  const fallback=type==='switch' ? 'star' : 'read'
  if (value===undefined) value={then:[fallback]}
  object(value,['match','when','then','else'])
  const {match='all',when=[],then,else:otherwise=[]}=value
  return {
    match:one(match,['all','any']), when:list(when,designLimits.tests,test),
    then:list(then,designLimits.actions,action), else:list(otherwise,designLimits.actions,action),
  }
}

const surface=['background','radius']
const flow=['layout','gap','padding']
const lettering=['color','size','bold','align']
const properties={
  container:flow, text:['text',...lettering], field:['field',...lettering], image:['fit'],
  shape:['shape'], line:['direction','thickness','color'],
  switch:['text','interaction',...lettering], button:['text','interaction',...lettering],
}
function style(input, background, radius) {
  const {background:bg=background,radius:r=radius}=input
  return {background:one(bg,backgrounds),radius:integer(r,0,120)}
}
function layout({layout='free',gap=8,padding=0}) {
  return {layout:one(layout,['free','row','column']),gap:integer(gap,0,80),padding:integer(padding,0,80)}
}

function node(input) {
  const type=Object.getOwnPropertyDescriptor(input??{},'type')?.value
  check(typeof type==='string' && Object.hasOwn(properties,type), '组件元素类型无效')
  object(input,['id','parent','type','x','y','w','h','hidden',...surface,...properties[type]])
  const {id,parent,x=0,y=0,w=nodeSizes[type][0],h=nodeSizes[type][1],hidden=false}=input
  const bg={container:'soft',shape:'tint',image:'soft',button:'accent'}[type] || 'none'
  const out={id:identifier(id),type,x:integer(x,0,1600),y:integer(y,0,1600),
    w:integer(w,2,1600),h:integer(h,2,1600),...style(input,bg,bg==='none'?0:8)}
  if (parent!==undefined) out.parent=identifier(parent)
  if (one(hidden,[true,false])) out.hidden=true
  if (type==='container') Object.assign(out,layout(input))
  if (properties[type].includes('text')) out.text=label(input.text===undefined?'':input.text,500)
  if (properties[type].includes('align')) {
    const {size=14,bold=false,color=type==='button'?'base':'ink',align=type==='button'?'center':'left'}=input
    Object.assign(out,{color:one(color,colors),size:integer(size,8,96),bold:one(bold,[true,false]),
      align:one(align,['left','center','right'])})
  }
  if (type==='field') {
    const {field='title'}=input
    check(validDesignField(field),'请绑定资料字段或填写 values. 后的自定义字段编号')
    out.field=field
  }
  if (type==='image') out.fit=one(input.fit===undefined?'cover':input.fit,['cover','contain'])
  if (type==='shape') out.shape=one(input.shape===undefined?'rect':input.shape,['rect','ellipse','diamond'])
  if (type==='line') {
    const {direction='horizontal',thickness=2,color='accent'}=input
    out.direction=one(direction,['horizontal','vertical','rising','falling'])
    out.thickness=integer(thickness,1,24)
    out.color=one(color,colors)
  }
  if (type==='switch' || type==='button') out.interaction=interaction(input.interaction,type)
  return out
}

export function cleanDesign(value) {
  if (value===undefined) return undefined
  object(value,['width','height','nodes',...surface,...flow])
  const {width=360,height=220}=value
  const nodes=list(value.nodes,designLimits.nodes,node)
  const index=new Map(nodes.map(n=>[n.id,n]))
  check(index.size===nodes.length, '组件元素编号不能重复')
  for (const n of nodes) {
    let depth=1, p=n
    while (p.parent) {
      p=index.get(p.parent)
      check(p?.type==='container' && ++depth<=designLimits.depth, '请检查父容器，嵌套最多 5 层且不能循环')
    }
    if (n.interaction) {
      for (const command of [...n.interaction.then,...n.interaction.else]) {
        const target=command.split(':')[1]
        check(!target || index.has(target),'组件动作目标不存在')
      }
    }
  }
  return {width:integer(width,...designLimits.width),height:integer(height,...designLimits.height),
    ...layout(value),...style(value,'card',12),nodes}
}
