import { cleanPath } from '../server/path.js'
import { composing, keyStep } from './board-math.js'
import { useInspector } from './inspector.js'
import { kindOf } from './record-view.js'
import { appendRecords, arrange, connect, connectedIds, diagramPath, directions, distance, editEdge, editNode, extend, insertNode, moveNodes, nodeInfo,
  nodeMaterials, offset, pathFrame, pathPoint, pathScroll, readDrop, references, removeNodes, route, snapDirection, unplaced, withinBox } from './path-model.js'
import { Button, EdgeTools, LayoutOptions, NodeTools, RecordChoice, RecordRow, recordMime, useMaterialInfo } from './path-tools.jsx'
import styles from './path.css'

export const pathEnglish = {
  '路径图': 'Path diagram', '添加节点': 'Add node', '在路径末尾添加节点': 'Append a node to the path', '添加起点': 'Start a path', '节点': 'Node', '节点详情': 'Node details',
  '节点标签': 'Node label', '编辑标签和日期': 'Edit label and date', '节点日期': 'Node date', '编辑': 'Edit',
  '移除节点和相邻连线，保留资料': 'Remove this node and its connections. Keep records.',
  '移除选中的节点和相邻连线？资料仍会保留。': 'Remove the selected nodes and their connections? Records will be kept.',
  '移除这段连线？两端节点仍会保留。': 'Remove this connection? Both nodes will be kept.',
  '节点操作提示': 'Node controls', '确认移除': 'Confirm removal', '布局与样式': 'Layout and style',
  '延伸': 'Extend', '连接': 'Connect', '资料与引用': 'Records and links',
  '节点链接': 'Node link', '拖到便签以关联此节点': 'Drag onto a note to link this node',
  '待安排': 'Unplaced', '排入路径': 'Add to path', '全部排入': 'Append all', '关联资料': 'Link record',
  '解除节点关联': 'Unlink record', '部分关联资料当前不可见': 'Some linked records are currently hidden',
  '拖入资料，或双击空白处添加节点。': 'Drop records here or double-click to add a node.',
  '添加资料后，将按日期自动排列。': 'Add records to see them in date order.',
  '从待安排中选择资料，或添加空白起点。': 'Choose an unplaced record or start with a blank node.',
  '筛选结果仅供预览。': 'Filtered results are read-only.',
  '从空白处拖动可框选节点。按住 Shift、Ctrl 或 ⌘ 点选可增减节点。': 'Drag from empty space to select nodes. Hold Shift, Ctrl or ⌘ and click to add or remove a node.',
  '点选连线可改样式，双击可插入节点。': 'Click a connection to change its style. Double-click to insert a node.',
  '已选节点': 'Selected nodes', '取消选择节点': 'Clear node selection',
  '定位节点': 'Go to node', '回到选中节点': 'Return to selection', '选择终点': 'Choose destination',
  '选择编号或标题可定位节点。': 'Go to a node by number or title.',
  '连接这两个节点': 'Connect these nodes', '没有其他可连接的节点': 'No other available nodes to connect',
  '点选图中的节点，或用定位列表选择终点。': 'Choose a node in the diagram or from the destination list.',
  '按 Home 或 End 跳到首尾节点，按 F2 编辑选中的节点。': 'Use Home or End to jump to the first or last node. Press F2 to edit the selected node.',
  '按回车添加起点': 'Press Enter to start a path',
  '放弃未保存的节点修改？': 'Discard unsaved node changes?', '放弃修改': 'Discard changes', '继续编辑': 'Keep editing',
  '正在编辑节点': 'Editing node', '节点工具和资料': 'Node tools and records',
  '请先保存或取消另一张路径图的节点编辑。': 'Save or cancel the node edit in the other diagram first.',
  '请先保存或关闭另一张路径图的布局设置。': 'Save or close the layout settings in the other diagram first.',
  '拖动任一选中节点即可一起移动。': 'Drag any selected node to move the group.',
  '选中关联资料': 'Select linked records', '将所选节点的可见资料加入当前选择。': 'Add visible records from the selected nodes to your selection.',
  '选中资料': 'Select record', '取消选中资料': 'Deselect record', '勾选资料时，按住 Shift 可连选。': 'Hold Shift when checking records to select a range.',
  '点箭头延伸或分叉，拖动可指定长度。': 'Click an arrow to extend or branch. Drag to set the length.',
  '延伸或分叉': 'Extend or branch',
  '连接到已有节点': 'Connect to an existing node', '连接节点': 'Connect nodes', '取消连接': 'Cancel connection',
  '调整标签和日期位置': 'Position the label and date',
  '上方的样式只应用到这段连线。拖动控制点调整形状，双击连线插入节点。': 'The style above applies only to this connection. Drag a handle to reshape it or double-click to insert a node.',
  '编辑连线': 'Edit connection', '插入节点': 'Insert node', '移除连线': 'Remove connection', '控制点': 'Control point',
  '增加折点': 'Add bend', '移除折点': 'Remove bend', '直线': 'Straight', '折线': 'Polyline', '曲线': 'Curve',
  '新连线样式': 'New connections', '这段连线': 'This connection', '排列节点': 'Arrange nodes', '延伸方向': 'Direction',
  '间距': 'Step', '节点顺序': 'Order', '原顺序': 'Original order', '节点间隔': 'Spacing', '按时间间隔': 'Time intervals',
  '等距': 'Equal', '时间线预设': 'Timeline preset', '上方': 'Above', '下方': 'Below', '左侧': 'Left', '右侧': 'Right',
  '标签位置': 'Label position', '日期位置': 'Date position', '跟随全图': 'Use diagram setting', '隐藏': 'Hide',
  '默认显示资料标题': 'Defaults to record title', '留空时沿用关联资料，原资料不变。': 'Leave blank to use the linked record. The record stays unchanged.',
  '重排会移动已有节点。时间线预设还会按日期排入待安排资料。': 'Reflow moves existing nodes. The timeline preset also includes unplaced records in date order.',
  '按设置重排': 'Reflow nodes', '保留位置，仅保存设置': 'Keep positions and save settings', '仅保存设置': 'Save settings',
  '查看全图': 'Fit diagram', '还原比例': 'Actual size', '保存节点': 'Save node', '尚无节点': 'No nodes yet',
  '资料说明与链接': 'Record explanations and links', '资料链接': 'Record links',
  '路径图已变化，请重新拖动': 'The diagram changed. Drag again.', '路径图未保存，请重试': 'Could not save this diagram. Try again.',
  '节点内容已更新，请重新打开编辑。': 'The node changed. Reopen the editor to see the latest version.',
  '路径图格式无效': 'Invalid path diagram', '路径图编号无效': 'Invalid diagram ID', '路径图显示设置无效': 'Invalid diagram settings',
  '路径图坐标无效': 'Invalid diagram coordinates', '路径图间距无效': 'Invalid spacing', '路径图节点编号重复': 'Duplicate node ID',
  '路径图连线编号重复': 'Duplicate connection ID', '节点资料列表无效': 'Invalid linked records', '路径图引用的资料过多': 'Too many linked records',
  '同一节点请勿重复关联资料': 'A node cannot link the same record twice', '路径图标签无效': 'Invalid node label', '节点日期无效': 'Invalid node date',
  '请检查路径图的节点和连线数量': 'Check the number of nodes and connections', '两个节点已连接': 'These nodes are already connected',
  '请选择两个不同的路径节点': 'Select two different nodes', '请检查连线类型和控制点数量': 'Check the connection type and number of control points',
}

const vector = point => `${point.x} ${point.y}`
const clientPoint = event => ({ x: event.clientX, y: event.clientY })
const modifying = event => event.ctrlKey || event.metaKey || event.shiftKey
function toggleNodes(selected, hits) {
  const next = new Set(selected)
  for (const { id } of hits) {
    if (next.has(id)) next.delete(id)
    else next.add(id)
  }
  return next
}

function trace(from, to, edge) {
  return `M${vector(from)} ${edge.type === 'curve' ? 'C' : 'L'}${[...(edge.points || []), to].map(vector).join(' ')}`
}
function nudge(event, p, commit) {
  const delta = keyStep(event)
  if (delta) {
    event.preventDefault()
    event.stopPropagation()
    commit({ x: p.x + delta.x, y: p.y + delta.y })
  }
}

function Stamp({ date, item, fields }) {
  const source = ['channel', 'author'].filter(key => !fields || fields.includes(key)).map(key => item?.[key]).filter(Boolean)
  if (!date && !source.length) return null
  return <span className="op-stamp">
    {date && <time dateTime={date}>{date}</time>}
    {!!source.length && <span>{[...new Set(source)].join(' · ')}</span>}
  </span>
}

function Pin({ context, graph, node, info, index, active, handles, editable, hovered, engage, activate, edit, move, branch, linking }) {
  const { t, isSelected, reading, timeline, fields } = context
  const { label, date, records } = info, item = records[0]
  const name = label || `${t('节点')} ${index + 1}`
  const picked = !reading && records.some(r => isSelected(r, node))
  const title = node.labelPosition || graph.labelPosition || 'bottom'
  const when = node.datePosition || graph.datePosition || 'top'
  const visibleDate = when !== 'hidden' && date
  const tooltip = [name, visibleDate].filter(Boolean).join(' · ')
  const sides = [...new Set([title, ...(date ? [when] : [])])].filter(side => side !== 'hidden')
  const Mark = reading ? 'span' : 'button'
  const handlers = !reading && {
    type: 'button', title: tooltip, 'aria-pressed': active,
    onClick: event => activate(node, event),
    onPointerDown(event) {
      if (editable && !linking && !modifying(event)) engage(event, { node, kind: 'move' })
    },
    onDoubleClick(event) { event.stopPropagation(); if (editable && !linking && !modifying(event)) edit(node) },
    onKeyDown(event) {
      if (!editable || linking || composing(event)) return
      if (event.key === 'F2' && !modifying(event) && !event.altKey) { event.preventDefault(); event.stopPropagation(); edit(node); return }
      nudge(event, node, p => move(node, p))
    },
  }
  return <div className={`op-anchor${active ? ' op-active' : ''}${picked ? ' op-picked' : ''}${handles ? ' op-handles' : ''}${hovered ? ' op-hover' : ''}`}
    data-path-target={reading ? undefined : node.id} style={{ left: node.x, top: node.y }}>
    <Mark className="op-pin" data-path-node={node.id} {...handlers}
      aria-label={reading ? undefined : [`${t('节点')} ${index + 1}`, label, visibleDate].filter(Boolean).join(' · ')}>{index + 1}
      {records.length > 1 && <span className="op-count">+{records.length - 1}</span>}
    </Mark>
    {sides.map(side => <div className={`op-caption op-${side}`} key={side}>
      <Mark className="op-label" {...handlers}
        onPointerDown={reading ? undefined : e => { if (e.pointerType !== 'touch') handlers.onPointerDown(e) }}>
        <Stamp date={when === side && date} item={timeline && item} fields={fields}/>
        {title === side && <span className="op-name">{!reading && item?.unread && <span className="op-unread" title={t('未读')}/>}{name}</span>}
      </Mark>
      {sides[0] === side && context.preview(node.id)}
      {!reading && item && sides[0] === side && <RecordChoice {...context} {...{ item, node }}/>}
    </div>)}
    {!sides.length && !handles && context.preview(node.id)}
    {handles && Object.entries(directions).map(([key, [, , arrow]]) => {
      const p = offset({ x: 0, y: 0 }, key, 38)
      return <button type="button" key={key} className="op-extend" style={{ left: p.x, top: p.y }}
        title={`${t('延伸或分叉')} ${arrow}`} aria-label={`${t('延伸或分叉')} ${arrow}`}
        onPointerDown={e => engage(e, { kind: 'extend', node, direction: key })}
        onClick={e => { if (e.detail === 0) branch(node, offset(node, key, graph.step)) }}>{arrow}</button>
    })}
  </div>
}

function Routes({ frame, graph, nodes, edge, over, hit, children }) {
  return <svg width="100%" height="100%" className="op-routes" aria-hidden={hit ? undefined : true}>
    <g transform={`translate(${-frame.left},${-frame.top})`}>
      {graph.edges.map(line => {
        const d = trace(nodes.get(line.from), nodes.get(line.to), line)
        return <g key={line.id} className={edge === line || over === line.id ? 'op-line-active' : ''}>
          <path className="op-stroke" d={d}/>
          {hit?.(line, d)}
        </g>
      })}
      {children}
    </g>
  </svg>
}

function EmptyPath({ children }) {
  return <div className="op-empty">
    <svg className="op-empty-mark" viewBox="0 0 100 32" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M10 22H27Q34 22 40 15T53 8H66Q73 8 79 15T92 22" strokeDasharray="3 4"/>
      <circle cx="8" cy="22" r="5"/><circle cx="56" cy="8" r="5"/><circle cx="92" cy="22" r="5"/>
    </svg>
    {children}
  </div>
}

// A narrow frame can open entirely on the diagram's margins. Reveal its start
// once, but don't move either axis that already shows the first pin.
function revealStart(view, start, frame) {
  if (!view || !start) return
  if (view.clientWidth && !view.scrollLeft && start.x - frame.left + 18 > view.clientWidth) {
    view.scrollLeft = start.x - frame.left - view.clientWidth / 2
  }
  if (view.clientHeight && !view.scrollTop && start.y - frame.top + 18 > view.clientHeight) {
    view.scrollTop = start.y - frame.top - view.clientHeight / 2
  }
}

// Only projected timelines have automatic rows. Let those flow to fit full text;
// saved layouts, including timelines, keep their coordinates and hand-drawn bends.
function ReadingPath({ t, graph, frame, info, timeline, fields, filtered, resetFilters, zoom }) {
  const nodes = React.useMemo(() => new Map(graph.nodes.map(n => [n.id, n])), [graph])
  const viewport = React.useRef()
  React.useLayoutEffect(() => {
    if (!timeline && zoom === 1) revealStart(viewport.current, graph.nodes[0], frame)
  }, [timeline, graph.nodes[0]?.id])
  const materials = useMaterialInfo(t, info)
  const context = { t, reading: true, fields, preview: materials.preview }
  const reset = filtered && resetFilters && <Button className="op-main" label={t('清除筛选')} onClick={resetFilters}>{t('清除筛选')}</Button>
  return <div className="op-path op-reading" data-rail={frame.rail}>
    <style>{styles}</style>
    <div className="op-viewport" ref={viewport} role="region" tabIndex={0} aria-label={t(timeline ? '时间线' : '路径图')}>
      {filtered && !!graph.nodes.length && <div className="op-row op-filter"><span role="status">{t('筛选结果仅供预览。')}</span>{reset}</div>}
      {!graph.nodes.length ? <EmptyPath><p>{t(filtered ? '没有匹配的资料' : '尚无节点')}</p>{reset}</EmptyPath> : timeline ?
        <ol className="op-timeline">{graph.nodes.map(n => {
          const { label, date, records, number } = info.get(n.id), item = records[0]
          return <li key={n.id}>
            <span className="op-pin" data-path-node={n.id}>{number}</span>
            <div>
              <Stamp date={graph.datePosition !== 'hidden' && date} {...{ item, fields }}/>
              <div className="op-timeline-heading"><strong>{label || `${t('节点')} ${number}`}</strong>
                {materials.preview(n.id)}
              </div>
              {item?.text && (!fields || fields.includes('text')) && <p>{item.text}</p>}
            </div>
          </li>
        })}</ol> :
        <div className="op-sheet" style={{ width: frame.width, height: frame.height, ...zoom !== 1 && {zoom} }}>
          <Routes {...{ frame, graph, nodes }}/>
          <div className="op-origin" style={{ left: -frame.left, top: -frame.top }}>
            {graph.nodes.map((node, index) => <Pin key={node.id} {...{ graph, context, node, index }} info={info.get(node.id)}/>)}
          </div>
        </div>}
    </div>
    {materials.panel}
  </div>
}

function controls(edge, from, to) {
  return edge.points?.length ? edge.points : [{ x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 }]
}
function bend(graph, edge, points, index, point) {
  return editEdge(graph, edge.id, { type: edge.type === 'curve' ? 'curve' : 'polyline',
    points: points.map((p, i) => i === index ? point : p) })
}

export function PathDiagram(props) {
  const { t, widget, records, graphRecords = records, reading, resetFilters } = props
  const { useMemo } = React
  // Keep the user's “fit diagram” choice when the editor is replaced by content.
  const [fit, setFit] = React.useState(false), [fitZoom, setFitZoom] = React.useState(1)
  const beforeFit = React.useRef()
  const timeline = !widget.path && kindOf(widget) === 'timeline', fields = widget.component?.fields
  // Never mount an editor on a partial projection: its first write would freeze
  // the filtered subset as the entire path. A hand-drawn layout stays intact.
  const filtered = !reading && timeline && records.length !== graphRecords.length
  const source = (reading && !widget.path) || filtered ? records : graphRecords
  const graph = useMemo(() => diagramPath(widget, source), [widget, source])
  const frame = useMemo(() => pathFrame(graph), [graph])
  const byId = useMemo(() => new Map(records.map(item => [item.id, item])), [records])
  const info = useMemo(() => {
    const links = (props.project?.fields || []).filter(f => f.type === 'url' && (!fields || fields.includes(`values.${f.id}`)))
    return new Map(graph.nodes.map((node, i) => {
      const details = nodeInfo(node, byId)
      return [node.id, { ...details, number: i + 1, materials: nodeMaterials(details.records, fields, links) }]
    }))
  }, [graph, byId, fields, props.project?.fields])
  if (reading || filtered) return <ReadingPath {...{ t, graph, frame, info, timeline, fields, filtered, resetFilters }} zoom={fit ? fitZoom : 1}/>
  return <PathEditor {...props} {...{ graphRecords, graph, frame, byId, info, timeline, fields, fit, setFit, fitZoom, setFitZoom, beforeFit }}/>
}

function PathEditor({ t, widget, project, records, graphRecords, graph, frame, byId, info, timeline, fields,
  readOnly, onChange, selected = [], toggle, selectMany, open, scale = 1, designing = false, nodeEditor, mayLeaveField,
  fit, setFit, fitZoom, setFitZoom, beforeFit }) {
  const { useState, useRef, useMemo } = React
  const editable = !readOnly && !widget.locked && !!onChange
  const pending = useMemo(() => unplaced(graph, records), [graph, records])
  const [focus, setFocus] = useState({}), [control, setControl] = useState(0)
  const [editing, setEditing] = useState(false), [linking, setLinking] = useState(false)
  const [removal, setRemoval] = useState(null)
  const [panel, setPanel] = useState(''), [error, setError] = useState('')
  const [layoutDirty, setLayoutDirty] = useState(false)
  const [saving, setSaving] = useState(false), [preview, setPreview] = useState(null)
  const [over, setOver] = useState(null)
  const zoom = fit && graph.nodes.length ? fitZoom : 1
  const scene = useRef(), viewport = useRef(), gesture = useRef(), lock = useRef(false), previousFrame = useRef()
  const follow = useRef(), anchor = useRef(), lastLine = useRef(), dragged = useRef(false)
  const root = useRef(), tray = useRef(), restoreFocus = useRef(false), opener = useRef()
  const current = preview?.graph && preview.graph.nodes.every(n => info.has(n.id)) ? preview.graph : graph
  const nodes = useMemo(() => new Map(current.nodes.map(n => [n.id, n])), [current])
  // Node selection is local to the diagram. Record references can span multiple
  // widgets, skip hidden records and don't exist at all in a blank preset.
  const chosen = useMemo(() => new Set((focus.ids || []).filter(id => info.has(id))), [focus, info])
  const active = preview?.ids || chosen
  const node = chosen.size === 1 ? nodes.get(chosen.values().next().value) : undefined
  const selectedNodes = useMemo(() => [...chosen].map(id => nodes.get(id)).filter(Boolean), [chosen, nodes])
  const adjacent = useMemo(() => editable && selectedNodes.length > 0 && selectedNodes.length <= 2 ?
    connectedIds(graph, selectedNodes[0]) : null, [graph, editable, selectedNodes])
  const editingNode = !!(node && editable && editing)
  const connecting = !!(node && editable && linking)
  const settings = editable && panel === 'layout'
  const editingLayout = settings && layoutDirty
  const waiting = !!pending.length && panel === 'waiting'
  const branching = !!(editable && node && panel === 'branch')
  const edge = current.edges.find(e => e.id === focus.edge)
  const removing = !!(editable && removal && removal.focus === focus && removal.revision === project.revision &&
    (edge || chosen.size) && (removal.graph === graph || JSON.stringify(removal.graph) === JSON.stringify(graph)))
  const from = nodes.get(edge?.from), to = nodes.get(edge?.to), points = edge && controls(edge, from, to)
  const all = project.records || records
  const showHandles = editable && edge
  const shown = error || settings || waiting || removing || chosen.size || showHandles
  const close = () => select()
  useInspector(tray, Boolean(shown), editingNode || editingLayout || saving ? null : close, { width: 350, boundary: root })

  React.useLayoutEffect(() => {
    if (!editable) cancel()
  }, [editable])
  // Reserve at open, not first input: two initially clean forms could both
  // become dirty and then block each other's saves. The owner is per board.
  React.useLayoutEffect(() => {
    if (!nodeEditor) return
    const release = () => { if (nodeEditor.current === tray) nodeEditor.current = null }
    if (editingNode || settings) nodeEditor.current = tray
    else {
      release()
      if (editing) setEditing(false)
    }
    return release
  }, [nodeEditor, editingNode, editing, settings])

  React.useLayoutEffect(() => {
    const view = viewport.current
    if (!fit) return
    if (!graph.nodes.length) { setFit(false); return }
    const measure = () => setFitZoom(Math.min(1, view.clientWidth / frame.width || 1, view.clientHeight / frame.height || 1))
    measure()
    if (typeof ResizeObserver !== 'function') return
    const observer = new ResizeObserver(measure)
    observer.observe(view)
    return () => observer.disconnect()
  }, [frame, fit, graph.nodes.length])
  React.useLayoutEffect(() => {
    if (tray.current) tray.current.scrollTop = 0
  }, [focus, editingNode, connecting, panel, error, removing])
  React.useLayoutEffect(() => {
    if (editingNode) tray.current?.querySelector?.('input,select')?.focus({ preventScroll: true })
    else if (branching) scene.current?.querySelector?.('.op-extend')?.focus({ preventScroll: true })
    else if (settings || waiting) tray.current?.focus?.({ preventScroll: true })
  }, [editingNode, branching, settings, waiting])
  React.useLayoutEffect(() => {
    if (!editingNode && !removing && restoreFocus.current) {
      const target = restoreFocus.current
      restoreFocus.current = null
      const active = target.isConnected ? target : viewport.current
      active?.focus({ preventScroll: true })
    }
  }, [editingNode, removing, panel])
  React.useLayoutEffect(() => {
    // Negative coordinates can expand the sheet to the top or left on drop.
    // Keep the same diagram point under the pointer when the origin changes.
    const view = viewport.current, old = previousFrame.current
    previousFrame.current = { frame, fit, widgetId: widget.id }
    if (fit) return
    if (!old || old.widgetId !== widget.id) return revealStart(view, graph.nodes[0], frame)
    if (old.fit) return
    if (old.frame.left !== frame.left) view.scrollLeft += (old.frame.left - frame.left) * zoom
    if (old.frame.top !== frame.top) view.scrollTop += (old.frame.top - frame.top) * zoom
  }, [frame, fit, zoom, widget.id, graph])
  React.useLayoutEffect(() => {
    const request = follow.current
    if (!request) return
    follow.current = null
    const view = viewport.current
    if (request.targets) {
      Object.assign(view, pathScroll(frame, view, request.targets, beforeFit.current))
      beforeFit.current = null
      return
    }
    const target = graph.nodes.find(n => n.id === request.id)
    if (!target) return
    const x = (target.x - frame.left) * zoom, y = (target.y - frame.top) * zoom
    // Newly added nodes need room for the branch handles. A dragged node
    // should stay where it was released as long as it is still visible.
    const mx = request.drag ? 0 : 70, my = request.drag ? 0 : 60
    if (x - view.scrollLeft < mx || x - view.scrollLeft > view.clientWidth - mx) view.scrollLeft = x - view.clientWidth / 2
    if (y - view.scrollTop < my || y - view.scrollTop > view.clientHeight - my) view.scrollTop = y - view.clientHeight / 2
  }, [graph, frame, zoom, focus, fit, branching])

  function local(event) {
    const box = scene.current.getBoundingClientRect()
    const ratio = scene.current.offsetWidth && box.width / scene.current.offsetWidth
    return pathPoint(frame, box, ratio || scale * zoom, event)
  }
  function select(next = {}) {
    if (lock.current || editingNode) return
    setRemoval(null)
    setError('')
    setFocus(next); setEditing(false); setLinking(false); setControl(0); setPanel('')
  }
  function dismissPanel() {
    setLayoutDirty(false)
    setPanel('')
    // The opener can still be inert until the layout draft is unmounted.
    restoreFocus.current = opener.current || viewport.current
  }
  function togglePanel(next, event) {
    if (lock.current || gesture.current || editingNode || removing || connecting) return
    if (panel === next) return dismissPanel()
    if (next === 'layout' && !claimEditor()) return
    opener.current = event?.currentTarget
    if (next === 'layout' || edge) { setLayoutDirty(false); close() }
    if (next === 'branch') {
      follow.current = { targets: [node] }
      setFit(false)
    }
    setPanel(next)
  }
  const returnFocus = () => { restoreFocus.current = viewport.current }
  const remove = () => {
    if (!editable || lock.current || editingNode || connecting || gesture.current) return
    setRemoval({ focus, graph, revision: project.revision })
  }
  const cancelRemove = () => { setRemoval(null); returnFocus() }
  async function confirmRemove() {
    if (!removing) return
    const next = edge ? { ...graph, edges: graph.edges.filter(e => e.id !== edge.id) } : removeNodes(graph, chosen)
    if (await save(next)) { close(); returnFocus() }
  }
  const single = n => select({ ids: [n.id] })
  function claimEditor() {
    const owner = nodeEditor?.current
    if (owner && owner !== tray) {
      setError(t(owner.current?.querySelector?.('.op-layout-form') ? '请先保存或关闭另一张路径图的布局设置。' : '请先保存或取消另一张路径图的节点编辑。'))
      owner.current?.querySelector?.('input:enabled,select:enabled,button:enabled')?.focus()
      return false
    }
    if (mayLeaveField && !mayLeaveField()) return false
    if (nodeEditor) nodeEditor.current = tray
    return true
  }
  function editNodeDetails(target) {
    if (!editable || lock.current || editingNode || removing || connecting || gesture.current || !claimEditor()) return
    single(target)
    setEditing(true)
  }
  function finishEditing() {
    setEditing(false); setError(''); returnFocus()
  }
  function locate(n, center = false) {
    if (lock.current || editingNode) return
    follow.current = fit || center ? { targets: [n] } : { id: n.id }
    setFit(false)
    single(n)
  }
  function returnToSelection() {
    const targets = edge ? [from, to] : selectedNodes
    if (fit) {
      follow.current = { targets }
      setFit(false)
    } else Object.assign(viewport.current, pathScroll(frame, viewport.current, targets))
    viewport.current.focus({ preventScroll: true })
  }
  function toggleFit() {
    if (fit) return returnToSelection()
    const { scrollLeft, scrollTop } = viewport.current
    beforeFit.current = { scrollLeft, scrollTop }
    setFit(true)
  }
  function jump(id) {
    if (editingNode || lock.current || gesture.current) return
    if (!id) return returnToSelection()
    const target = nodes.get(id)
    if (!target) return
    if (connecting) return merge(node, target)
    locate(target, true)
    viewport.current.focus({ preventScroll: true })
  }
  const moving = n => chosen.has(n.id) ? chosen : new Set([n.id])

  async function save(next, extra = [], form) {
    if (!editable || lock.current || gesture.current || ((editingNode || editingLayout) && !form)) return false
    lock.current = true
    setSaving(true); setError('')
    try {
      const ids = extra.filter(id => !byId.has(id))
      const path = cleanPath(next), bound = ids.length ? ids : undefined
      const ok = await (form ? onChange(path, bound, form) : onChange(path, bound))
      if (ok === false) throw new Error('路径图未保存，请重试')
      return true
    } catch (err) {
      setError(t(err.message || '路径图未保存，请重试'))
      return false
    } finally { lock.current = false; setSaving(false) }
  }
  // Toolbar and inbox actions append. Only positioned gestures branch from a
  // selection; a plain append from a middle row would cover its successor.
  async function add(ids = [], position, source = (position && node) || graph.nodes.at(-1)) {
    const next = ids.length ? appendRecords(graph, ids, source, position) : extend(graph, source, position)
    if (await save(next, ids)) locate(next.nodes.at(-1))
  }
  async function insert(line, position, ids = []) {
    const next = insertNode(graph, line, position, ids)
    if (await save(next, ids)) locate(next.nodes[next.nodes.findIndex(n => n.id === line.to) - 1])
  }
  async function attach(target, ids) {
    const recordIds = [...new Set([...(target.recordIds || []), ...ids])]
    if (await save(editNode(graph, target.id, { recordIds }), ids)) locate(target)
  }
  async function merge(source, target) {
    const next = connect(graph, source, target)
    if (source.id === target.id) return setError(t('请选择两个不同的路径节点'))
    if (next === graph) return setError(t('两个节点已连接'))
    if (await save(next)) locate(target)
  }
  function activate(target, event) {
    if (editingNode || lock.current) return
    if (connecting) return merge(node, target)
    if (modifying(event)) return select({ ids: [...toggleNodes(chosen, [target])] })
    if (node?.id !== target.id || waiting) {
      if (!fit) follow.current = { id: target.id, drag: true }
      single(target)
    }
  }

  const refs = (n, items) => references(widget.id, n, items)
  const refsFor = n => refs(n, info.get(n.id).records)
  const linked = useMemo(() => graph.nodes.filter(n => chosen.has(n.id)).flatMap(refsFor), [graph, chosen, info, widget.id])
  const pickRecords = !designing && selectMany && linked.length > 0 &&
    <Button icon="check" label={t('选中关联资料')} title={t('将所选节点的可见资料加入当前选择。')}
      onClick={() => selectMany(linked, true)}>{t('选中关联资料')} · {linked.length}</Button>
  // Keep record lookup linear across all pins even after a large selection.
  const picked = useMemo(() => {
    const result = new Map()
    for (const ref of selected) {
      if (ref.widgetId !== widget.id || ref.field || ref.side) continue
      if (!result.has(ref.nodeId)) result.set(ref.nodeId, new Set())
      result.get(ref.nodeId).add(ref.recordId)
    }
    return result
  }, [selected, widget.id])
  const isSelected = (record, n) => !!picked.get(n?.id)?.has(record.id)
  function choose(item, n, event) {
    const [ref] = refs(n, [item])
    if (event.shiftKey && anchor.current && selectMany) {
      const order = [...graph.nodes.flatMap(refsFor), ...refs(null, pending)]
      const index = at => order.findIndex(s => s.nodeId === at.nodeId && s.recordId === at.recordId)
      const start = index(anchor.current), end = index(ref)
      if (start >= 0 && end >= 0) return selectMany(order.slice(Math.min(start, end), Math.max(start, end) + 1), true)
    }
    anchor.current = ref
    toggle?.(ref, event)
  }
  const materials = useMaterialInfo(t, info)
  const context = { t, timeline, fields, choose, isSelected, selected, preview: materials.preview,
    show: (item, n) => open?.('detail', item, refs(n, [item])[0]) }

  // Capture on the original control. All deltas use diagram coordinates at
  // the current board scale, and each completed gesture commits at most once.
  function engage(event, data) {
    if (event.button !== 0 || gesture.current || lock.current || editingNode) return
    event.stopPropagation()
    const start = local(event)
    event.currentTarget.setPointerCapture(event.pointerId)
    gesture.current = { ...data, start, graph, client: clientPoint(event), pointer: event.pointerId, capture: event.currentTarget,
      ids: data.kind === 'move' ? moving(data.node) : chosen, toggle: modifying(event), widgetId: widget.id }
    if (data.kind === 'control') setControl(data.index)
  }
  function dragState(g, event) {
    if (!g.moved && distance(clientPoint(event), g.client) < 3) return null
    g.moved = true
    const p = local(event)
    if (g.kind === 'box') {
      const hits = withinBox(g.graph.nodes, g.start, p)
      const ids = g.toggle || modifying(event) ? toggleNodes(g.ids, hits) : new Set(hits.map(n => n.id))
      return { box: [g.start, p], ids }
    }
    if (g.kind === 'extend') {
      const target = g.graph.nodes.find(n => n !== g.node && distance(n, p) < 18)
      return { source: g.node, end: target || (event.shiftKey ? snapDirection(g.node, p) : p), target }
    }
    const dx = p.x - g.start.x, dy = p.y - g.start.y
    if (g.kind === 'move') return { graph: moveNodes(g.graph, g.ids, dx, dy), ids: g.ids }
    const origin = g.points[g.index]
    return { graph: bend(g.graph, g.edge, g.points, g.index, { x: origin.x + dx, y: origin.y + dy }) }
  }
  function cancel(event, finished = false) {
    const g = gesture.current
    if (!g || (event && event.pointerId !== g.pointer)) return
    gesture.current = null
    dragged.current = !finished || !!g.moved
    setPreview(null)
    if (g.capture.hasPointerCapture(g.pointer)) g.capture.releasePointerCapture(g.pointer)
  }
  async function finish(event) {
    const g = gesture.current
    if (g?.pointer !== event.pointerId) return
    const result = dragState(g, event)
    cancel(event, true)
    if (g.kind !== 'box' && !editable) return
    if (g.widgetId !== widget.id || (g.graph !== graph && JSON.stringify(g.graph) !== JSON.stringify(graph))) {
      setError(t('路径图已变化，请重新拖动')); return
    }
    if (g.kind === 'box') {
      if (!result) { if (!g.toggle) close(); return }
      select({ ids: [...result.ids] })
    } else if (g.kind === 'extend') {
      if (result?.target) merge(g.node, result.target)
      else add([], result?.end || offset(g.node, g.direction, graph.step), g.node)
    } else if (result) {
      if (g.kind !== 'move') return save(result.graph)
      if (result.graph === g.graph) return
      setPreview(result)
      const saved = await save(result.graph)
      setPreview(null)
      if (saved) {
        follow.current = { id: g.node.id, drag: true }
        select({ ids: [...g.ids] })
      }
    } else if (g.kind === 'control' && lastLine.current?.id === g.edge.id) {
      // The first click can place the midpoint handle under the pointer,
      // changing the target before the browser can dispatch a double-click.
      const last = lastLine.current
      lastLine.current = null
      if (event.timeStamp - last.time < 500 && distance(last.client, g.client) < 5) insert(g.edge, last.point)
    }
  }

  function drop(event) {
    if (!event.dataTransfer.types.includes(recordMime)) return
    event.preventDefault(); event.stopPropagation()
    if (event.target.closest('.ow-inspector')) { event.dataTransfer.dropEffect = 'none'; setOver(null); return }
    const allowed = editable && !designing && !lock.current && !gesture.current && !editingNode && !editingLayout && !connecting && !removing
    event.dataTransfer.dropEffect = allowed ? 'copy' : 'none'
    if (!allowed) return
    const target = nodes.get(event.target.closest('[data-path-target]')?.dataset.pathTarget)
    const lineId = event.target.closest('[data-path-edge]')?.dataset.pathEdge
    if (event.type === 'dragover') return setOver(target?.id || lineId || 'stage')
    setOver(null)
    const ids = readDrop(event.dataTransfer.getData(recordMime), all)
    if (!ids.length) return
    if (target) return attach(target, ids)
    const line = graph.edges.find(e => e.id === lineId)
    if (line) return insert(line, local(event), ids)
    if (scene.current.contains(event.target)) return add(ids, local(event))
    save(graph, ids)
  }

  function edgeTarget(line, d) {
    const label = `${t('编辑连线')} · ${info.get(line.from).number} → ${info.get(line.to).number}`
    return <path className="op-hit" d={d} data-path-edge={line.id} role="button" tabIndex={0}
      aria-label={label} aria-pressed={edge === line} onClick={event => {
        lastLine.current = { id: line.id, point: local(event), client: clientPoint(event), time: event.timeStamp }
        select({ edge: line.id })
      }}
      onKeyDown={e => {
        if (!composing(e) && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); select({ edge: line.id }) }
      }}
      onDoubleClick={e => insert(line, local(e))}><title>{label}</title></path>
  }

  const pickerLabel = t(connecting ? '选择终点' : '定位节点')
  const canConnect = adjacent && adjacent.size < graph.nodes.length
  const canJoinPair = selectedNodes.length === 2 && editable && !adjacent.has(selectedNodes[1].id)
  const first = graph.nodes[0], last = graph.nodes.at(-1)
  const startTimeline = timeline && !designing && !widget.recordIds && !all.length && !!open
  const excluded = connecting ? adjacent : null
  const choices = useMemo(() => graph.nodes.map((n, i) => {
    if (excluded?.has(n.id)) return null
    const { label, date } = info.get(n.id)
    return <option value={n.id} key={n.id}>{[i + 1, label, date].filter(Boolean).join(' · ')}</option>
  }), [graph, info, excluded])
  return <div className="op-path" ref={root} role="group" aria-label={t(timeline ? '时间线' : '路径图')} data-readonly={!editable} data-rail={frame.rail}
    aria-busy={saving} onDrop={drop} onDragOver={drop}
    onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOver(null) }}
    onKeyDown={event => {
      if (composing(event) || event.defaultPrevented) return
      if (editingNode || settings || removing || connecting || gesture.current || lock.current) event.stopPropagation()
      if (editingNode || editingLayout || lock.current) return
      if (event.key === 'Escape') {
        event.preventDefault(); event.stopPropagation()
        if (gesture.current) cancel()
        else if (removing) cancelRemove()
        else if (connecting) setLinking(false)
        else if (panel) dismissPanel()
        else close()
        setError('')
      }
    }}>
    <style>{styles}</style>
    <div className="op-row op-toolbar" inert={removing || editingLayout}>
      {editingNode && <strong>{t('正在编辑节点')} · {info.get(node.id).number}</strong>}
      {!!first && !editingNode && <>
        <select className="ob-field op-jump" value="" aria-label={pickerLabel} disabled={saving}
          title={connecting ? t('点选图中的节点，或用定位列表选择终点。') : t('选择编号或标题可定位节点。')}
          onChange={e => jump(e.target.value === '*' ? null : e.target.value)}>
          <option disabled value="">{pickerLabel} · {graph.nodes.length}</option>
          {!connecting && chosen.size > 0 && <option value="*">{t('回到选中节点')}</option>}
          {choices}
        </select>
        <Button className="op-fit" icon="expand" label={t(fit ? '还原比例' : '查看全图')}
          aria-pressed={fit} onClick={toggleFit}><span>{t(fit ? '还原比例' : '查看全图')}</span></Button>
      </>}
      {!editingNode && !connecting && <>
        {!!pending.length && <Button icon="stack" className="op-inbox" disabled={saving} label={`${t('待安排')} · ${pending.length}`}
          aria-expanded={waiting} onClick={e => togglePanel('waiting', e)}><span>{t('待安排')}</span>{pending.length}</Button>}
        {editable && first && <Button icon="plus" className="op-main" disabled={saving} label={t('添加节点')} title={t('在路径末尾添加节点')}
          onClick={() => add()}><span>{t('添加节点')}</span></Button>}
        {editable && <Button icon="settings" className="op-layout" label={t('布局与样式')} disabled={saving}
          aria-expanded={settings} onClick={e => togglePanel('layout', e)}><span>{t('布局与样式')}</span></Button>}
      </>}
    </div>
    <div ref={viewport} className={`op-viewport${over ? ' op-over' : ''}`} role="region" tabIndex={0} aria-label={t(timeline ? '时间线' : '路径图')}
      inert={editingNode || editingLayout || removing} aria-keyshortcuts={first ? 'Home End Control+a Meta+a' + (editable ? ' F2 Delete Backspace' : '') : editable ? 'Enter' : undefined}
      title={editable ? t(first ? '按 Home 或 End 跳到首尾节点，按 F2 编辑选中的节点。' : '按回车添加起点') : undefined}
      onKeyDown={e => {
        if (e.defaultPrevented || composing(e) || editingNode || removing || connecting || lock.current || gesture.current || e.altKey) return
        if (first && (e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'a') {
          e.preventDefault(); e.stopPropagation(); select({ ids: graph.nodes.map(n => n.id) }); return
        }
        if (e.target === e.currentTarget && editable && selectedNodes.length && !e.ctrlKey && !e.metaKey) {
          const start = selectedNodes.at(-1)
          nudge(e, start, end => save(moveNodes(graph, chosen, end.x - start.x, end.y - start.y)))
        }
        if (modifying(e)) return
        if (editable && (chosen.size || edge) && ['Delete', 'Backspace'].includes(e.key) &&
          (e.target === e.currentTarget || e.target.closest?.('.op-pin,.op-label,.op-hit'))) {
          e.preventDefault(); e.stopPropagation()
          if (!e.repeat) remove()
          return
        }
        if (first && (e.key === 'Home' || e.key === 'End')) {
          e.preventDefault(); e.stopPropagation(); jump(e.key === 'Home' ? first.id : last.id)
        } else if (e.target === e.currentTarget && editable) {
          if (e.key === 'F2' && node) { e.preventDefault(); e.stopPropagation(); editNodeDetails(node) }
          else if (e.key === 'Enter' && !first) { e.preventDefault(); e.stopPropagation(); add() }
        }
      }}>
      <div className="op-sheet" style={first ? { width: frame.width * zoom, height: frame.height * zoom } : {}}>
        <div className="op-scene" ref={scene} style={{ width: `${100 / zoom}%`, height: `${100 / zoom}%`, transform: `scale(${zoom})` }}
          onPointerDownCapture={() => { dragged.current = false }}
          onClickCapture={e => {
            // A captured pointer still fires a click on release. Don't collapse
            // the group to the dragged pin or open a control after a drag.
            if (dragged.current && e.detail !== 0) { e.preventDefault(); e.stopPropagation() }
          }}
          onDoubleClickCapture={e => { if (dragged.current) e.stopPropagation() }}
          onPointerDown={e => {
            if (!connecting && e.button === 0 && e.target === e.currentTarget && e.pointerType !== 'touch') {
              viewport.current.focus({ preventScroll: true })
              engage(e, { kind: 'box' })
            }
          }}
          onPointerMove={e => { if (gesture.current?.pointer === e.pointerId) setPreview(dragState(gesture.current, e)) }}
          onPointerUp={finish} onPointerCancel={cancel} onLostPointerCapture={cancel}
          onDoubleClick={e => { if (editable && !editingNode && !connecting && e.target === e.currentTarget) add([], local(e)) }}>
          <Routes {...{ frame, nodes, edge, over }} graph={current} hit={editable && !connecting ? edgeTarget : undefined}>
            {showHandles && edge.type === 'curve' && <path className="op-guide"
              d={`M${vector(from)} L${vector(points[0])} M${vector(to)} L${vector(points[1])}`}/>}
            {preview?.end && <path className="op-guide" d={trace(preview.source, preview.end, route(preview.source, preview.end, graph.lineType))}/>}
            {preview?.box && <rect className="op-box" x={Math.min(...preview.box.map(p => p.x))} y={Math.min(...preview.box.map(p => p.y))}
              width={Math.abs(preview.box[0].x - preview.box[1].x)} height={Math.abs(preview.box[0].y - preview.box[1].y)}/>}
          </Routes>
          <div className="op-origin" style={{ left: -frame.left, top: -frame.top }}>
            {current.nodes.map((n, i) => <Pin key={n.id} {...{ graph, context, editable, activate, engage, linking: connecting }}
              node={n} info={info.get(n.id)} index={i} active={active.has(n.id)} handles={branching && node.id === n.id}
              hovered={over === n.id || preview?.target?.id === n.id}
              edit={editNodeDetails} move={(target, p) => save(moveNodes(graph, moving(target), p.x - target.x, p.y - target.y))}
              branch={(target, p) => add([], p, target)}/>)}
            {showHandles && points.map((p, i) => <button key={i} type="button" className="op-control" style={{ left: p.x, top: p.y }}
              title={`${t('控制点')} ${i + 1}`} aria-label={`${t('控制点')} ${i + 1}`} aria-pressed={control === i}
              onFocus={() => setControl(i)} onPointerDown={e => engage(e, { kind: 'control', edge, index: i, points })}
              onKeyDown={e => nudge(e, p, point => save(bend(graph, edge, points, i, point)))}
              onDoubleClick={() => { if (edge.type !== 'curve') insert(edge, p) }}/>)}
          </div>
          {!first && <EmptyPath>
            <p>{t(!editable ? '尚无节点' : designing ? '双击空白处添加节点。' : startTimeline ? '添加资料后，将按日期自动排列。' :
              pending.length ? '从待安排中选择资料，或添加空白起点。' : '拖入资料，或双击空白处添加节点。')}</p>
            {editable && <div className="op-row">
              {startTimeline && <Button icon="plus" className="op-main" disabled={saving} label={t('添加资料')} onClick={() => open('record')}>{t('添加资料')}</Button>}
              <Button icon={startTimeline ? null : 'plus'} className={startTimeline ? '' : 'op-main'} disabled={saving} label={t('添加起点')} onClick={() => add()}>{t('添加起点')}</Button>
              {!!pending.length && <Button icon="clock" disabled={saving} label={t('时间线预设')}
                onClick={() => save(arrange(graph, graphRecords, {}, true))}>{t('时间线预设')}</Button>}
            </div>}
          </EmptyPath>}
        </div>
      </div>
    </div>
    {!!shown && <div className="op-tray ow-inspector" popover="manual" ref={tray} tabIndex={-1} role="group" aria-label={t(waiting ? '待安排' : settings ? '布局与样式' : '节点工具和资料')}>
      {error && <div className="op-row op-danger" role="alert">{error}<Button icon="close" label={t('关闭')} onClick={() => setError('')}/></div>}
      {removing ? <div className="op-row op-panel" role="alert">
        <strong>{edge ? t('移除这段连线？两端节点仍会保留。') : `${t('移除选中的节点和相邻连线？资料仍会保留。')} · ${chosen.size}`}</strong>
        <Button autoFocus disabled={saving} label={t('取消')} onClick={cancelRemove}>{t('取消')}</Button>
        <Button className="op-danger" disabled={saving} label={t('确认移除')} onClick={confirmRemove}>{t('确认移除')}</Button>
      </div> : <>
      {settings && <>
        <LayoutOptions {...{ t, graph, records:graphRecords, save, saving }} close={dismissPanel} modified={editingLayout} onDirty={setLayoutDirty}/>
        <details className="ob-meta op-help"><summary>{t('节点操作提示')}</summary>
          <p>{t('按 Home 或 End 跳到首尾节点，按 F2 编辑选中的节点。')}</p>
          {t('从空白处拖动可框选节点。按住 Shift、Ctrl 或 ⌘ 点选可增减节点。')}
          {!!graph.edges.length && <> {t('点选连线可改样式，双击可插入节点。')}</>}
          {!designing && <> {t('勾选资料时，按住 Shift 可连选。')}</>}
        </details>
      </>}
      {!waiting && node && <NodeTools key={node.id} widgetId={widget.id} info={info.get(node.id)}
        {...{ graph, node, remove, designing, editable, all, save, context, attach, editing: editingNode, saving, canConnect, linking: connecting, pickRecords, close }}
        branching={branching} toggleBranch={e => togglePanel('branch', e)}
        edit={editNodeDetails} finishEditing={finishEditing} setLinking={v => { setPanel(''); setLinking(v); setError('') }}/>}
      {showHandles && <EdgeTools {...{ t, graph, edge, from, to, save, saving, insert, close, control, remove }}/>}
      {!waiting && chosen.size > 1 && <div className="op-row op-panel">
        <strong role="status">{t('已选节点')} · {chosen.size}</strong>
        {canJoinPair && <Button icon="arrow" label={t('连接这两个节点')} disabled={saving}
          onClick={() => merge(...selectedNodes)}>{t('连接这两个节点')}</Button>}
        {editable && <span>{t('拖动任一选中节点即可一起移动。')}</span>}
        {pickRecords}
        {editable && <Button icon="trash" className="op-danger" label={t('移除节点和相邻连线，保留资料')} disabled={saving} onClick={remove}/>}
        <Button icon="close" className="op-end" label={t('取消选择节点')} onClick={close}/>
      </div>}
      {waiting && <div className="op-waiting">
        <div className="op-row"><strong>{t('待安排')} · {pending.length}</strong>
          {editable && <Button icon="plus" className="op-end" disabled={saving} label={t('全部排入')}
            onClick={() => add(pending.map(r => r.id))}>{t('全部排入')}</Button>}
          <Button icon="close" className={editable ? '' : 'op-end'} label={t('关闭')} onClick={dismissPanel}/>
        </div>
        {pending.map(item => <RecordRow key={item.id} {...{ item, editable, context }} action={() => add([item.id])}/>)}
      </div>}
      </>}
    </div>}
    {materials.panel}
  </div>
}
