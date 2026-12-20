import { cleanDesign, designLimits, nodeSizes } from '../server/design.js'
import { Icon } from './icons.jsx'
import { DesignSurface, DesignedCard, Explanation } from './design-card.jsx'
import { Inspector } from './design-inspector.jsx'
import { canEditField } from './design-interaction.js'
import { designHistory, findNode, historyShortcut, nodeName, parentOptions, placeNode, removeNode, reorder, sampleDesign, sampleExplanation, transformNode, typeLabels } from './design-model.js'

export { DesignedCard }
export { designEnglish } from './design-english.js'

const palette={container:'stack',text:'note',image:'image',shape:'grid',line:'arrow',field:'link',switch:'settings',button:'plus'}
const elementMime='application/x-observatory-design-element'
const replace=(design,node)=>({...design,nodes:design.nodes.map(n=>n.id===node.id ? node : n)})

function Tool({title,icon,children,...props}) {
  return <button type="button" className="ob-btn ob-quiet od-tool" title={title} aria-label={title} {...props}>
    {icon && <Icon name={icon} size={15}/>}{children}
  </button>
}

// Sample edits and interaction state never enter a project or the design JSON.
function TryDesign({design,t,fields}) {
  const [record,setRecord]=React.useState(()=>({title:t('正方形里的勾股定理'),channel:t('数学手记'),author:t('林溪'),
    date:'2026-04-12',text:t('用四个全等的直角三角形拼出正方形，比较剩余部分的面积。'),
    explanation:sampleExplanation(t),unread:true,star:false,values:{}}))
  const [detail,setDetail]=React.useState(false)
  function edit(field,value) {
    if (!canEditField(field)) return false
    setRecord(r=>{
      if (field.startsWith('values.')) return {...r,values:{...r.values,[field.slice(7)]:value}}
      return r[field]===value ? r : {...r,[field]:value,explanationStale:true}
    })
  }
  return <div className="od-trial">
    <DesignedCard {...{design,t,record,fields}} sample open={()=>setDetail(true)} onEdit={edit}
      onAction={action=>setRecord(r=>action==='read'?{...r,unread:false}:{...r,star:!r.star})}/>
    <div className="ob-meta" role="status">{t('示例资料')} · {t(record.unread?'未读':'已读')} · {t(record.star?'已加星标':'未加星标')}</div>
    {detail && <div className="od-row"><strong>{t('资料详情')}</strong>
      <Tool title={t('关闭')} icon="close" onClick={()=>setDetail(false)}/><p>{record.title} · {record.text}</p>
      <Explanation t={t} record={record}/></div>}
  </div>
}

function Start({t,create,restore,redo,invalid,onKeyDown}) {
  return <section className="od-start" onKeyDown={onKeyDown}>
    <div className="ob-grow"><strong>{t('可视化设计')}</strong>
      <p className="ob-meta">{t(invalid?'无法显示组件设计':'自由放置字段、图片和控件，设计每条资料的外观与交互。')}</p></div>
    <div className="od-row">
      {restore && <Tool title={t('恢复设计')} icon="undo" onClick={restore}>{t('恢复设计')}</Tool>}
      {redo && <Tool title={t('重做')} className="ob-btn ob-quiet od-tool od-redo" icon="undo" onClick={redo}>{t('重做')}</Tool>}
      <button type="button" className="ob-btn" onClick={()=>create(sampleDesign(t))}>{t('从示例开始')}</button>
      <button type="button" className="ob-btn" onClick={()=>create({nodes:[]})}><Icon name="plus"/>{t('空白设计')}</button>
    </div>
  </section>
}

export function ComponentDesigner({t,value,onChange,fields=[]}) {
  const design=React.useMemo(()=>{
    try { return cleanDesign(value??undefined) } catch { return null }
  },[value])
  const [selected,select]=React.useState('')
  const [typing,setTyping]=React.useState('')
  const [grid,setGrid]=React.useState(false)
  const [trial,setTrial]=React.useState(false)
  const [actual,setActual]=React.useState(false)
  const [dragView,setDragView]=React.useState(null)
  const [error,setError]=React.useState('')
  const gesture=React.useRef(null), focus=React.useRef(null)
  const [history]=React.useState(designHistory)

  function commit(next) {
    try {
      const normalized=cleanDesign(next)
      if (!history.record(design,normalized)) return
      setError('')
      // Omitting design preserves an existing library snapshot. An explicit
      // null requests removal when switching back to the standard layout.
      onChange(normalized??null)
    } catch (e) { setError(t(e.message)) }
  }
  function restore(action) {
    const next=history[action](design)
    if (next===undefined) return
    cancel()
    setTyping('');setError('')
    if (!next || !findNode(next,selected)) select('')
    onChange(next)
  }
  const undo=()=>restore('undo'), redo=()=>restore('redo')
  function shortcut(e) {
    if (trial) return
    const action=historyShortcut(e)
    if (!action) return
    e.preventDefault();e.stopPropagation()
    if (gesture.current) cancel()
    else restore(action)
  }
  if (!design) return <Start t={t} create={commit} restore={history.canUndo?undo:null} redo={history.canRedo?redo:null}
    onKeyDown={shortcut} invalid={design===null}/>

  const current=dragView||design
  const node=findNode(design,selected)
  const siblings=node?design.nodes.filter(n=>n.parent===node.parent):[]
  const insertionParent=node?.type==='container'?node.id:node?.parent
  const canAdd=design.nodes.length<designLimits.nodes
  function patch(values) {
    commit(node ? replace(design,{...node,...values}) : {...design,...values})
  }
  function insert(type,parent,x,y) {
    if (!canAdd || !Object.hasOwn(nodeSizes,type)) return
    if (parent && !parentOptions(design).some(n=>n.id===parent)) {
      setError(t('最多嵌套五层，请先选择上层容器。'))
      return
    }
    const next=placeNode(design,type,parent,x,y,t('文本'))
    commit(next)
    select(next.nodes.at(-1).id)
  }
  function remove(n) {
    commit(removeNode(design,n.id))
    select(n.parent||'')
  }
  function activate(n) {
    select(n.id)
    if (n.text!==undefined) setTyping(n.id)
    else focus.current?.focus()
  }
  function start(e,n,parent,edge='') {
    e.stopPropagation()
    if (e.button!==0 || gesture.current || !e.isPrimary) return
    const target=e.currentTarget.closest('.od-node')
    target.focus({preventScroll:true})
    select(n.id)
    if (typing) return
    target.setPointerCapture(e.pointerId)
    const scale=design.width/target.closest('.od-plane').getBoundingClientRect().width
    const row=parent.layout==='row'
    const centers=Array.from(target.parentElement.children,child=>{
      const rect=child.getBoundingClientRect()
      return row ? rect.left+rect.width/2 : rect.top+rect.height/2
    })
    const index=Array.from(target.parentElement.children).indexOf(target)
    gesture.current={design,n,parent,edge,scale,centers,index,x:e.clientX,y:e.clientY,pointer:e.pointerId,target}
  }
  function move(e) {
    const g=gesture.current
    if (!g || g.pointer!==e.pointerId) return
    e.stopPropagation()
    const dx=e.clientX-g.x,dy=e.clientY-g.y
    if (!g.next && Math.abs(dx)+Math.abs(dy)<3) return
    if (g.edge || g.parent.layout==='free') {
      const moved=transformNode(g.n,g.parent,g.edge,dx*g.scale,dy*g.scale,grid&&!e.altKey?8:1)
      g.next=replace(g.design,moved)
    } else {
      const at=g.centers[g.index]+(g.parent.layout==='row'?dx:dy)
      const target=g.centers.reduce((best,p,i)=>Math.abs(p-at)<Math.abs(g.centers[best]-at)?i:best,g.index)
      g.next=reorder(g.design,g.n,target-g.index)
    }
    setDragView(g.next)
  }
  function cancel(e) {
    const g=gesture.current
    if (!g || e&&g.pointer!==e.pointerId) return
    gesture.current=null
    setDragView(null)
    if (g.target.hasPointerCapture(g.pointer)) g.target.releasePointerCapture(g.pointer)
  }
  function end(e) {
    const g=gesture.current
    if (!g || g.pointer!==e.pointerId) return
    e.stopPropagation()
    // Fast drags can release before the last move was delivered.
    move(e)
    cancel(e)
    if (g.next && g.design===design) commit(g.next)
  }
  function key(e,n,parent) {
    e.stopPropagation()
    if (e.nativeEvent.isComposing) return
    if (e.key==='Escape') {
      e.preventDefault()
      if (gesture.current) cancel()
      else {
        select(n.parent||'')
        e.currentTarget.parentElement.closest('.od-node,.od-plane')?.focus({preventScroll:true})
      }
      return
    }
    if (historyShortcut(e)) return shortcut(e)
    if (gesture.current) {e.preventDefault();return}
    if (e.key==='Delete'||e.key==='Backspace') {e.preventDefault();remove(n);return}
    if (e.key==='Enter'||e.key==='F2') {e.preventDefault();activate(n);return}
    const step=e.shiftKey?10:1
    const dx=e.key==='ArrowRight'?step:e.key==='ArrowLeft'?-step:0
    const dy=e.key==='ArrowDown'?step:e.key==='ArrowUp'?-step:0
    if (!dx&&!dy) return
    e.preventDefault()
    if (parent.layout!=='free'&&!e.altKey) commit(reorder(design,n,Math.sign(dx||dy)))
    else commit(replace(design,transformNode(n,parent,e.altKey?'se':'',dx,dy)))
  }
  function dragOver(e) {
    if (e.dataTransfer.types.includes(elementMime)) {e.preventDefault();e.stopPropagation();e.dataTransfer.dropEffect='copy'}
  }
  function drop(e,parent) {
    const type=e.dataTransfer.getData(elementMime)
    if (!Object.hasOwn(nodeSizes,type)) return
    e.preventDefault();e.stopPropagation()
    const rect=e.currentTarget.getBoundingClientRect()
    const scale=design.width/e.currentTarget.closest('.od-plane').getBoundingClientRect().width
    insert(type,parent.id,(e.clientX-rect.left)*scale-nodeSizes[type][0]/2,(e.clientY-rect.top)*scale-nodeSizes[type][1]/2)
  }
  const edit={selected,select,typing,grid,start,move,cancel,end,key,activate,dragOver,drop,
    finishText:(n,text)=>{setTyping('');if (n.text!==text) commit(replace(design,{...n,text}))}}
  return <section className="od-designer" aria-label={t('可视化设计')}
    onKeyDown={e=>{if (e.key==='Enter' && e.target.tagName==='INPUT' && !e.nativeEvent.isComposing) e.preventDefault();else shortcut(e)}}>
    <div className="od-row od-head">
      <strong>{t('可视化设计')}</strong>
      <span className="ob-meta">{design.width} × {design.height} · {design.nodes.length}/{designLimits.nodes}</span>
      <div className="od-row">
        {!trial && <><Tool title={t('撤销')} icon="undo" disabled={!history.canUndo} onClick={undo}/>
          <Tool title={t('重做')} className="ob-btn ob-quiet od-tool od-redo" icon="undo" disabled={!history.canRedo} onClick={redo}/>
          <Tool title={t('吸附到 8 像素网格')} icon="grid" aria-pressed={grid} onClick={()=>setGrid(!grid)}/></>}
        <Tool title={t('实际尺寸')} icon="expand" aria-pressed={actual} onClick={()=>setActual(!actual)}/>
        <Tool title={t('试用交互')} icon="eye" aria-pressed={trial} onClick={()=>setTrial(!trial)}>{t(trial?'继续设计':'试用交互')}</Tool>
      </div>
    </div>
    {!trial && <div className="od-palette" role="group" aria-label={t('添加元素')}>
      {Object.entries(palette).map(([type,icon])=><button key={type} type="button" className="ob-btn" disabled={!canAdd}
        draggable={canAdd} onDragStart={e=>{e.stopPropagation();e.dataTransfer.effectAllowed='copy';e.dataTransfer.setData(elementMime,type)}}
        onClick={()=>insert(type,insertionParent)}><Icon name={icon} size={14}/>{t(typeLabels[type])}</button>)}
    </div>}
    {error && <p className="od-warning" role="alert">{error}</p>}
    <div className="od-work" data-trial={trial}>
      <div className="od-main">
        <div className="od-scroll">
          <div className="od-stage" style={{width:actual?design.width:'100%',maxWidth:actual?'none':design.width}}>
            {trial ? <TryDesign {...{design,t,fields}}/> : <DesignSurface design={current} {...{edit,t,fields}}/>}
          </div>
        </div>
        <p className="ob-meta">{t(trial?'只使用示例资料，退出试用即清除改动。':'拖动元素可移动，拖动边框可调整大小，按 Esc 取消拖动。双击可编辑，选中容器后可添加子元素。')}</p>
        {!trial && <div className="od-row od-layers">
          <select aria-label={t('选择元素')} className="ob-field" value={node?.id||''} onChange={e=>select(e.target.value)}>
            <option value="">{t('卡片根容器')}</option>
            {design.nodes.map(n=><option value={n.id} key={n.id}>{nodeName(n,t)}{n.hidden?` · ${t('初始隐藏')}`:''}</option>)}
          </select>
          {node && <>
            <Tool title={t('选择父容器')} icon="stack" onClick={()=>select(node.parent||'')}/>
            <Tool title={t('前移一层')} icon="up" disabled={siblings.at(-1)===node} onClick={()=>commit(reorder(design,node,1))}/>
            <Tool title={t('后移一层')} icon="down" disabled={siblings[0]===node} onClick={()=>commit(reorder(design,node,-1))}/>
            <Tool title={t('删除元素及子元素')} icon="trash" onClick={()=>remove(node)}/>
          </>}
        </div>}
      </div>
      {!trial && <Inspector key={node?.id||''} {...{t,fields,focus,patch}} design={current} node={findNode(current,selected)}/>}
    </div>
    {!trial && <div className="od-row od-footer"><span className="ob-meta">{t('设计随组件保存，资料值不会写入设计。')}</span>
      <Tool title={t('恢复标准布局')} onClick={()=>{commit(undefined);select('')}}>{t('恢复标准布局')}</Tool></div>}
  </section>
}
