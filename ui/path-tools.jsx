import { Icon } from './icons.jsx'
import { pathLimits } from '../server/path.js'
import { arrange, directions, editEdge, editNode, moreBends, route } from './path-model.js'
import { composing } from './board-math.js'
import { useInspector } from './inspector.js'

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

function materialTitle(t, { materials, number, label }) {
  const explained = materials.some(item => item.explanation)
  const stale = materials.some(item => item.explanation && item.record.explanationStale)
  const title = t(!explained ? '资料链接' : materials.some(item => item.links.length) ? '资料说明与链接' : '资料说明')
  const name = [title, `${t('节点')} ${number}`, label, stale && t('待更新')].filter(Boolean).join(' · ')
  return { title, name, stale, explained }
}

function MaterialPanel({ t, id, entry, trigger, dismiss, close, onKeyDown }) {
  const panel = React.useRef()
  useInspector(panel, true, dismiss, { width: 320, trigger })
  React.useLayoutEffect(() => { panel.current?.focus({ preventScroll: true }) }, [trigger])
  const { name, title } = materialTitle(t, entry)
  return <div ref={panel} id={id} className="op-material-info ow-inspector" popover="manual" role="dialog" tabIndex={-1}
    aria-label={name} onKeyDown={onKeyDown} onBlur={e => {
      if (e.relatedTarget && e.relatedTarget !== trigger.current && !e.currentTarget.contains(e.relatedTarget)) dismiss()
    }}>
    <div className="op-row op-info-heading">
      <strong>{t('节点')} {entry.number} · {title}</strong>
      <Button className="op-end" icon="close" label={t('关闭')} onClick={close}/>
    </div>
    {entry.materials.map(({ record, explanation, links }) => <section key={record.id} className="op-material-info-item">
      <strong>{record.title && record.title !== '我的笔记' ? record.title : t('我的笔记')}</strong>
      {explanation && <>
        <div className="op-row ob-meta">{t('Agent 整理')}
          {record.explanationStale && <span className="op-info-stale">{t('待更新')}</span>}
        </div>
        <p>{explanation}</p>
      </>}
      {links.map(({ href, field }) => <div key={field ? `values.${field.id}` : 'url'}>
        <div className="ob-meta">{field?.name || t('原件链接')}</div>
        <a href={href} target="_blank" rel="noopener noreferrer" draggable={false}>{href}<Icon name="external" size={13}/></a>
      </div>)}
    </section>)}
  </div>
}

// Keep a single open panel outside the scrollable, scaled scene. It follows
// the node ID, so filtering or refreshing never reveals a cached old record.
export function useMaterialInfo(t, info) {
  const id = React.useId()
  const [trigger, setTrigger] = React.useState(null)
  const entry = trigger && info.get(trigger.nodeId)
  const visible = !!entry?.materials.length
  const dismiss = () => setTrigger(null)
  const close = () => { dismiss(); trigger.current?.focus({ preventScroll: true }) }
  const onKeyDown = e => {
    if (e.key !== 'Escape' || composing(e)) return
    e.preventDefault(); e.stopPropagation(); close()
  }
  React.useLayoutEffect(() => { if (trigger && !visible) dismiss() }, [trigger, visible])
  function preview(nodeId) {
    const node = info.get(nodeId)
    if (!node.materials.length) return null
    const { explained, name, stale } = materialTitle(t, node)
    const expanded = trigger?.nodeId === nodeId
    return <button type="button" className="op-info-trigger" title={name} aria-label={name} data-stale={stale}
      aria-haspopup="dialog" aria-expanded={expanded} aria-controls={expanded ? id : undefined}
      onPointerDown={e => e.stopPropagation()} onKeyDown={expanded ? onKeyDown : undefined}
      onClick={e => {
        e.stopPropagation()
        setTrigger(expanded ? null : { nodeId, current: e.currentTarget })
      }}><Icon name={explained ? 'book' : 'link'} size={15}/></button>
  }
  const panel = visible && <MaterialPanel {...{ t, id, entry, trigger, dismiss, close, onKeyDown }}/>
  return { preview, panel }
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

export function LayoutOptions({ t, graph, records, save, saving, close, modified, onDirty }) {
  const editor = React.useRef()
  const [initial] = React.useState(() => ({ direction: graph.direction || 'e', step: graph.step || 196,
    order: graph.order || 'manual', spacing: graph.spacing || 'equal',
    labelPosition: graph.labelPosition || 'bottom', datePosition: graph.datePosition || 'top' }))
  const [settings, set] = React.useState(initial)
  const update = (key, value) => {
    const next = { ...settings, [key]: value }
    onDirty(Object.keys(initial).some(k => initial[k] !== next[k]))
    set(next)
  }
  const submit = async event => {
    event.preventDefault()
    const action = event.nativeEvent.submitter?.value
    const next = action === 'preset' ? arrange(graph, records, {}, true) : action === 'arrange' ?
      arrange(graph, records, settings) : { ...graph, ...settings }
    if (await save(next, [], event.currentTarget)) close()
  }
  return <form className="op-options op-layout-form" ref={editor} data-modified={modified} aria-busy={saving} onSubmit={submit} aria-label={t('排列节点')}>
    <LineStyle {...{ t, graph, saving }} save={next => save(next, [], editor.current)}/>
    <div className="op-row"><strong>{t('排列节点')}</strong>
      <Button icon="close" className="op-end" disabled={saving} label={t('关闭')} onClick={close}/>
    </div>
    <fieldset className="op-fields" disabled={saving}>
      <label>{t('延伸方向')}<Choice t={t} label="延伸方向" choices={arrows} value={settings.direction} set={v => update('direction', v)}/></label>
      <label>{t('间距')}<input type="number" className="ob-field" min={pathLimits.minStep} max={pathLimits.maxStep} required
        value={settings.step} onChange={e => update('step', e.target.value && Number(e.target.value))}/></label>
      <label>{t('节点顺序')}<Choice t={t} label="节点顺序" choices={{ manual: '原顺序', asc: '最早在前', desc: '最新在前' }}
        value={settings.order} set={v => update('order', v)}/></label>
      <label>{t('节点间隔')}<Choice t={t} label="节点间隔" choices={{ equal: '等距', time: '按时间间隔' }}
        value={settings.spacing} set={v => update('spacing', v)}/></label>
      <LabelPositions {...{ t, update }} state={settings}/>
    </fieldset>
    <p className="ob-meta">{t('重排会移动已有节点。时间线预设还会按日期排入待安排资料。')}</p>
    <div className="op-row">
      <Button type="submit" value="save" disabled={saving} label={t('保留位置，仅保存设置')}>{t('仅保存设置')}</Button>
      <Button type="submit" value="arrange" disabled={saving} className="op-main" label={t('按设置重排')}>{t('按设置重排')}</Button>
      <Button type="submit" value="preset" disabled={saving} icon="clock" label={t('时间线预设')}>{t('时间线预设')}</Button>
    </div>
  </form>
}

function NodeForm({ t, graph, node, info, save, close, designing, saving }) {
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
    if (composing(e)) { if (e.key === 'Enter') e.preventDefault(); return }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel() }
    if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && ['Enter','s'].includes(e.key)) {
      e.preventDefault(); e.stopPropagation()
      if (!e.repeat && !saving && !discard && !changed) e.currentTarget.requestSubmit()
    }
  }} onSubmit={async e => {
    e.preventDefault()
    if (changed || discard || saving) return
    if (!modified || await save(editNode(graph, node.id, draft), [], e.currentTarget)) close()
  }}>
    <strong>{t('正在编辑节点')} · {info.number}</strong>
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
      <Button type="submit" disabled={saving || changed} icon="check" label={t('保存节点')} aria-keyshortcuts="Control+Enter Meta+Enter Control+s Meta+s" title={`${t('保存节点')} · Ctrl + Enter`} className="op-main">{t('保存节点')}</Button>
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

export function NodeTools({ graph, node, info, save, widgetId, remove, editable, all, context, attach, editing, edit, finishEditing,
  branching, toggleBranch, linking, setLinking, canConnect, pickRecords, close, designing, saving }) {
  const { t } = context
  if (editing) return <NodeForm {...{ t, graph, node, info, save, designing, saving }} close={finishEditing}/>
  if (linking) return <section className="op-row op-panel" aria-label={t('连接节点')}>
    <strong>{t('节点')} {info.number}</strong>
    <Button icon="close" label={t('取消连接')} onClick={() => setLinking(false)}>{t('取消连接')}</Button>
    <span className="ob-meta" role="status">{t('点选图中的节点，或用定位列表选择终点。')}</span>
  </section>
  const missing = (node.recordIds?.length || 0) - info.records.length
  const bound = new Set(node.recordIds)
  const available = editable && !designing ? all.filter(r => !bound.has(r.id)) : []
  return <section className="op-panel" aria-label={t('节点详情')}>
    <div className="op-row op-node-heading">
      <strong title={info.label}>{t('节点')} {info.number}{info.label && ` · ${info.label}`}</strong>
      <Button className="op-end" icon="close" label={t('关闭')} onClick={close}/>
    </div>
    {editable && <div className="op-row op-node-actions">
      <Button icon="edit" className="op-main" label={t(designing ? '调整标签和日期位置' : '编辑标签和日期')} disabled={saving} onClick={() => edit(node)}>{t('编辑')}</Button>
      <Button icon="plus" label={t('延伸或分叉')} aria-expanded={branching} disabled={saving} onClick={toggleBranch}><span>{t('延伸')}</span></Button>
      {graph.nodes.length > 1 && <Button icon="arrow" label={t('连接到已有节点')} disabled={!canConnect || saving}
        title={t(canConnect ? '连接到已有节点' : '没有其他可连接的节点')} onClick={() => setLinking(true)}><span>{t('连接')}</span></Button>}
      <Button icon="trash" className="op-danger op-end" label={t('移除节点和相邻连线，保留资料')} disabled={saving} onClick={remove}/>
    </div>}
    {branching && <p className="ob-meta" role="status">{t('点箭头延伸或分叉，拖动可指定长度。')}</p>}
    {info.records.map(item => <RecordRow key={item.id} {...{ item, node, context, editable }}
      action={() => save(editNode(graph, node.id, { recordIds: node.recordIds.filter(id => id !== item.id) }))}/>)}
    {missing > 0 && <span className="ob-meta">{t('部分关联资料当前不可见')}</span>}
    {(pickRecords || editable && !designing) && <details className="op-links">
      <summary>{t(info.records.length ? '资料与引用' : '关联资料')}</summary>
      <div className="op-row">
        {pickRecords}
        {editable && !designing && <span draggable className="op-link" title={t('拖到便签以关联此节点')} onDragStart={e => {
          e.stopPropagation()
          e.dataTransfer.effectAllowed = 'copy'
          e.dataTransfer.setData('application/x-observatory-node', JSON.stringify({ widgetId, nodeId: node.id }))
        }}><Icon name="link" size={15}/>{t('节点链接')}</span>}
        {!!available.length && <select className="ob-field op-add" value="" disabled={saving} aria-label={t('关联资料')}
          onChange={e => { if (e.target.value) return attach(node, [e.target.value]) }}>
          <option value="">{t('关联资料')}</option>
          {available.map(item => <option key={item.id} value={item.id}>{[item.title, item.channel, item.date?.slice(0, 10)].filter(Boolean).join(' · ')}</option>)}
        </select>}
      </div>
    </details>}
  </section>
}

export function EdgeTools({ t, graph, edge, from, to, save, saving, insert, close, control, remove }) {
  const change = patch => save(editEdge(graph, edge.id, patch))
  const bends = edge.type === 'polyline'
  return <section className="op-row op-panel" aria-label={t('编辑连线')}>
    <LineStyle {...{ t, graph, edge, from, to, save, saving }}/>
    <Button icon="plus" label={t('插入节点')} disabled={saving} onClick={() => insert(edge)}>{t('插入节点')}</Button>
    {edge.type !== 'curve' && <Button label={t('增加折点')} disabled={saving || edge.points?.length >= pathLimits.points}
      onClick={() => change(moreBends(edge, from, to))}>{t('增加折点')}</Button>}
    {bends && <Button label={t('移除折点')} disabled={saving} onClick={() => {
      const remove = control < edge.points.length ? control : edge.points.length - 1
      const points = edge.points.filter((_, i) => i !== remove)
      change({ type: points.length ? 'polyline' : 'line', points })
    }}>{t('移除折点')}</Button>}
    <Button icon="trash" className="op-danger" label={t('移除连线')} disabled={saving} onClick={remove}/>
    <Button className="op-end" icon="close" label={t('关闭')} disabled={saving} onClick={close}/>
    <p className="ob-meta">{t('上方的样式只应用到这段连线。拖动控制点调整形状，双击连线插入节点。')}</p>
  </section>
}
