import { boardLimit } from '../server/board-layout.js'
import { widgetLimit } from '../server/template-plan.js'
import { Icon } from './icons.jsx'
import {
  GRID, MAX_COORD, MAX_SIZE, arrangeFrames, bindRecords, boardsOf, bounds, changeLayer, clamp,
  duplicateWidgets, expandGroups, fitView, groupBoxes, inMarquee, inView, marquee, miniMap, patchFrames,
  placeWidgets, projectFrames, recordIdsOf, removeFrames, revealCamera, scaleFrames, selectFrames, toBoard, toScreen, transformFrames, zoomAt,
} from './board-math.js'

export const boardEnglish = {
  '自由画板': 'Free board', '画板': 'Board', '切换画板': 'Switch board', '画板选项': 'Board options',
  '添加画板': 'Add board', '重命名画板': 'Rename board', '画板名称': 'Board name', '删除画板': 'Delete board',
  '删除这张空画板？': 'Delete this empty board?', '请先移走主区和侧栏中的组件': 'Move the main and sidebar widgets first',
  '新建画板': 'New board', '移动到画板': 'Move to board', '主画板': 'Main board', '画板已满': 'Board limit reached',
  '组件': 'Widget', '资料': 'Record', '资料卡': 'Cards', '路径图': 'Path', '时间线预设': 'Timeline preset', '便签': 'Note', '表格': 'Table',
  '添加组件': 'Add widget', '添加资料': 'Add record', '面板预设': 'Panel presets', '组件库': 'Widget library',
  '个人预设': 'My presets', '点击添加或拖到画板': 'Click to add or drag onto the board',
  '这张画板还没有组件': 'This board is empty', '组件已隐藏': 'All widgets are hidden', '查看图层': 'View layers',
  '组件在当前视野之外': 'All widgets are out of view', '找回画板上的组件': 'Show all widgets',
  '显示并定位组件': 'Show and locate widget', '按住 Shift 点选可增减选择。': 'Shift-click to add or remove widgets from the selection.',
  '点击空白处放置，或点组件加入资料。拖动可平移。': 'Click empty space to place records or a widget to add them. Drag to pan.',
  '放在画板中央': 'Place at center', '查看快捷键': 'Show shortcuts', '选择全部组件': 'Select all widgets',
  '取消当前操作': 'Cancel current action', '微调位置': 'Nudge', '移动 10 个单位': 'Move 10 units',
  '拖入资料，或双击空白处添加组件': 'Drop records here, or double-click to add a widget',
  '拖入组件，或双击空白处添加': 'Drag a widget here or double-click to add one',
  '放置资料': 'Place records', '条资料': 'records',
  '独立卡片': 'Separate cards', '组合为一组资料卡': 'One set of cards', '记住选择': 'Remember my choice',
  '重置资料放置方式': 'Reset record placement', '资料已在组件内': 'These records are already included',
  '请选择当前工程中的资料': 'Choose records from this project', '请先解锁组件': 'Unlock the widget first',
  '组件数量将超过上限': 'Too many widgets', '便签最多关联 256 条资料': 'A note can have up to 256 references',
  '独立卡片需要的组件太多。可合并成一组资料卡，或减少所选资料。': 'Separate cards would exceed the widget limit. Use one set of cards or select fewer records.',
  '组件已满。请点已有组件加入资料，或先移除不用的组件。': 'The board is full. Click an existing widget to add records, or remove unused widgets first.',
  '画板已更新，请重试': 'Board changed. Try again.', '未能保存画板': 'Could not save the board',
  '保存': 'Save', '取消': 'Cancel', '关闭': 'Close', '移除': 'Remove', '已选': 'Selected',
  '图层': 'Layers', '定位组件': 'Locate widget', '隐藏组件': 'Hide widget', '显示组件': 'Show widget',
  '锁定组件': 'Lock widget', '解锁组件': 'Unlock widget', '已锁定': 'Locked', '已隐藏': 'Hidden',
  '上移一层': 'Bring forward', '下移一层': 'Send backward', '置于顶层': 'Bring to front', '置于底层': 'Send to back',
  '组件操作': 'Widget actions', '移动组件': 'Move widgets', '调整尺寸': 'Resize', '位置和尺寸': 'Position and size',
  '宽度': 'Width', '高度': 'Height', '重命名组件': 'Rename widget', '组件名称': 'Widget name', '移除组件': 'Remove widgets',
  '移除选中的组件？资料仍会保留在工程中。': 'Remove the selected widgets? Records will stay in this project.',
  '从主区和侧栏移除选中的组件？资料仍会保留在工程中。': 'Remove these widgets from both the main board and the sidebar? The records will stay in this project.',
  '仅在侧栏隐藏': 'Hide in sidebar only',
  '选中的便签内容也会移除。': 'Selected notes will also be removed.', '先保存或取消笔记修改': 'Save or cancel note edits first',
  '复制': 'Copy', '粘贴': 'Paste', '创建副本': 'Duplicate', '已复制组件': 'Widgets copied',
  '编组': 'Group', '取消编组': 'Ungroup', '对齐与分布': 'Align and distribute',
  '左对齐': 'Align left', '水平居中': 'Center horizontally', '右对齐': 'Align right',
  '顶部对齐': 'Align top', '垂直居中': 'Center vertically', '底部对齐': 'Align bottom',
  '水平等距': 'Space horizontally', '垂直等距': 'Space vertically', '撤销': 'Undo', '重做': 'Redo',
  '缩小': 'Zoom out', '放大': 'Zoom in', '实际大小': 'Actual size', '适配画板': 'Fit board', '聚焦选中组件': 'Fit selection',
  '缩略图': 'Minimap', '平移画板': 'Pan board', '框选组件': 'Select widgets', '网格吸附': 'Snap to grid',
  '智能吸附': 'Smart guides', '快捷键': 'Shortcuts', '按住空格拖动': 'Hold Space and drag', '缩放': 'Zoom',
  '滚轮': 'Wheel', '多选': 'Multi-select', '单击': 'Click', '暂时关闭吸附': 'Bypass snapping',
  '拖动': 'Drag', '移动': 'Move', '方向键': 'Arrow keys', '拖动标题移动，双击改名': 'Drag to move, double-click to rename',
  '组件内容缩放范围为 25% 到 300%': 'Widget content can be scaled from 25% to 300%',
  '缩放组件内容': 'Zoom widget content', '放大组件内容': 'Zoom in on widget content', '缩小组件内容': 'Zoom out of widget content',
  '恢复到 100%': 'Reset to 100%', '同时缩放组件和内容': 'Scale widget and content together', '拖动角点': 'Drag a corner',
  '拖动调整大小，按住 Shift 拖动可连同内容一起缩放': 'Drag to resize. Hold Shift while dragging to scale the contents too.',
  '拖动空白处': 'Drag empty space', '拖动空白处平移，按住 Shift 拖动可框选': 'Drag empty space to pan. Shift-drag to select widgets.',
  '拖动任意位置平移': 'Drag anywhere to pan', '拖动空白处框选组件': 'Drag empty space to select widgets', '框选': 'Select',
  '只改变内容大小，组件边框保持不动。': 'Change content size while keeping the frame in place.',
  '按住 Shift 拖动角点，可同时缩放组件和内容。': 'Shift-drag a corner to scale the widget and its contents together.',
}

const recordMime = 'application/x-observatory-records'
const widgetMime = 'application/x-observatory-widget'
const names = { cards: '资料卡', path: '路径图', timeline: '路径图', notes: '便签', table: '表格' }
const icons = { cards: 'card', path: 'link', timeline: 'clock', notes: 'note', table: 'table' }
const alignments = { left: '左对齐', center: '水平居中', right: '右对齐', top: '顶部对齐', middle: '垂直居中',
  bottom: '底部对齐', spaceX: '水平等距', spaceY: '垂直等距' }
const layers = { front: '置于顶层', up: '上移一层', down: '下移一层', back: '置于底层' }
const handles = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']
const mapSize = { width: 152, height: 96 }
const freshId = () => crypto.randomUUID()
const cssBox = ({ x, y, width, height }) => ({ left: x, top: y, width, height })
const middle = size => ({ x: size.width / 2, y: size.height / 2 })
const modifying = e => e.ctrlKey || e.metaKey || e.shiftKey
const nativeControl = target => target.closest('.fb-content-zoom,button,input,textarea,select,option,a,[contenteditable="true"]')
const localPoint = (e, node) => {
  const rect = node.getBoundingClientRect()
  return { x: e.clientX - rect.left, y: e.clientY - rect.top }
}

function titleOf(w, t) {
  if (w.component) return w.title || w.component.title
  const defaults = { timeline: '时间线', notes: '笔记', table: '对照表' }
  if (w.title && w.title !== defaults[w.type] && w.title !== names[w.type]) return w.title
  return t(names[w.type] || '组件')
}

function Tool({ label, icon, children, className = '', ...props }) {
  return <button type="button" title={label} aria-label={label} className={`ob-btn ob-quiet fb-tool ${className}`} {...props}>
    {icon && <Icon name={icon} size={15}/>}{children}
  </button>
}

function Popup({ anchor, size, label, close, children }) {
  const ref = React.useRef(null)
  React.useLayoutEffect(() => {
    const popup = ref.current
    const place = () => {
      popup.style.left = `${clamp(anchor.x, 6, Math.max(6, size.width - popup.offsetWidth - 6))}px`
      popup.style.top = `${clamp(anchor.y, 6, Math.max(6, size.height - popup.offsetHeight - 6))}px`
    }
    place()
    const observer = new ResizeObserver(place)
    observer.observe(popup)
    return () => observer.disconnect()
  }, [anchor, size])
  React.useLayoutEffect(() => {
    if (!ref.current.contains(document.activeElement)) ref.current.focus({ preventScroll: true })
  }, [])
  return <div className="fb-popup" role="dialog" aria-label={label} tabIndex={-1} ref={ref}>
    <div className="fb-popup-title"><strong>{label}</strong><Tool label={close.label} icon="close" onClick={close.run}/></div>
    {children}
  </div>
}

function Overview({ frames, view, size, selected, onChange, t }) {
  const { transform, windowBox } = miniMap(frames, view, size, mapSize)
  const drag = React.useRef(null)
  function pan(e) {
    if (drag.current?.id !== e.pointerId) return
    const node = e.currentTarget, rect = node.getBoundingClientRect(), point = localPoint(e, node)
    const center = toBoard({ x: point.x * mapSize.width / rect.width, y: point.y * mapSize.height / rect.height }, drag.current.transform)
    onChange({ x: size.width / 2 - center.x * view.zoom, y: size.height / 2 - center.y * view.zoom })
  }
  return <svg className="fb-map" viewBox="0 0 152 96" role="img" aria-label={t('缩略图')}
    onPointerDown={e => {
      if (e.button !== 0) return
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      drag.current = { transform, id: e.pointerId }
      pan(e)
    }} onPointerMove={pan} onLostPointerCapture={() => { drag.current = null }}>
    {frames.map(frame => <rect key={frame.id} {...toScreen(frame, transform)} rx="1.5" data-selected={selected.includes(frame.id)}/>)}
    <rect className="fb-map-window" {...windowBox}/>
  </svg>
}

const steps = [.25, .5, .67, .75, .9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3]
function ContentZoom({frame,t,busy,resize,compact}) {
  const value=frame.contentScale, rounded=Math.round(value*100)
  const choices=steps.includes(value)?steps:[...steps,value].sort((a,b)=>a-b)
  const change=contentScale=>resize(frame,contentScale)
  return <div role="group" className={'fb-content-zoom'+(compact?' fb-compact-zoom':'')} aria-label={t('缩放组件内容')}>
    <Tool label={t('缩小组件内容')} disabled={busy||value<=.25} onClick={()=>change(steps.findLast(n=>n<value))}>−</Tool>
    <select className="fb-zoom-value" value={value} disabled={busy} aria-label={t('缩放组件内容')} title={t('只改变内容大小，组件边框保持不动。')}
      onChange={e=>change(Number(e.target.value))}>
      {choices.map(n=><option key={n} value={n}>{n===value?rounded:Math.round(n*100)}%</option>)}
    </select>
    <Tool label={t('放大组件内容')} icon="plus" disabled={busy||value>=3} onClick={()=>change(steps.find(n=>n>value))}/>
    {!compact&&<Tool label={t('恢复到 100%')} icon="refresh" disabled={busy||value===1} onClick={()=>change(1)}/>}
  </div>
}

function Frame({ frame, rank, selected, target, readOnly, busy, t, children, lock, menu, resize }) {
  const { widget, locked, id, group } = frame, title = titleOf(widget, t)
  return <section className="fb-frame" style={{ ...cssBox(frame), zIndex: rank }} data-widget-id={id}
    aria-label={title} tabIndex={-1} data-selected={selected} data-target={target} data-locked={locked}>
    <div className="fb-head" title={readOnly ? title : t(locked ? '已锁定' : '拖动标题移动，双击改名')}>
      <Icon name={group ? 'stack' : icons[widget.type] || 'grid'} size={15}/>
      <h3>{title}</h3>
      {!readOnly&&!locked&&<ContentZoom {...{frame,t,busy,resize}} compact/>}
      {locked && readOnly && <Icon name="lock" size={14}/>}
      {!readOnly && <>
        <Tool aria-pressed={locked} label={t(locked ? '解锁组件' : '锁定组件')} icon={locked ? 'lock' : 'unlock'}
          disabled={busy} onClick={() => lock([frame], !locked)}/>
        <Tool label={t('组件操作')} data-popup="selection" icon="more" onClick={e => menu(e, frame)}/>
      </>}
    </div>
    <div className="fb-content" style={{zoom:frame.contentScale,'--fb-content-scale':frame.contentScale}}>{children}</div>
  </section>
}

function LayerList({ frames, t, readOnly, busy, lock, hide, locate, selected }) {
  return <div className="fb-list">
    {!frames.length && <span className="ob-meta">{t('这张画板还没有组件')}</span>}
    {frames.length > 1 && <span className="ob-meta">{t('按住 Shift 点选可增减选择。')}</span>}
    {[...frames].sort((a, b) => b.z - a.z).map(f => {
      const title = titleOf(f.widget, t)
      return <div className="fb-layer" key={f.id} data-hidden={f.hidden}>
        <Tool label={`${t(f.hidden ? '显示并定位组件' : '定位组件')} · ${title}`} disabled={f.hidden && (f.locked || busy || readOnly)}
          aria-pressed={selected.includes(f.id)} icon={f.group ? 'stack' : icons[f.widget.type] || 'grid'}
          onClick={event => locate(f, event)}><span>{title}</span>{f.hidden && <small>{t('已隐藏')}</small>}</Tool>
        {!readOnly && <>
          <Tool icon="eye" label={t(f.hidden ? '显示组件' : '隐藏组件')} aria-pressed={!f.hidden} disabled={busy || f.locked}
            onClick={() => hide([f], !f.hidden)}/>
          <Tool icon={f.locked ? 'lock' : 'unlock'} label={t(f.locked ? '解锁组件' : '锁定组件')}
            disabled={busy} onClick={() => lock([f], !f.locked)}/>
        </>}
      </div>
    })}
  </div>
}

function SizeForm({ frame, t, busy, save }) {
  return <form className="fb-size" onSubmit={event => {
    event.preventDefault()
    const values = [...new FormData(event.currentTarget)].map(([key, value]) => [key, Number(value)])
    save([{ id: frame.id, ...Object.fromEntries(values) }], '位置和尺寸')
  }}>
    {Object.entries({ x: 'X', y: 'Y', width: t('宽度'), height: t('高度') }).map(([key, label]) => {
      const position = key === 'x' || key === 'y'
      return <label key={key}>{label}<input className="ob-field" type="number" required step="any" name={key}
        defaultValue={frame[key]} min={position ? -MAX_COORD : 1} max={position ? MAX_COORD : MAX_SIZE}/></label>
    })}
    <button className="ob-btn ob-primary" type="submit" disabled={busy}>{t('保存')}</button>
  </form>
}

function Shortcuts({ t, readOnly }) {
  const shortcuts = [['平移画板', t('拖动空白处')], ['拖动任意位置平移', t('按住空格拖动')],
    ['多选', `Shift + ${t('单击')}`], ['框选组件', `Shift + ${t('拖动空白处')}`], ['选择全部组件', 'Ctrl + A'],
    ['缩放', `Ctrl + ${t('滚轮')}`], ['适配画板', 'Ctrl + 0'], ['实际大小', 'Ctrl + 1'], ['取消当前操作', 'Esc'], ['查看快捷键', '?']]
  if (!readOnly) shortcuts.push(['同时缩放组件和内容', `Shift + ${t('拖动角点')}`], ['暂时关闭吸附', `Alt + ${t('拖动')}`],
    ['微调位置', t('方向键')], ['移动 10 个单位', `⇧ + ${t('方向键')}`], ['放在画板中央', 'Enter'],
    ['复制', 'Ctrl + C'], ['粘贴', 'Ctrl + V'], ['创建副本', 'Ctrl + D'], ['编组', 'Ctrl + G'], ['取消编组', 'Ctrl + ⇧ + G'],
    ['撤销', 'Ctrl + Z'], ['重做', 'Ctrl + Y'], ['重命名组件', 'F2'], ['移除组件', 'Delete'])
  return <div className="fb-shortcuts">{shortcuts.map(([label, key]) => <div key={label}>{t(label)}<kbd>{key}</kbd></div>)}</div>
}

function useBoardView({ viewport, view, onView, frames, boards, side, setMenu, gesture }) {
  const [size, setSize] = React.useState({ width: 0, height: 0 })
  const [camera, setCamera] = React.useState(() => ({
    board: view?.board || 'main', x: view?.x ?? 24, y: view?.y ?? 24, zoom: view?.zoom || 1,
    selected: view?.selected || [], grid: view?.grid ?? true, snap: view?.snap ?? true,
    minimap: view?.minimap ?? false, sheets: view?.sheets || [],
  }))
  const current = React.useRef(camera), initialized = React.useRef(!!view?.zoom), lastJump = React.useRef(null)
  const notify = React.useRef(onView)
  React.useLayoutEffect(() => { notify.current = onView }, [onView])
  const change = React.useCallback(patch => {
    const next = { ...current.current, ...patch }
    current.current = next
    setCamera(next)
    notify.current?.(next)
  }, [])
  const switchBoard = (board, patch = {}) => {
    const { x, y, zoom, selected, board: from, sheets } = current.current
    if (board === from) { change(patch); return }
    const saved = sheets.find(v => v.board === board)
    const visible = frames.filter(f => f.board === board && !f.hidden)
    const target = saved || { board, selected: [], ...fitView(bounds(visible), size) }
    const history = sheets.filter(v => v.board !== from && v.board !== board && boards.some(b => b.id === v.board))
    if (boards.some(b => b.id === from)) history.push({ board: from, x, y, zoom, selected })
    change({ ...target, ...patch, sheets: history })
  }
  function locate(frame, nodeId) {
    setMenu(frame.hidden ? { kind: 'layers', x: 8, y: 8 } : null)
    // After unhiding a layer the previous render still has its hidden flag.
    const sheet = frames.filter(f => f.board === frame.board).map(f => f.id === frame.id ? frame : f)
    const selected = expandGroups(sheet, [frame.id])
    switchBoard(frame.board, { selected, ...fitView(frame, size, side ? 12 : 24) })
    if (!frame.hidden) requestAnimationFrame(() => {
      const section = [...(viewport.current?.querySelectorAll('.fb-frame') || [])].find(n => n.dataset.widgetId === frame.id)
      const node = nodeId && [...(section?.querySelectorAll('[data-path-node]') || [])].find(n => n.dataset.pathNode === nodeId)
      ;(node || section)?.focus({ preventScroll: true })
      node?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    })
  }
  React.useLayoutEffect(() => {
    const node = viewport.current
    const measure = () => setSize({ width: node.clientWidth, height: node.clientHeight })
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    measure()
    return () => observer.disconnect()
  }, [])
  React.useLayoutEffect(() => {
    if (!size.width || !size.height) return
    const board = boards.some(b => b.id === camera.board) ? camera.board : 'main'
    if (!initialized.current || camera.board !== board) {
      initialized.current = true
      const active = frames.filter(f => f.board === board && !f.hidden)
      change({ board, selected: expandGroups(active, camera.selected), ...fitView(bounds(active), size, side ? 12 : 24) })
    }
    if (!view?.jump) lastJump.current = null
    else if (lastJump.current !== view.jump) {
      lastJump.current = view.jump
      const target = frames.find(f => f.id === view.jump.widgetId)
      if (target) locate(target, view.jump.nodeId)
      else change({})
    }
  }, [view?.jump, size, frames, camera.board, boards])
  React.useEffect(() => {
    const node = viewport.current
    function wheel(event) {
      if (event.defaultPrevented || event.target.closest('.fb-popup,.fb-map')) return
      if (gesture.current) { event.preventDefault(); return }
      if (nativeControl(event.target)) {
        if (event.ctrlKey || event.metaKey) event.preventDefault()
        return
      }
      const v = current.current, amount = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? node.clientHeight : 1
      if (event.ctrlKey || event.metaKey) {
        event.preventDefault()
        change(zoomAt(v, localPoint(event, node), v.zoom * Math.exp(-event.deltaY * amount * .002)))
      } else if (node.contains(document.activeElement) && !event.target.closest('.fb-content')) {
        event.preventDefault()
        change({ x: v.x - (event.shiftKey ? event.deltaY : event.deltaX) * amount,
          y: v.y - (event.shiftKey ? event.deltaX : event.deltaY) * amount })
      }
    }
    node.addEventListener('wheel', wheel, { passive: false })
    return () => node.removeEventListener('wheel', wheel)
  }, [change])
  return { size, camera, change, switchBoard, locate }
}

export function FreeBoard({ t, project, library, readOnly, side, independent, renderWidget, act, open, dirty, mayLeaveField,
  view, onView, onDropRecords, designing, placing, onCancelPlace }) {
  const separate = !!(side && independent)
  return <Board key={`${project.id}.${separate}`} independent={separate} {...{ t, project, library, readOnly, side,
    renderWidget, act, open, dirty, mayLeaveField, view, onView, onDropRecords, designing, placing, onCancelPlace }}/>
}

function Board({ t, project, library, readOnly, side, independent, renderWidget, act, open, dirty, mayLeaveField,
  view, onView, onDropRecords, designing, placing, onCancelPlace }) {
  const { layout, records = [] } = project, components = library?.components || []
  const viewport = React.useRef(null), pending = React.useRef(false), gesture = React.useRef(null)
  const mounted = React.useRef(true)
  React.useLayoutEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  const [busy, setBusy] = React.useState(false), [menu, setMenu] = React.useState(null)
  const [hand, setHand] = React.useState(false), [space, setSpace] = React.useState(false)
  const [boxMode, setBoxMode] = React.useState(false)
  const [over, setOver] = React.useState(null), [preview, setPreview] = React.useState(null)
  const [clipboard, setClipboard] = React.useState(null), [notice, setNotice] = React.useState('')
  const memoryKey = `obv.recordDrop.${project.id}`
  const [remembered, setRemembered] = React.useState(() => {
    try { return localStorage.getItem(memoryKey) } catch { return null }
  })
  const frames = React.useMemo(() => projectFrames(layout, independent), [layout, independent])
  const boards = React.useMemo(() => boardsOf(layout, `${t('画板')} 1`), [layout, t])
  const { size, camera, change, switchBoard, locate } = useBoardView({ viewport, view, onView, frames, boards, side, setMenu, gesture })
  const { board, zoom } = camera, sheet = boards.find(b => b.id === board) || boards[0]
  const all = React.useMemo(() => frames.filter(f => f.board === board), [frames, board])
  const visible = React.useMemo(() => all.filter(f => !f.hidden), [all])
  const contents = React.useMemo(() => visible.map(f => renderWidget(f.widget)), [visible, renderWidget])
  const selected = preview?.selected || expandGroups(visible, camera.selected)
  const picked = visible.filter(f => selected.includes(f.id))
  const locked = picked.some(f => f.locked), editable = !readOnly && !busy
  const hasNote = items => items.some(f => f.widget.type === 'notes')
  const unsavedNote = dirty && hasNote(picked)
  const moving = preview?.frames || picked, selection = bounds(moving)
  const shown = preview?.frames ? visible.map(f => moving.find(m => m.id === f.id) || f) : visible
  const display = preview?.camera || camera
  const order = [...visible].sort((a, b) => a.z - b.z)
  const top = Math.max(0, ...all.map(f => f.z))
  const placingRecords = !!(!readOnly && !designing && placing?.length)
  const placementKey = placingRecords ? JSON.stringify(placing) : ''
  const historyBlocked = !editable || !!dirty
  const canUndo = !historyBlocked && !!project.history?.length
  const canRedo = !historyBlocked && !!project.redo?.length
  const options = ['cards', 'path', 'table', 'notes', 'timeline'].map(id => ({
    id, title: t(id === 'timeline' ? '时间线预设' : names[id]), icon: icons[id],
  }))
  const personal = components.map(c => ({ id: c.id, title: c.title, icon: icons[c.kind] || 'grid' }))
  const recordOptions = [{ id: 'individual', title: t('独立卡片'), icon: 'card' },
    { id: 'cards', title: t('组合为一组资料卡'), icon: 'stack' }, ...options.slice(1, 3)]
  const fit = (items = visible) => change(fitView(bounds(items), size, side ? 12 : 24))
  const outside = !!(size.width && size.height && visible.length && !visible.some(f => inView(f, camera, size)))
  const scale = target => change(zoomAt(camera, middle(size), target))
  const focus = () => viewport.current?.focus({ preventScroll: true })
  const close = () => { setMenu(null); focus() }
  const launch = key => { close(); open(key) }
  const boardPoint = e => localPoint(e, viewport.current)
  function popup(kind, data = {}) { setMenu({ x: 8, y: 8, ...data, kind }) }
  function toggle(kind) {
    if (menu?.kind === kind) close()
    else popup(kind)
  }
  React.useLayoutEffect(() => {
    if (placingRecords) {
      setMenu(null)
      setHand(false)
      setBoxMode(false)
      focus()
    }
  }, [placementKey])
  function remember(choice) {
    setRemembered(choice)
    try {
      if (choice) localStorage.setItem(memoryKey, choice)
      else localStorage.removeItem(memoryKey)
    } catch { /* A window without storage still remembers the choice until unmount. */ }
  }
  React.useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(''), 3200)
    return () => clearTimeout(timer)
  }, [notice])

  async function perform(payload) {
    if (readOnly || pending.current) return
    pending.current = true
    setBusy(true)
    try {
      const saved = await act(payload)
      if (saved && mounted.current) return saved
    } catch (error) {
      setNotice(error?.message || t('未能保存画板'))
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  async function save(next, reason, keepOpen = false) {
    const saved = await perform({ action: 'layout', layout: next, reason: t(reason) })
    if (saved && !keepOpen) close()
    return saved
  }
  const geometry = (changes, reason, keepOpen) => changes.length && save(patchFrames(layout, changes, independent), reason, keepOpen)
  function resize(frame,contentScale){
    if(!editable||frame.locked||!Number.isFinite(contentScale)||frame.contentScale===contentScale)return
    return geometry([{id:frame.id,contentScale}], '缩放组件内容',true)
  }
  async function history(action) {
    if (action === 'undo' ? !canUndo : !canRedo) return
    if (await perform({ action })) close()
  }
  function lock(items, value) {
    if (dirty && value && hasNote(items)) { setNotice(t('先保存或取消笔记修改')); return }
    const ids = new Set(items.map(f => f.id))
    const widgets = layout.widgets.map(w => ids.has(w.id) ? { ...w, locked: value } : w)
    save({ ...layout, widgets }, value ? '锁定组件' : '解锁组件', menu?.kind === 'layers')
  }
  async function hide(items, value) {
    if (items.some(f => f.locked)) return
    const changes = items.map(f => ({ id: f.id, hidden: value }))
    const saved = await geometry(changes, value ? '隐藏组件' : '显示组件', menu?.kind === 'layers')
    if (saved && value) change({ selected: selected.filter(id => !items.some(f => f.id === id)) })
    return saved
  }
  async function locateWidget(frame, event) {
    if (frame.hidden) {
      if (readOnly || frame.locked || busy) return
      const saved = await hide([frame], false)
      if (!saved?.layout) return
      frame = projectFrames(saved.layout, independent).find(f => f.id === frame.id)
      if (!frame || frame.hidden) return
    } else if (modifying(event)) {
      change({ selected: selectFrames(visible, selected, [frame.id], true) })
      return
    }
    locate(frame)
  }
  function group(clear) {
    if (locked || (clear ? !picked.some(f => f.group) : groupBoxes(picked).length < 2)) return
    const group = clear ? '' : freshId()
    geometry(picked.map(f => ({ id: f.id, group })), clear ? '取消编组' : '编组')
  }
  async function moveTo(board) {
    if (locked || !board) return
    if (await geometry(picked.map(f => ({ ...f, board })), '移动到画板')) {
      switchBoard(board, { selected, ...fitView(bounds(picked), size) })
    }
  }
  async function remove() {
    if (unsavedNote || locked || !picked.length) return
    if (await save(removeFrames(layout, selected), '移除组件')) change({ selected: [] })
  }
  function rename(f) {
    if (!editable || f.locked) return
    const title = titleOf(f.widget, t)
    popup('rename', { id: f.id, original: title, text: title, ...toScreen(f, camera) })
  }
  async function saveTitle(event) {
    event.preventDefault()
    const title = menu.text.trim()
    if (!title || !editable) return
    if (menu.kind === 'rename') {
      const widget = layout.widgets.find(w => w.id === menu.id)
      if (!widget || widget.locked || titleOf(widget, t) !== menu.original) { setNotice(t('画板已更新，请重试')); return }
      const widgets = layout.widgets.map(w => w === widget ? { ...w, title } : w)
      await save({ ...layout, widgets }, '重命名组件')
    } else if (menu.kind === 'newBoard') {
      const id = freshId()
      if (await save({ ...layout, boards: [...boards, { id, title }] }, '添加画板')) {
        switchBoard(id, { selected: [], ...fitView(null, size) })
      }
    } else {
      if (sheet.title !== menu.original) { setNotice(t('画板已更新，请重试')); return }
      await save({ ...layout, boards: boards.map(b => b.id === board ? { ...b, title } : b) }, '重命名画板')
    }
  }
  const canDeleteBoard = board !== 'main' && !layout.widgets.some(w => w.board === board || w.side?.board === board)
  async function deleteBoard() {
    if (canDeleteBoard && await save({ ...layout, boards: boards.filter(b => b.id !== board) }, '删除画板')) switchBoard('main')
  }
  function newBoard() {
    if (boards.length >= boardLimit) { setNotice(t('画板已满')); return }
    popup('newBoard', { text: `${t('画板')} ${boards.length + 1}` })
  }
  function copy() {
    if (!picked.length) return
    setClipboard({ frames: picked, count: 0 })
    setNotice(t('已复制组件'))
    close()
  }
  async function append(widgets, reason) {
    if (!widgets.length) return
    if (layout.widgets.length + widgets.length > widgetLimit) {
      setNotice(`${t('组件数量将超过上限')} · ${widgetLimit}`)
      return
    }
    const saved = await save({ ...layout, widgets: [...layout.widgets, ...widgets] }, reason)
    if (!saved?.layout) return
    const added = projectFrames(saved.layout, independent).slice(layout.widgets.length)
    const ids = added.map(f => f.id)
    change({ selected: ids, ...revealCamera(camera, bounds(added), size, side ? 12 : 24) })
    return ids
  }
  async function paste(duplicate = false) {
    const source = duplicate ? picked : clipboard?.frames
    if (!source?.length || !editable) return
    if (!source.every(f => frames.some(item => item.id === f.id))) { setNotice(t('画板已更新，请重试')); return }
    const count = duplicate ? 1 : clipboard.count + 1
    const offset = { x: 24 * count, y: 24 * count }
    const items = duplicateWidgets(source, { board, top, independent, offset, newId: freshId })
    if (await append(items, duplicate ? '创建副本' : '粘贴') && !duplicate) setClipboard({ ...clipboard, count })
  }
  async function insert(choice, point, ids, store = false) {
    if (!editable || (designing && ids)) return
    if (ids && recordIdsOf(ids, records).length !== ids.length) { setNotice(t('请选择当前工程中的资料')); return }
    const widgets = placeWidgets(choice, { point, center: toBoard(middle(size), camera), offset: ids ? 0 : visible.length % 5 * GRID,
      ids, components, board, top, independent })
    const added = await append(widgets, ids ? '放置资料' : '添加组件')
    if (added && ids) {
      if (store) remember(choice)
      onDropRecords?.(ids, added)
    }
  }
  async function placeRecords(value, point, targetId, choose) {
    if (!editable || designing) return
    const ids = recordIdsOf(value, records)
    if (!ids.length) { setNotice(t('请选择当前工程中的资料')); return }
    if (targetId) {
      const target = visible.find(f => f.id === targetId)
      if (!target || target.locked) { setNotice(t('请先解锁组件')); return }
      const next = bindRecords(target.widget, ids, records)
      if (next.noteStyle?.references?.length > 256) { setNotice(t('便签最多关联 256 条资料')); return }
      if (JSON.stringify(next) === JSON.stringify(target.widget)) setNotice(t('资料已在组件内'))
      else {
        const widgets = layout.widgets.map(w => w.id === targetId ? next : w)
        if (!await save({ ...layout, widgets }, '放置资料')) return
      }
      change({ selected: expandGroups(visible, [targetId]) })
      onDropRecords?.(ids, [targetId])
      return
    }
    if (layout.widgets.length >= widgetLimit) {
      setNotice(t('组件已满。请点已有组件加入资料，或先移除不用的组件。'))
      return
    }
    const world = point && toBoard(point, camera)
    if (!choose && [...recordOptions, ...personal].some(o => o.id === remembered) &&
        !(remembered === 'individual' && layout.widgets.length + ids.length > widgetLimit)) {
      return insert(remembered, world, ids)
    } else popup('placement', { ...(point || middle(size)), world, ids, remember: false })
  }
  function dragOver(e) {
    const types = e.dataTransfer.types
    if (!editable || (!types.includes(widgetMime) && (designing || !types.includes(recordMime)))) return
    e.preventDefault()
    e.stopPropagation()
    const id = types.includes(recordMime) && e.target.closest('.fb-frame')?.dataset.widgetId
    e.dataTransfer.dropEffect = visible.some(f => f.id === id && f.locked) ? 'none' : 'copy'
    setOver(id || 'board')
  }
  function drop(e) {
    setOver(null)
    if (!editable) return
    const type = e.dataTransfer.getData(widgetMime), ids = e.dataTransfer.getData(recordMime)
    if (!type && !ids) return
    e.preventDefault()
    e.stopPropagation()
    const point = boardPoint(e)
    if (type && [...options, ...personal].some(o => o.id === type)) insert(type, toBoard(point, camera))
    else if (ids) placeRecords(ids, point, e.target.closest('.fb-frame')?.dataset.widgetId, e.altKey)
  }

  function selectForMenu(event, frame) {
    if (!selected.includes(frame.id)) change({ selected: expandGroups(visible, [frame.id]) })
    popup('selection', boardPoint(event))
  }
  function begin(event) {
    if (gesture.current || ![0, 1].includes(event.button) || event.target.closest('.fb-map,.fb-popup,.fb-empty button')) return
    const point = boardPoint(event), world = toBoard(point, camera)
    const id = event.target.closest('.fb-frame')?.dataset.widgetId
    const edge = event.target.closest('[data-resize]')?.dataset.resize
    const forcePan = event.button === 1 || space || (hand && !placingRecords)
    const background = !id && !edge && !nativeControl(event.target)
    const pan = forcePan || placingRecords || (background && !boxMode && !modifying(event))
    if (!pan && (event.target.closest('.fb-content') || nativeControl(event.target))) return
    if (!pan && busy) return
    if (event.pointerType === 'mouse' && event.detail > 1) return
    event.preventDefault()
    event.stopPropagation()
    focus()
    let kind = 'box', items = picked
    if (pan) kind = placingRecords && !forcePan ? 'place' : 'pan'
    else if (edge || id) {
      if (!edge) {
        const ids = selected.includes(id) && !modifying(event) ? selected : selectFrames(visible, selected, [id], modifying(event))
        change({ selected: ids })
        if (!ids.includes(id)) return
        items = visible.filter(f => ids.includes(f.id))
      }
      if (!editable || !items.length || items.some(f => f.locked)) return
      kind = 'frame'
    }
    const capture = event.target
    capture.setPointerCapture(event.pointerId)
    gesture.current = { kind, pointer: event.pointerId, capture, point, world, items, camera, edge, id, forcePan,
      revision: project.revision, placementKey, alt: event.altKey, toggle: modifying(event), others: visible.filter(f => !items.includes(f)) }
  }
  function updateGesture(event, start) {
    const point = boardPoint(event), dx = point.x - start.point.x, dy = point.y - start.point.y
    if (!start.moved && Math.hypot(dx, dy) < 3) return null
    start.moved = true
    if (start.kind === 'pan' || start.kind === 'place') return { camera: { ...start.camera, x: start.camera.x + dx, y: start.camera.y + dy } }
    if (start.kind === 'box') {
      const rect = marquee(start.world, toBoard(point, start.camera))
      return { rect, selected: selectFrames(visible, start.camera.selected, inMarquee(visible, rect), start.toggle) }
    }
    const { zoom, grid, snap } = start.camera
    if (start.edge?.length===2 && event.shiftKey) return { frames: scaleFrames(start.items,{x:dx/zoom,y:dy/zoom},start.edge), proportional:true }
    return transformFrames(start.items, { x: dx / zoom, y: dy / zoom }, {
      edge: start.edge, others: start.others, zoom, grid: grid && !event.altKey, snap: snap && !event.altKey,
    })
  }
  function move(event) {
    const start = gesture.current
    if (start?.pointer !== event.pointerId) return
    const result = updateGesture(event, start)
    if (result) setPreview(result)
  }
  function cancelGesture(event) {
    const start = gesture.current
    if (!start || (event && event.pointerId !== start.pointer)) return
    gesture.current = null
    if (start.capture.hasPointerCapture(start.pointer)) start.capture.releasePointerCapture(start.pointer)
    setPreview(null)
  }
  async function end(event) {
    const start = gesture.current
    if (start?.pointer !== event.pointerId) return
    const result = updateGesture(event, start)
    gesture.current = null
    if (start.camera.board !== board || start.placementKey !== placementKey) { setPreview(null); return }
    if (start.kind === 'place' && !result) {
      if (project.revision !== start.revision) setNotice(t('画板已更新，请重试'))
      else await placeRecords(placing, start.point, start.id, start.alt || event.altKey)
    } else if (result?.frames) {
      if (project.revision !== start.revision) setNotice(t('画板已更新，请重试'))
      else {
        setPreview(result)
        await geometry(result.frames, result.proportional ? '同时缩放组件和内容' : start.edge ? '调整尺寸' : '移动组件')
      }
    } else if (result?.camera) change({ x: result.camera.x, y: result.camera.y })
    else if (result?.rect) change({ selected: result.selected })
    else if (!start.toggle && (start.kind === 'box'||start.kind==='pan'&&!start.forcePan)) change({ selected: [] })
    else if (!start.toggle && start.kind === 'frame' && start.id) change({ selected: expandGroups(visible, [start.id]) })
    setPreview(null)
  }
  function doubleClick(e) {
    if (!editable || placingRecords || hand || space || nativeControl(e.target) || e.target.closest('.fb-content,.fb-popup,.fb-map,.fb-handle')) return
    const id = e.target.closest('.fb-frame')?.dataset.widgetId
    if (id) rename(visible.find(f => f.id === id))
    else {
      const point = boardPoint(e)
      popup('insert', { ...point, world: toBoard(point, camera) })
    }
  }
  function onKey(e) {
    if (e.defaultPrevented || e.nativeEvent.isComposing || e.target.closest('.fb-content')) return
    const command = e.metaKey || e.ctrlKey, key = e.key.toLowerCase()
    const stop = () => { e.preventDefault(); e.stopPropagation() }
    if (key === 'escape') {
      if (gesture.current) cancelGesture()
      else if (menu) close()
      else if (placingRecords) onCancelPlace?.()
      else if (hand) setHand(false)
      else if (boxMode) setBoxMode(false)
      else if (selected.length) change({ selected: [] })
      else return
      stop()
      return
    }
    if (gesture.current || e.target.closest('input,textarea,select,[contenteditable="true"],.fb-popup')) return
    if (key === '?' && !command && !e.altKey) { stop(); if (!e.repeat) toggle('shortcuts'); return }
    if (key === ' ' && !e.target.closest('button')) { stop(); setSpace(true); return }
    if (command && ['=', '+', '-', '0', '1'].includes(key)) {
      stop()
      if (key === '0') fit()
      else scale(key === '1' ? 1 : zoom * (key === '-' ? .8 : 1.25))
      return
    }
    if (placingRecords) {
      if (key === 'enter' && !command && !e.target.closest('button,a')) {
        stop()
        if (!menu && !busy && !e.repeat) placeRecords(placing, null, null, e.altKey)
      }
      return
    }
    if (command && key === 'a') { stop(); change({ selected: visible.map(f => f.id) }); return }
    if (readOnly) return
    if (command && ['z', 'y', 'd', 'g', 'v', 'c'].includes(key)) {
      if (key === 'c' && (!picked.length || window.getSelection()?.toString())) return
      if (key === 'v' && !clipboard) return
      stop()
      if (busy || e.repeat) return
      if (key === 'z' || key === 'y') history(key === 'y' || e.shiftKey ? 'redo' : 'undo')
      if (key === 'c') copy()
      if (key === 'v' || key === 'd') paste(key === 'd')
      if (key === 'g') group(e.shiftKey)
      return
    }
    if (!picked.length || locked || busy || command || e.altKey || nativeControl(e.target)) return
    if (key === 'f2' && picked.length === 1) { stop(); rename(picked[0]); return }
    if (key === 'delete' || key === 'backspace') { stop(); popup('remove'); return }
    const direction = { arrowup: [0, -1], arrowdown: [0, 1], arrowleft: [-1, 0], arrowright: [1, 0] }[key]
    if (direction) {
      stop()
      const step = e.shiftKey ? 10 : 1
      const moved = transformFrames(picked, { x: direction[0] * step, y: direction[1] * step }).frames
      geometry(moved, '移动组件').then(saved => {
        if (saved && size.width && size.height && !moved.some(f => inView(f, camera, size)))
          change(revealCamera(camera, bounds(moved), size, side ? 12 : 24))
      })
    }
  }

  const popupNames = {
    insert: '添加组件', placement: '放置资料', settings: '画板选项', layers: '图层', selection: '组件操作',
    size: '位置和尺寸', rename: '重命名组件', remove: '移除组件', newBoard: '新建画板', boardTitle: '重命名画板',
    deleteBoard: '删除画板', shortcuts: '快捷键',
  }
  function palette(items, placement, limitCards = false) {
    return <div className="fb-list fb-palette">{items.map(({ id, title, icon }) =>
      <Tool label={title} icon={icon} key={id} disabled={!editable || (limitCards && id === 'individual')} draggable={!placement && editable}
        onDragStart={event => {
          event.dataTransfer.effectAllowed = 'copy'
          event.dataTransfer.setData(widgetMime, id)
          event.currentTarget.closest('.fb-popup').dataset.dragging = 'true'
        }} onDragEnd={event => {
          const popup = event.currentTarget.closest('.fb-popup')
          if (popup) delete popup.dataset.dragging
          setOver(null)
        }} onClick={() => insert(id, menu.world, placement ? menu.ids : undefined, menu.remember)}>
        <span>{title}</span>
      </Tool>)}</div>
  }
  function selectionTools() {
    const count = groupBoxes(picked).length
    return <div className="fb-list">
      <Tool icon="expand" label={t('聚焦选中组件')} onClick={() => { fit(picked); close() }}>{t('聚焦选中组件')}</Tool>
      {!readOnly && !locked && picked.length===1 && <div className="fb-zoom-panel">
        <strong>{t('缩放组件内容')}</strong>
        <ContentZoom frame={picked[0]} {...{t,busy,resize}}/>
        <span className="ob-meta">{t('按住 Shift 拖动角点，可同时缩放组件和内容。')}</span>
      </div>}
      {!readOnly && <>
        <div className="fb-grid">
          <Tool label={t('复制')} icon="copy" onClick={copy}>{t('复制')}</Tool>
          <Tool label={t('创建副本')} disabled={busy} onClick={() => paste(true)}>{t('创建副本')}</Tool>
          {picked.length === 1 && <>
            <Tool label={t('重命名组件')} icon="edit" disabled={locked || busy} onClick={() => rename(picked[0])}>{t('重命名组件')}</Tool>
            <Tool label={t('位置和尺寸')} disabled={locked || busy} onClick={() => popup('size')}>{t('位置和尺寸')}</Tool>
          </>}
          {Object.entries(layers).map(([action, label]) => <Tool key={action} label={t(label)} disabled={locked || busy}
            onClick={() => geometry(changeLayer(all, selected, action), label)}>{t(label)}</Tool>)}
          <Tool label={t('编组')} disabled={locked || busy || count < 2} onClick={() => group(false)}>{t('编组')}</Tool>
          <Tool label={t('取消编组')} disabled={locked || busy || !picked.some(f => f.group)} onClick={() => group(true)}>{t('取消编组')}</Tool>
        </div>
        {count > 1 && <>
          <span className="ob-meta">{t('对齐与分布')}</span>
          <div className="fb-grid">{Object.entries(alignments).map(([action, label]) =>
            <Tool key={action} label={t(label)} disabled={locked || busy || (action.startsWith('space') && count < 3)}
              onClick={() => geometry(arrangeFrames(picked, action), label)}>{t(label)}</Tool>)}</div>
        </>}
        {boards.length > 1 && <select className="ob-field" value="" disabled={locked || busy} aria-label={t('移动到画板')}
          onChange={event => moveTo(event.target.value)}>
          <option disabled value="">{t('移动到画板')}</option>
          {boards.filter(b => b.id !== board).map(b => <option key={b.id} value={b.id}>{b.title}</option>)}
        </select>}
        <div className="fb-grid">
          <Tool icon={locked ? 'unlock' : 'lock'} label={t(locked ? '解锁组件' : '锁定组件')} disabled={busy}
            onClick={() => lock(picked, !locked)}>{t(locked ? '解锁组件' : '锁定组件')}</Tool>
          <Tool icon="eye" label={t('隐藏组件')} disabled={locked || busy} onClick={() => hide(picked, true)}>{t('隐藏组件')}</Tool>
        </div>
        <Tool icon="trash" className="fb-remove" label={t('移除组件')} disabled={locked || busy} onClick={() => popup('remove')}>{t('移除组件')}</Tool>
      </>}
    </div>
  }
  function popupContents() {
    const kind = menu.kind
    if (kind === 'layers') return <LayerList frames={readOnly ? visible : all} {...{ t, readOnly, busy, lock, hide, selected, locate: locateWidget }}/>
    if (kind === 'shortcuts') return <Shortcuts t={t} readOnly={readOnly}/>
    if (kind === 'selection') return picked.length ? selectionTools() : null
    if (kind === 'size') return picked.length === 1 && <SizeForm t={t} frame={picked[0]} busy={busy || locked} save={geometry}/>
    if (kind === 'insert' || kind === 'placement') {
      const placement = kind === 'placement'
      const limitCards = placement && layout.widgets.length + menu.ids.length > widgetLimit
      return <>
        {placement ? <label className="fb-check"><input type="checkbox" checked={menu.remember}
          onChange={e => setMenu({ ...menu, remember: e.target.checked })}/>{t('记住选择')}</label> :
          <span className="ob-meta">{t('点击添加或拖到画板')}</span>}
        {limitCards && <p className="ob-meta">{t('独立卡片需要的组件太多。可合并成一组资料卡，或减少所选资料。')}</p>}
        {palette(placement ? recordOptions : options, placement, limitCards)}
        {!!personal.length && <><span className="ob-meta">{t('个人预设')}</span>{palette(personal, placement)}</>}
        {!placement && !designing && <Tool label={t('组件库')} icon="grid" onClick={() => launch('widgets')}>{t('组件库')}</Tool>}
      </>
    }
    if (kind === 'settings') return <div className="fb-list">
      {!readOnly && <>
        <Tool icon="plus" label={t('添加画板')} disabled={busy} onClick={newBoard}>{t('添加画板')}</Tool>
        <Tool icon="edit" label={t('重命名画板')} disabled={busy}
          onClick={() => popup('boardTitle', { text: sheet.title, original: sheet.title })}>{t('重命名画板')}</Tool>
        {board !== 'main' && <Tool icon="trash" label={t(canDeleteBoard ? '删除画板' : '请先移走主区和侧栏中的组件')}
          disabled={!canDeleteBoard || busy} onClick={() => popup('deleteBoard')}>{t('删除画板')}</Tool>}
        {!designing && <Tool icon="columns" label={t('面板预设')} onClick={() => launch('templates')}>{t('面板预设')}</Tool>}
        {clipboard && <Tool label={t('粘贴')} icon="copy" disabled={busy} onClick={() => paste()}>{t('粘贴')}</Tool>}
        <div className="fb-grid">
          <Tool icon="undo" label={t('撤销')} disabled={!canUndo} onClick={() => history('undo')}>{t('撤销')}</Tool>
          <Tool icon="undo" className="fb-redo" label={t('重做')} disabled={!canRedo} onClick={() => history('redo')}>{t('重做')}</Tool>
        </div>
        <label className="fb-check"><input type="checkbox" checked={camera.grid} onChange={e => change({ grid: e.target.checked })}/>{t('网格吸附')}</label>
        <label className="fb-check"><input type="checkbox" checked={camera.snap} onChange={e => change({ snap: e.target.checked })}/>{t('智能吸附')}</label>
        {remembered && !designing && <Tool icon="refresh" label={t('重置资料放置方式')} onClick={() => remember(null)}>{t('重置资料放置方式')}</Tool>}
      </>}
      <Tool label={t('快捷键')} onClick={() => popup('shortcuts')}>{t('快捷键')}</Tool>
    </div>
    if (kind === 'remove' || kind === 'deleteBoard') {
      const removing = kind === 'remove'
      return <>
        <p>{t(removing ? layout.sideIndependent ? '从主区和侧栏移除选中的组件？资料仍会保留在工程中。' : '移除选中的组件？资料仍会保留在工程中。' : '删除这张空画板？')}</p>
        {removing&&independent&&<button type="button" className="ob-btn" disabled={busy||locked} onClick={()=>hide(picked,true)}>{t('仅在侧栏隐藏')}</button>}
        {removing && picked.some(f => f.widget.type === 'notes' && f.widget.content) && <p>{t('选中的便签内容也会移除。')}</p>}
        {removing && unsavedNote && <p>{t('先保存或取消笔记修改')}</p>}
        <div className="fb-grid"><button className="ob-btn" type="button" onClick={close}>{t('取消')}</button>
          <button className="ob-btn fb-remove" type="button" disabled={busy || (removing && (unsavedNote || locked))}
            onClick={removing ? remove : deleteBoard}>{t(removing ? '移除' : '删除画板')}</button></div>
      </>
    }
    return <form className="fb-list" onSubmit={saveTitle}>
      <input className="ob-field" aria-label={t(kind === 'rename' ? '组件名称' : '画板名称')} autoFocus required maxLength={64}
        onFocus={e => e.target.select()} value={menu.text} onChange={e => setMenu({ ...menu, text: e.target.value })}
        onKeyDown={e => { if (e.key === 'Enter' && e.nativeEvent.isComposing) e.preventDefault() }}/>
      <button className="ob-btn ob-primary" type="submit" disabled={!menu.text.trim() || busy}>{t('保存')}</button>
    </form>
  }

  const grid = GRID * display.zoom
  const spaceBetween = grid * 2 ** Math.max(0, Math.ceil(Math.log2(8 / grid)))
  const gridStyle = camera.grid ? {
    backgroundSize: `${spaceBetween}px ${spaceBetween}px`,
    backgroundPosition: `${display.x - spaceBetween / 2}px ${display.y - spaceBetween / 2}px`,
  } : { backgroundImage: 'none' }
  const aim = placingRecords ? 'place' : hand || space ? 'hand' : boxMode ? 'select' : 'auto'
  const showHandles = !readOnly && !locked && !preview?.rect && !placingRecords && selection
  const percentage = `${Number((display.zoom * 100).toFixed(display.zoom < .01 ? 3 : 0))}%`
  return <div className="fb-board" aria-label={t('自由画板')} aria-busy={busy} role="region" onKeyDown={onKey} data-readonly={!!readOnly}
    onKeyUp={e => { if (e.key === ' ') setSpace(false) }}
    onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setSpace(false) }}
    onPointerDownCapture={e => {
      if (menu && !e.target.closest('.fb-popup,[data-popup]')) setMenu(null)
    }}>
    <div className="fb-bar fb-top">
      <select className="ob-field fb-switch" aria-label={t('切换画板')} value={board} title={sheet.title}
        onChange={e => { if (mayLeaveField && !mayLeaveField()) return; close(); switchBoard(e.target.value) }}>
        {boards.map(b => <option value={b.id} key={b.id}>{b.title}</option>)}
      </select>
      {!readOnly && <>
        <Tool className="fb-wide" icon="plus" label={t('添加画板')} disabled={busy} onClick={newBoard}/>
        <Tool className="fb-add" icon="plus" label={t('添加组件')} data-popup="insert" aria-expanded={menu?.kind === 'insert'}
          disabled={busy} onClick={() => toggle('insert')}>{t('组件')}</Tool>
        {!designing && <Tool icon="book" label={t('添加资料')} onClick={() => launch('record')}>{t('资料')}</Tool>}
      </>}
      <span className="fb-spacer"/>
      {!readOnly && <>
        <Tool className="fb-wide" icon="undo" label={t('撤销')} disabled={!canUndo} onClick={() => history('undo')}/>
        <Tool className="fb-wide fb-redo" icon="undo" label={t('重做')} disabled={!canRedo} onClick={() => history('redo')}/>
        {!designing && <Tool className="fb-wide" icon="columns" label={t('面板预设')} onClick={() => launch('templates')}>{t('面板预设')}</Tool>}
      </>}
      <Tool icon="stack" label={t('图层')} data-popup="layers" aria-expanded={menu?.kind === 'layers'} onClick={() => toggle('layers')}/>
      <Tool icon="more" label={t('画板选项')} data-popup="settings" aria-expanded={menu?.kind === 'settings'} onClick={() => toggle('settings')}/>
    </div>
    {placingRecords && <div className="fb-placing" role="status">
      <span>{placing.length} {t('条资料')}<span className="fb-wide"> · {t('点击空白处放置，或点组件加入资料。拖动可平移。')}</span></span>
      <Tool label={t('放在画板中央')} disabled={busy} onClick={e => placeRecords(placing, null, null, e.altKey)}>{t('放在画板中央')}</Tool>
      <Tool label={t('取消')} icon="close" onClick={() => { close(); onCancelPlace?.() }}><span className="fb-wide">{t('取消')}</span></Tool>
    </div>}
    <div className="fb-viewport" ref={viewport} tabIndex={0} aria-label={t('自由画板')} style={gridStyle}
      data-board-zoom={display.zoom} data-aim={aim} data-dragging={!!preview} data-over={over === 'board'}
      onPointerDownCapture={begin} onPointerMove={move} onPointerUp={end} onPointerCancel={cancelGesture}
      onLostPointerCapture={cancelGesture} onDoubleClick={doubleClick} onDragOver={dragOver} onDrop={drop}
      onDropCapture={() => setOver(null)} onDragEndCapture={() => setOver(null)}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null) }}>
      {outside && !preview && !menu && !placingRecords && <div className="fb-empty">
        <strong>{t('组件在当前视野之外')}</strong>
        <button className="ob-btn ob-primary" type="button" onClick={() => { fit(); focus() }}>
          <Icon name="expand" size={15}/>{t('找回画板上的组件')}<kbd>Ctrl + 0</kbd>
        </button>
      </div>}
      {!visible.length && !placingRecords && <div className="fb-empty">
        <Icon name="stack" size={24}/>
        {all.length && !readOnly ? <>
          <strong>{t('组件已隐藏')}</strong>
          <button className="ob-btn" type="button" data-popup="layers" onClick={() => toggle('layers')}>{t('查看图层')}</button>
        </> : readOnly ? <strong>{t(all.length ? '组件已隐藏' : '这张画板还没有组件')}</strong> : <>
          <strong>{t(designing ? '拖入组件，或双击空白处添加' : '拖入资料，或双击空白处添加组件')}</strong>
          <div className="ob-flex"><button className="ob-btn ob-primary" type="button" data-popup="insert" onClick={() => toggle('insert')}>
            <Icon name="plus" size={15}/>{t('添加组件')}</button>
            {!designing && <button className="ob-btn" type="button" onClick={() => launch('record')}>{t('添加资料')}</button>}
          </div>
        </>}
      </div>}
      <div className="fb-world" style={{ transform: `translate(${display.x}px,${display.y}px) scale(${display.zoom})` }}>
        {shown.map((frame, index) => <Frame key={frame.id} frame={frame} rank={order.indexOf(visible[index])}
          selected={selected.includes(frame.id)} target={over === frame.id} menu={selectForMenu} {...{ t, readOnly, busy, lock, resize }}>
          {contents[index]}
        </Frame>)}
      </div>
      {showHandles && <div className="fb-selection" style={cssBox(toScreen(selection, display))}>
        {handles.map(edge => <span key={edge} data-resize={edge} className="fb-handle" title={t(edge.length===2?'拖动调整大小，按住 Shift 拖动可连同内容一起缩放':'调整尺寸')}/>)}
        {preview?.frames && <span className="fb-measure">{Math.round(selection.width)} × {Math.round(selection.height)}{preview.proportional&&picked.length===1&&` · ${Math.round(preview.frames[0].contentScale*100)}%`}</span>}
      </div>}
      {preview?.rect && <div className="fb-marquee" style={cssBox(toScreen(preview.rect, display))}/>}
      {preview?.guides?.x != null && <i className="fb-guide" style={{ left: preview.guides.x * zoom + display.x, top: 0, height: '100%' }}/>}
      {preview?.guides?.y != null && <i className="fb-guide" style={{ top: preview.guides.y * zoom + display.y, left: 0, width: '100%' }}/>}
      {camera.minimap && !!shown.length && !!size.width && !!size.height && <Overview frames={shown} view={display}
        size={size} selected={selected} onChange={change} t={t}/>}
      {menu && <Popup key={menu.kind} anchor={menu} size={size} label={t(popupNames[menu.kind])}
        close={{ label: t('关闭'), run: close }}>{popupContents()}</Popup>}
      {notice && <div role="status" className="fb-notice">{notice}</div>}
    </div>
    <div className="fb-bar fb-bottom">
      <Tool label={t('拖动任意位置平移')} aria-pressed={hand || space} disabled={placingRecords}
        onClick={() => { setHand(!hand); setBoxMode(false) }}>
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M7 13V5a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v8c0 4-2 7-7 7-3 0-4.5-1.7-6-4l-3-5c-1-1.7 1-3 2.4-1.7z"/>
        </svg>
      </Tool>
      <Tool label={t('框选组件')} aria-pressed={boxMode} disabled={placingRecords}
        onClick={() => {setHand(false);setBoxMode(!boxMode)}}><Icon name="marquee" size={15}/><span className="fb-wide">{t('框选')}</span></Tool>
      {picked.length > 0 && <Tool icon="settings" data-popup="selection" label={t('组件操作')} aria-expanded={menu?.kind === 'selection'}
        onClick={() => toggle('selection')}><span className="fb-wide">{t('已选')}</span>{picked.length}</Tool>}
      <span className="fb-spacer"/>
      {!placingRecords&&<button type="button" className="fb-pan-hint ob-meta" data-popup="shortcuts" aria-label={t('查看快捷键')}
        aria-expanded={menu?.kind === 'shortcuts'} title={t('查看快捷键')} onClick={() => toggle('shortcuts')}>
        <span>{t(hand||space?'拖动任意位置平移':boxMode?'拖动空白处框选组件':'拖动空白处平移，按住 Shift 拖动可框选')}</span><kbd>?</kbd>
      </button>}
      <Tool label={t('缩小')} disabled={zoom <= .00001} onClick={() => scale(zoom * .8)}>−</Tool>
      <Tool className="fb-percent" label={t('实际大小')} onClick={() => scale(1)}>{percentage}</Tool>
      <Tool label={t('放大')} icon="plus" disabled={zoom >= 4} onClick={() => scale(zoom * 1.25)}/>
      <Tool label={t('适配画板')} icon="expand" onClick={() => fit()}/>
      <Tool label={t('缩略图')} icon="grid" aria-pressed={camera.minimap} onClick={() => change({ minimap: !camera.minimap })}/>
    </div>
  </div>
}
