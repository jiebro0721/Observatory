import { Icon } from './icons.jsx'
import { pathLimits } from '../server/path.js'
import { arrange, directions, editEdge, editNode, moreBends, removeNode, route } from './path-model.js'

export const recordMime = 'application/x-observatory-records'
const positions = { top: '上方', right: '右侧', bottom: '下方', left: '左侧', hidden: '隐藏' }
const lineStyles = [
  ['line', '直线', 'M2 13 L24 3'],
  ['polyline', '折线', 'M2 13 H13 V3 H24'],
  ['curve', '曲线', 'M2 13 C6 -5 20 21 24 3'],
]
const arrows = Object.fromEntries(Object.entries(directions).map(([key, d]) => [key, d[2]]))

export function Button({ icon, label, children, className = '', ...props }) {
  return <button type="button" title={label} aria-label={label} className={`ob-btn ob-quiet ${className}`} {...props}>
    {icon && <Icon name={icon} size={15}/>}{children}</button>
}

function Choice({ t, label, choices, value, set, inherit, ...props }) {
  return <select className="ob-field" value={value} title={t(label)} aria-label={t(label)} {...props}
    onChange={e => set(e.target.value)}>
    {inherit && <option value="">{t('跟随全图')}</option>}
    {Object.entries(choices).map(([key, name]) => <option key={key} value={key}>{t(name)}</option>)}
  </select>
}

export function LineStyle({ t, graph, edge, from, to, save, saving }) {
  const scope = t(edge ? '这段连线' : '新连线样式')
  const current = edge?.type || graph.lineType || 'line'
  function change(type) {
    // Reapplying the same style would erase hand-adjusted control points.
    if (current === type) return
    return save(edge ? editEdge(graph, edge.id, route(from, to, type)) : { ...graph, lineType: type })
  }
  return <div className="op-styles" role="group" aria-label={scope} data-current={!!edge}>
    <span>{scope}</span>
    {lineStyles.map(([type, label, d]) => <Button key={type} label={`${scope} · ${t(label)}`}
      aria-pressed={current === type} disabled={saving} onClick={() => change(type)}>
      <svg width="26" height="16" viewBox="0 0 26 16" fill="none" stroke="currentColor" strokeWidth="1.8"
        strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d={d}/></svg>
      <span>{t(label)}</span>
    </Button>)}
  </div>
}

function LabelPositions({ t, state, update, inherit }) {
  return <>{[['labelPosition', '标签位置'], ['datePosition', '日期位置']].map(([key, label]) =>
    <label key={key}>{t(label)}<Choice {...{ t, label, inherit }} choices={positions}
      value={state[key] || ''} set={value => update(key, value || undefined)}/></label>)}</>
}

export function LayoutOptions({ t, graph, records, save, close }) {
  const [settings, set] = React.useState(() => ({ direction: graph.direction || 'e', step: graph.step || 196,
    order: graph.order || 'manual', spacing: graph.spacing || 'equal',
    labelPosition: graph.labelPosition || 'bottom', datePosition: graph.datePosition || 'top' }))
  const update = (key, value) => set({ ...settings, [key]: value })
  const submit = async event => {
    event.preventDefault()
    const action = event.nativeEvent.submitter?.value
    const next = action === 'preset' ? arrange(graph, records, {}, true) : action === 'arrange' ?
      arrange(graph, records, settings) : { ...graph, ...settings }
    if (await save(next)) close()
  }
  return <form className="op-options" onSubmit={submit}>
    <div className="op-fields">
      <label>{t('延伸方向')}<Choice t={t} label="延伸方向" choices={arrows} value={settings.direction} set={v => update('direction', v)}/></label>
      <label>{t('间距')}<input type="number" className="ob-field" min={pathLimits.minStep} max={pathLimits.maxStep} required
        value={settings.step} onChange={e => update('step', e.target.value && Number(e.target.value))}/></label>
      <label>{t('节点顺序')}<Choice t={t} label="节点顺序" choices={{ manual: '原顺序', asc: '最早在前', desc: '最新在前' }}
        value={settings.order} set={v => update('order', v)}/></label>
      <label>{t('节点间隔')}<Choice t={t} label="节点间隔" choices={{ equal: '等距', time: '按时间间隔' }}
        value={settings.spacing} set={v => update('spacing', v)}/></label>
      <LabelPositions {...{ t, update }} state={settings}/>
    </div>
    <p className="ob-meta">{t('重排会移动已有节点。时间线预设还会按日期排入待安排资料。')}</p>
    <div className="op-row">
      <Button type="submit" value="save" label={t('保留位置，仅保存设置')}>{t('仅保存设置')}</Button>
      <Button type="submit" value="arrange" className="op-main" label={t('按设置重排')}>{t('按设置重排')}</Button>
      <Button type="submit" value="preset" icon="clock" label={t('时间线预设')}>{t('时间线预设')}</Button>
    </div>
  </form>
}

function NodeForm({ t, graph, node, save, close, designing, saving }) {
  const [base] = React.useState(() => ({ label: node.label, date: node.date,
    labelPosition: node.labelPosition, datePosition: node.datePosition }))
  const [draft, set] = React.useState(() => ({ ...base, label: base.label || '', date: base.date || '' }))
  const [discard, setDiscard] = React.useState(false)
  const editor = React.useRef()
  React.useLayoutEffect(() => {
    if (!discard) editor.current?.querySelector('input,select')?.focus({ preventScroll: true })
  }, [discard])
  const modified = Object.keys(base).some(key => (base[key] || '') !== (draft[key] || ''))
  const changed = Object.keys(base).some(key => base[key] !== node[key])
  const update = (key, value) => set({ ...draft, [key]: value })
  const cancel = () => {
    if (saving) return
    if (modified) setDiscard(!discard)
    else close()
  }
  return <form className="op-options op-node-form" ref={editor} data-modified={modified} aria-busy={saving} onKeyDown={e => {
    if (e.key === 'Enter' && e.nativeEvent.isComposing) e.preventDefault()
    if (e.key === 'Escape' && !e.nativeEvent.isComposing) { e.preventDefault(); e.stopPropagation(); cancel() }
  }} onSubmit={async e => {
    e.preventDefault()
    if (changed || discard || saving) return
    if (!modified || await save(editNode(graph, node.id, draft), [], e.currentTarget)) close()
  }}>
    <fieldset disabled={saving || discard} className="op-fields">
      {!designing&&<><label className="op-text">{t('节点标签')}<input className="ob-field" maxLength={pathLimits.label}
        placeholder={t('默认显示资料标题')} value={draft.label} onChange={e => update('label', e.target.value)}/></label>
      <label>{t('节点日期')}<input className="ob-field" type="date" min="0001-01-01" max="9999-12-31"
        value={draft.date} onChange={e => update('date', e.target.value)}/></label></>}
      <LabelPositions {...{ t, update }} state={draft} inherit/>
    </fieldset>
    {discard ? <div className="op-row" role="alert">
      <span>{t('放弃未保存的节点修改？')}</span>
      <Button className="op-main" autoFocus label={t('继续编辑')} onClick={() => setDiscard(false)}>{t('继续编辑')}</Button>
      <Button className="op-danger" label={t('放弃修改')} onClick={close}>{t('放弃修改')}</Button>
    </div> : <div className="op-row">
      <Button label={t('取消')} disabled={saving} onClick={cancel}>{t('取消')}</Button>
      <Button type="submit" disabled={saving || changed} icon="check" label={t('保存节点')} className="op-main">{t('保存节点')}</Button>
      <span className="ob-meta">{t(changed ? '节点内容已更新，请重新打开编辑。' : designing?'预设只保存标签和日期的位置。':'留空时沿用关联资料，原资料不变。')}</span>
    </div>}
  </form>
}

export function RecordChoice({ item, node, t, isSelected, choose }) {
  const active = isSelected(item, node)
  return <Button className="op-check" icon="check" data-record-id={item.id} data-node-id={node?.id}
    label={`${t(active ? '取消选中资料' : '选中资料')} · ${item.title}`} aria-pressed={active}
    title={`${item.title} · ${t('勾选资料时，按住 Shift 可连选。')}`}
    onClick={e => choose(item, node, e)}/>
}

export function RecordRow({ item, node, editable, action, context }) {
  const { t, show, isSelected, selected } = context
  const start = event => {
    const ids = isSelected(item, node) ? [...new Set(selected.map(s => s.recordId))] : [item.id]
    event.dataTransfer.effectAllowed = 'copy'
    event.dataTransfer.setData(recordMime, JSON.stringify(ids))
    event.stopPropagation()
  }
  return <div className="op-row op-record" draggable={editable} onDragStart={editable ? start : undefined}>
    {editable && <Icon name="grip" size={13}/>}
    <RecordChoice {...context} {...{ item, node }}/>
    <button type="button" className="op-open" title={[item.title, item.channel, item.author].filter(Boolean).join(' · ')} onClick={() => show(item, node)}>
      {item.unread && <span className="op-unread" title={t('未读')}/>}{item.title}
    </button>
    {item.date && <time dateTime={item.date}>{item.date.slice(0, 10)}</time>}
    {editable && <Button icon={node ? 'detach' : 'plus'} label={t(node ? '解除节点关联' : '排入路径')} onClick={action}/>}
  </div>
}

export function NodeTools({ graph, node, info, save, widgetId, side, editable, all, context, attach, editing, setEditing,
  linking, setLinking, canConnect, pickRecords, close, designing, saving }) {
  const { t } = context
  if (editing) return <NodeForm {...{ t, graph, node, save, designing, saving }} close={() => setEditing(false)}/>
  if (linking) return <section className="op-row op-panel" aria-label={t('连接节点')}>
    <strong>{t('节点')} {info.number}</strong>
    <Button icon="close" label={t('取消连接')} onClick={() => setLinking(false)}>{t('取消连接')}</Button>
    <span className="ob-meta" role="status">{t('点选图中的节点，或在上方选择终点。')}</span>
  </section>
  const missing = (node.recordIds?.length || 0) - info.records.length
  const bound = new Set(node.recordIds)
  const available = editable && !designing ? all.filter(r => !bound.has(r.id)) : []
  return <section className="op-panel" aria-label={t('节点详情')}>
    <div className="op-row">
      <strong>{t('节点')} {info.number}</strong>
      {editable && <>
        <Button icon="edit" label={t(designing ? '调整标签和日期位置' : '编辑标签和日期')} disabled={saving} onClick={() => setEditing(true)}>{t('编辑')}</Button>
        {graph.nodes.length > 1 && <Button icon="arrow" label={t('连接到已有节点')} disabled={!canConnect || saving}
          title={t(canConnect ? '连接到已有节点' : '没有其他可连接的节点')} onClick={() => setLinking(true)}>{t('连接节点')}</Button>}
        <Button icon="trash" className="op-danger" label={t('移除节点和相邻连线，保留资料')}
          onClick={async () => { if (await save(removeNode(graph, node.id))) close() }}/>
      </>}
      <Button className="op-end" icon="close" label={t('关闭')} onClick={close}/>
    </div>
    {(pickRecords || editable && !designing) && <div className="op-row">
      {pickRecords}
      {editable && !designing && <span draggable className="op-link" title={t('拖到便签以关联此节点')} onDragStart={e => {
        e.stopPropagation()
        e.dataTransfer.effectAllowed = 'copy'
        e.dataTransfer.setData('application/x-observatory-node', JSON.stringify({ widgetId, nodeId: node.id, ...(side && { side }) }))
      }}><Icon name="link" size={15}/>{t('节点链接')}</span>}
      {!!available.length && <select className="ob-field op-add" value="" aria-label={t('关联资料')}
        onChange={e => { if (e.target.value) return attach(node, [e.target.value]) }}>
        <option value="">{t('关联资料')}</option>
        {available.map(item => <option key={item.id} value={item.id}>{[item.title, item.channel, item.date?.slice(0, 10)].filter(Boolean).join(' · ')}</option>)}
      </select>}
    </div>}
    {info.records.map(item => <RecordRow key={item.id} {...{ item, node, context, editable }}
      action={() => save(editNode(graph, node.id, { recordIds: node.recordIds.filter(id => id !== item.id) }))}/>)}
    {missing > 0 && <span className="ob-meta">{t('部分关联资料当前不可见')}</span>}
    {editable && <p className="ob-meta">{t('点箭头延伸或分叉，拖动可指定长度。')}</p>}
  </section>
}

export function EdgeTools({ t, graph, edge, from, to, save, insert, close, control }) {
  const change = patch => save(editEdge(graph, edge.id, patch))
  const bends = edge.type === 'polyline'
  return <section className="op-row op-panel" aria-label={t('编辑连线')}>
    <Button icon="plus" label={t('插入节点')} onClick={() => insert(edge)}>{t('插入节点')}</Button>
    {edge.type !== 'curve' && <Button label={t('增加折点')} disabled={edge.points?.length >= pathLimits.points}
      onClick={() => change(moreBends(edge, from, to))}>{t('增加折点')}</Button>}
    {bends && <Button label={t('移除折点')} onClick={() => {
      const remove = control < edge.points.length ? control : edge.points.length - 1
      const points = edge.points.filter((_, i) => i !== remove)
      change({ type: points.length ? 'polyline' : 'line', points })
    }}>{t('移除折点')}</Button>}
    <Button icon="trash" className="op-danger" label={t('移除连线')}
      onClick={async () => { if (await save({ ...graph, edges: graph.edges.filter(e => e !== edge) })) close() }}/>
    <Button className="op-end" icon="close" label={t('关闭')} onClick={close}/>
    <p className="ob-meta">{t('上方的样式只应用到这段连线。拖动控制点调整形状，双击连线插入节点。')}</p>
  </section>
}
