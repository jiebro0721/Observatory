import { Icon } from './icons.jsx'
import styles from './canvas.css'

export const canvasEnglish = {
  '资料卡': 'Cards', '时间线': 'Timeline', '笔记': 'Notes', '对照表': 'Table',
  '图片': 'Image', '标题': 'Title', '摘要': 'Summary', '渠道': 'Channel', '作者': 'Author',
  '日期': 'Date', '原件': 'Original', '我的笔记': 'My notes', '手填': 'Manual', '未读': 'Unread',
  '展开': 'Details', '编辑资料': 'Edit record', '打开原件': 'Open original', '收录于': 'Added',
  '查看时间线': 'Show on timeline', '定位资料卡': 'Show card', '定位表格行': 'Show row',
  '显示图片': 'Show image', '收起图片': 'Hide image', '打开大图': 'Open full image',
  '图片加载失败，重试': 'Image unavailable. Retry', '日期待补': 'Undated', '全部年份': 'All years',
  '全部渠道': 'All channels', '最新在前': 'Newest first', '最早在前': 'Oldest first',
  '上一页': 'Previous page', '下一页': 'Next page', '添加资料': 'Add record',
  '这里还没有资料': 'No records yet', '手填第一条': 'Add first record',
  '可以从一句摘录或一个原件链接开始。': 'Start with an excerpt or a link to the original.',
  '有了资料，就能按日期回看。': 'Records will appear here in date order.',
  '资料会逐行排列，方便对照。': 'Compare records side by side, one per row.',
  '没有匹配的资料': 'No matching records', '试试更短的关键词。': 'Try a shorter search.',
  '清除筛选': 'Reset filter', '添加组件': 'Add widget', '拖入组件': 'Drop a widget here',
  '选择资料的呈现方式': 'Choose how to view records', '还没有组件': 'No widgets yet',
  '添加资料卡、时间线或对照表，已有资料会自动显示。': 'Add cards, a timeline or a table to display your records.',
  '放一组资料卡，或先写一段笔记。': 'Add cards or begin with a note.',
  '写笔记': 'Write note', '编辑笔记': 'Edit note', '记下想法、摘录或待查的问题…': 'Write an idea, an excerpt or a question…',
  '还没有笔记': 'No notes yet', '保存笔记': 'Save note', '取消': 'Cancel', '保存中': 'Saving',
  '其他窗口更新了笔记。请对照新版修改草稿。': 'This note changed elsewhere. Compare your draft with the latest version.',
  '最新版本': 'Latest version', '空白笔记': 'Empty note', '使用新版': 'Use latest', '继续编辑草稿': 'Keep draft',
  '先保存或取消笔记修改': 'Save or cancel note changes first', '锁定组件': 'Lock widget', '解锁组件': 'Unlock widget',
  '已锁定': 'Locked', '上移': 'Move up', '下移': 'Move down', '移动组件': 'Move widget',
  '拖动或按方向键移动': 'Drag or use arrow keys to move', '移除组件': 'Remove widget', '移除': 'Remove',
  '从面板移除组件？资料仍保留在工程中。': 'Remove this widget? Records will stay in the project.',
  '移除这段笔记？': 'Remove this note?', '请先解锁后面的组件': 'Unlock the following widgets first',
  '拖动过程中工程有更新，请重新移动。': 'The project changed while dragging. Move the widget again.',
}

const kinds = { cards: '资料卡', timeline: '时间线', notes: '笔记', table: '对照表' }
const icons = { cards: 'card', timeline: 'clock', notes: 'note', table: 'table' }
const labels = { image: '图片', title: '标题', text: '摘要', channel: '渠道', author: '作者', date: '日期', url: '原件' }
const defaults = {
  cards: ['image', 'title', 'text', 'channel', 'author', 'date', 'url'],
  timeline: ['date', 'title', 'channel', 'author', 'url'],
  table: ['title', 'channel', 'author', 'date', 'text', 'url'],
}
const widgetMime = 'application/x-observatory-widget'
const moveMime = 'application/x-observatory-move'
const kindOf = widget => widget.component?.kind || widget.type
const yearOf = item => item.date?.slice(0, 4) || '-'
const fieldsOf = widget => widget.component?.fields || defaults[kindOf(widget)]

function nameOf(widget, t) {
  const label = kinds[kindOf(widget)]
  const title = widget.title || widget.component?.title
  return title && title !== label ? title : t(label)
}

function sourceUrl(raw) {
  if (!raw) return null
  try {
    const url = new URL(raw)
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url
  } catch { /* A malformed link must not prevent reading the rest of a record. */ }
  return null
}

function SmallButton({ icon, label, children, className = '', ...props }) {
  return <button type="button" className={`ob-btn ob-quiet oc-tool ${className}`} title={label} aria-label={label} {...props}>
    <Icon name={icon} size={15}/>{children && <span>{children}</span>}
  </button>
}

function Picture({ url, title, t }) {
  const [state, setState] = React.useState('closed')
  if (state !== 'open') {
    const label = t(state === 'failed' ? '图片加载失败，重试' : '显示图片')
    return <button type="button" className="ob-btn ob-quiet oc-reveal" title={`${label} · ${url.hostname}`}
      onClick={() => setState('open')}><Icon name="image" size={15}/>{label}<span>{url.hostname}</span></button>
  }
  return <div className="oc-picture">
    <a href={url.href} target="_blank" rel="noopener noreferrer" title={t('打开大图')} aria-label={t('打开大图')}>
      <img referrerPolicy="no-referrer" alt={title} src={url.href} onError={() => setState('failed')}/>
    </a>
    <SmallButton icon="close" label={t('收起图片')} onClick={() => setState('closed')}/>
  </div>
}

function Original({ url, t }) {
  return <a className="oc-original" href={url.href} target="_blank" rel="noopener noreferrer"
    title={`${t('打开原件')} · ${url.hostname}`}>{t('原件')}<Icon name="external" size={13}/></a>
}

function recordValue(item, field, t) {
  if (field === 'date') return item.date?.slice(0, 10)
  if (field === 'channel' && item.channel === '我的笔记') return t('我的笔记')
  if (field === 'title') return item.title === '我的笔记' || !item.title ? t('我的笔记') : item.title
  return item[field]
}

function Title({ item, value, activate, url, t }) {
  const text = <>{item.unread && <span className="oc-unread" title={t('未读')} role="img" aria-label={t('未读')}/>}{value}</>
  return url
    ? <a href={url.href} target="_blank" rel="noopener noreferrer" title={value} className="oc-title">{text}</a>
    : <button className="oc-title" type="button" onClick={activate} title={value}>{text}</button>
}

function fieldContent(field, item, view) {
  const { t, kind, link, show, locate } = view
  const value = recordValue(item, field, t)
  if (field === 'date' && kind === 'timeline') {
    const added = item.created ? `${t('收录于')} ${new Date(item.created).toLocaleString()}` : ''
    return <button className="oc-date" type="button" title={[item.date, added].filter(Boolean).join(' · ')}
      onClick={locate}>{value || t('日期待补')}</button>
  }
  if (!value) return null
  if (field === 'image' || field === 'url') {
    const url = sourceUrl(value)
    if (!url) return null
    return field === 'image' ? <Picture key={url.href} url={url} title={item.title} t={t}/> : <Original url={url} t={t}/>
  }
  if (field === 'title') return <Title item={item} value={value} t={t} url={kind === 'cards' && sourceUrl(item.url)}
    activate={kind === 'timeline' && link ? locate : show}/>
  if (field === 'text') return <div className="oc-excerpt">{value}</div>
  return <span className={`oc-${field}`} title={item[field]}>{value}</span>
}

function Entry({ item, context, selected, activeRef }) {
  const { kind, fields, t, open, onSelect, link, jumpTo, readOnly } = context
  const show = () => { onSelect(item.id); open('detail', item) }
  const locate = () => link ? jumpTo(item.id, link.id) : show()
  const view = { kind, link, t, show, locate }
  const attrs = {
    ref: selected ? activeRef : null, tabIndex: -1, 'aria-current': selected || undefined,
    className: `oc-entry${selected ? ' oc-current' : ''}`,
  }
  const choose = event => {
    if (!event.target.closest('button,a') && !window.getSelection()?.toString()) onSelect(item.id)
  }
  if (kind === 'table') {
    return <tr {...attrs} onClick={choose}>{fields.map(field => <td key={field} className={`oc-cell-${field}`}>
      {fieldContent(field, item, view) ?? <span className="oc-missing">—</span>}
    </td>)}</tr>
  }
  const jumpLabel = link && t({ timeline: '查看时间线', cards: '定位资料卡', table: '定位表格行' }[kindOf(link)])
  const pieces = []
  // Only group adjacent metadata, so a custom definition keeps its exact field order.
  let metadata = []
  const flush = () => {
    if (metadata.length) pieces.push(<div key={`meta-${pieces.length}`} className="oc-meta">{metadata}</div>)
    metadata = []
  }
  for (const field of fields) {
    const content = fieldContent(field, item, view)
    if (!content) continue
    if (field === 'channel' || field === 'author' || (field === 'date' && kind !== 'timeline')) {
      metadata.push(<React.Fragment key={field}>{content}</React.Fragment>)
    } else {
      flush()
      pieces.push(<React.Fragment key={field}>{content}</React.Fragment>)
    }
  }
  flush()
  const original = fields.at(-1) === 'url' && sourceUrl(item.url) ? pieces.pop() : null
  return <article {...attrs} onClick={choose}>
    {pieces}
    <div className="oc-entry-tools">
      {original}
      <SmallButton icon="book" label={t('展开')} onClick={show}>{t('展开')}</SmallButton>
      {link && <SmallButton icon={icons[kindOf(link)]} label={jumpLabel} onClick={locate} className="oc-locate">
        {kind === 'cards' && t(kinds[kindOf(link)])}
      </SmallButton>}
      {!readOnly && <SmallButton icon="edit" label={t('编辑资料')} onClick={() => open('record', item)}/>}
    </div>
  </article>
}

function Table({ fields, sort, setSort, children, t }) {
  return <div className="oc-scroll" role="region" aria-label={t('对照表')} tabIndex={0}>
    <table><thead><tr>{fields.map(field => {
      const active = sort.by === field
      return <th key={field} className={`oc-cell-${field}`} scope="col"
        aria-sort={active ? (sort.desc ? 'descending' : 'ascending') : undefined}>
        {field === 'image' || field === 'url' ? t(labels[field]) :
          <button type="button" onClick={() => setSort({ by: field, desc: active && !sort.desc })}>
            {t(labels[field])}<Icon name={active && sort.desc ? 'down' : 'up'} size={12}/>
          </button>}
      </th>
    })}</tr></thead><tbody>{children}</tbody></table>
  </div>
}

function Empty({ kind, filtered, canClear, clear, t, open, readOnly }) {
  const hint = { cards: '可以从一句摘录或一个原件链接开始。', timeline: '有了资料，就能按日期回看。', table: '资料会逐行排列，方便对照。' }
  return <div className="oc-empty">
    <Icon name={filtered ? 'search' : icons[kind]} size={23}/>
    <div><strong>{t(filtered ? '没有匹配的资料' : '这里还没有资料')}</strong>
      {!canClear && <p>{t(filtered ? '试试更短的关键词。' : hint[kind])}</p>}
    </div>
    {canClear ? <button type="button" className="ob-btn" onClick={clear}>{t('清除筛选')}</button> :
      !filtered && !readOnly && kind === 'cards' && <button type="button" className="ob-btn" onClick={() => open('record', null)}>
        <Icon name="plus" size={14}/>{t('手填第一条')}</button>}
  </div>
}

function compare(a, b, by, desc) {
  const left = a[by], right = b[by]
  if (!left || !right) return Number(!left) - Number(!right)
  const diff = by === 'date' ? Date.parse(left) - Date.parse(right)
    : typeof left === 'number' ? left - right : left.localeCompare(right)
  return desc ? -diff : diff
}

function Records({ widget, widgets, records, filter, selected, jump, head, ...actions }) {
  const { t, open, readOnly } = actions
  const kind = kindOf(widget), fields = fieldsOf(widget)
  const timeline = kind === 'timeline', table = kind === 'table'
  const limit = widget.component?.limit || (timeline ? 12 : table ? 15 : 6)
  const [page, setPage] = React.useState(0)
  const [sort, setSort] = React.useState({ by: timeline ? 'date' : 'created', desc: true })
  const [facet, setFacet] = React.useState('')
  const activeRef = React.useRef(null), handled = React.useRef(null), followed = React.useRef(null)
  const category = timeline && fields.includes('date') ? yearOf
    : table && fields.includes('channel') ? channelOf : null
  const options = React.useMemo(() => {
    const values = category ? [...new Set(records.map(category).filter(Boolean))].sort() : []
    return timeline ? values.reverse() : values
  }, [records, category, timeline])
  const active = options.includes(facet) ? facet : ''
  const rows = React.useMemo(() => {
    const list = active ? records.filter(item => category(item) === active) : records.slice()
    return list.sort((a, b) => compare(a, b, sort.by, sort.desc) || b.created - a.created)
  }, [records, category, active, sort])
  const pages = Math.ceil(rows.length / limit)
  const current = Math.max(0, Math.min(page, pages - 1))
  const first = current * limit
  const goToPage = next => { setPage(next); start.current?.querySelector('.oc-head')?.scrollIntoView({ block: 'nearest' }) }
  const start = React.useRef(null)
  React.useLayoutEffect(() => { setPage(0) }, [filter, active, sort])
  // A deliberate jump can cross both a page and a year/channel filter. Ordinary
  // page turns stay local and must not keep snapping back to the selection.
  React.useLayoutEffect(() => {
    const target = jump && jump.widget === widget.id && handled.current !== jump && selected === jump.id
    if (!target && followed.current === selected) return
    followed.current = selected
    const index = selected ? rows.findIndex(row => row.id === selected) : -1
    if (target && index < 0 && active) { setFacet(''); return }
    if (index < 0) return
    const next = Math.floor(index / limit)
    if (next !== current) { setPage(next); return }
    if (target && activeRef.current) {
      handled.current = jump
      activeRef.current.focus({ preventScroll: true })
      activeRef.current.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
  }, [selected, jump, widget.id, limit, active, current, rows])

  const link = widgets.find(w => kindOf(w) === (timeline ? 'cards' : 'timeline')) ||
    widgets.find(w => kindOf(w) === 'table')
  const context = { ...actions, fields, kind, link }
  const entries = rows.slice(first, first + limit).map(item => <Entry key={item.id} item={item}
    context={context} selected={item.id === selected} activeRef={activeRef}/>)
  const facetLabel = t(timeline ? '全部年份' : '全部渠道')
  const orderLabel = t(sort.desc ? '最新在前' : '最早在前')
  const tools = <>
    {options.length > 1 && <select aria-label={facetLabel} className="oc-facet" value={active}
      onChange={event => setFacet(event.target.value)}>
      <option value="">{facetLabel}</option>
      {options.map(value => <option key={value} value={value}>{timeline && value === '-' ? t('日期待补') :
        value === '我的笔记' ? t('我的笔记') : value}</option>)}
    </select>}
    {timeline && records.length > 1 && <SmallButton label={orderLabel} icon={sort.desc ? 'down' : 'up'}
      className="oc-sort" onClick={() => setSort({ ...sort, desc: !sort.desc })}>{orderLabel}</SmallButton>}
    {!timeline && !readOnly && <SmallButton label={t('添加资料')} icon="plus" onClick={() => open('record', null)}/>}
  </>
  return <div ref={start} className="oc-records">
    {head(tools, rows.length)}
    {!entries.length ? <Empty {...actions} kind={kind} filtered={!!(filter || active)} canClear={!!active} clear={() => setFacet('')}/> :
      table ? <Table fields={fields} sort={sort} setSort={setSort} t={t}>{entries}</Table> :
        <div className={`oc-${kind}`}>{entries}</div>}
    {pages > 1 && <div className="oc-pages">
      <SmallButton label={t('上一页')} icon="back" disabled={!current} onClick={() => goToPage(current - 1)}/>
      <span aria-live="polite">{current + 1} / {pages}</span>
      <SmallButton label={t('下一页')} icon="arrow" disabled={current + 1 >= pages} onClick={() => goToPage(current + 1)}/>
    </div>}
  </div>
}

function channelOf(item) { return item.channel }

function Notes({ widget, revision, editing, readOnly, head, update, draft, setDraft, busy, t }) {
  const content = widget.content || ''
  const allowed = !readOnly && !widget.locked
  const composing = allowed && (editing || draft)
  const value = draft?.value ?? content
  const changed = value !== content
  const conflict = draft && draft.base !== content && changed
  const begin = () => setDraft({ value, base: content, revision })
  const save = async () => {
    if (!changed || conflict || busy) return
    if (await update({ content: value }, t('保存笔记'), draft.revision)) setDraft(null)
  }
  const editLabel = t(content ? '编辑笔记' : '写笔记')
  return <>
    {head(!composing && allowed && <SmallButton icon="edit" label={editLabel} onClick={begin}/>)}
    <div className="oc-notes">
      {composing ? <>
        {conflict && <div className="oc-conflict" role="alert">
          {t('其他窗口更新了笔记。请对照新版修改草稿。')}
          <details open><summary>{t('最新版本')}</summary><div>{content || t('空白笔记')}</div></details>
          <button type="button" className="ob-btn" onClick={() => setDraft(null)}>{t('使用新版')}</button>
          <button type="button" className="ob-btn" onClick={begin}>{t('继续编辑草稿')}</button>
        </div>}
        <textarea className="ob-field" aria-label={t('笔记')} value={value} disabled={busy} maxLength={20000}
          rows={6} placeholder={t('记下想法、摘录或待查的问题…')} autoFocus={!editing}
          onKeyDown={event => {
            if ((event.metaKey || event.ctrlKey) && event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault(); save()
            }
          }}
          onChange={event => setDraft({ base: draft?.base ?? content, revision: draft?.revision ?? revision, value: event.target.value })}/>
        <div className="oc-note-actions">
          {(changed || !editing) && <button className="ob-btn ob-quiet" type="button" disabled={busy} onClick={() => setDraft(null)}>{t('取消')}</button>}
          <button className="ob-btn ob-primary" type="button" disabled={!changed || conflict || busy} onClick={save}>
            {t(busy ? '保存中' : '保存笔记')}
          </button>
        </div>
      </> : content ? <div className="oc-prose">{content}</div> : allowed ?
        <button className="ob-btn ob-quiet" type="button" onClick={begin}><Icon name="edit" size={15}/>{editLabel}</button> : t('还没有笔记')}
    </div>
  </>
}

function movable(widgets, from, to) {
  return from !== to && !!widgets[from] && !!widgets[to] &&
    !widgets.slice(Math.min(from, to), Math.max(from, to) + 1).some(w => w.locked)
}

function Widget({ widget, widgets, index, revision, editing, busy, update, remove, move, drag, drop, t, draft, setDraft, ...view }) {
  const [confirm, setConfirm] = React.useState(false)
  const kind = kindOf(widget), title = nameOf(widget, t)
  const dirty = draft && draft.value !== (widget.content || '')
  const locked = widget.locked
  const blocked = widgets.slice(index + 1).some(w => w.locked)
  const lockLabel = t(locked ? '解锁组件' : dirty ? '先保存或取消笔记修改' : '锁定组件')
  const removeLabel = t(dirty ? '先保存或取消笔记修改' : blocked ? '请先解锁后面的组件' : '移除组件')
  const head = (tools, count) => <div className="oc-head">
    <div className="oc-name"><Icon name={icons[kind]} size={16}/><h3 title={title}>{title}</h3>
      {count != null && <span className="oc-count">{count}</span>}
      {locked && !editing && <span className="oc-locked" title={t('已锁定')}><Icon name="lock" size={13}/></span>}
    </div>
    {tools && <div className="oc-head-tools">{tools}</div>}
  </div>
  React.useEffect(() => { setConfirm(false) }, [editing, revision])
  // A new version that didn't touch this note can be safely composed into the
  // latest layout. Changes to the same note require explicit review first.
  React.useEffect(() => {
    if (draft && draft.base === (widget.content || '') && draft.revision !== revision) setDraft({ ...draft, revision })
  }, [draft, widget.content, revision])
  const step = direction => move(index, index + direction)
  const modifier = [widget.component?.density === 'compact' && 'oc-compact', widget.component?.accent && 'oc-accent',
    editing && 'oc-editing', drag.active && 'oc-dragging', drop.marker].filter(Boolean).join(' ')
  return <section className={`oc-widget ${modifier}`} aria-label={title} {...drop.events}>
    {editing && <div className="oc-reorder">
      <SmallButton icon="grip" className="oc-grip" label={t('拖动或按方向键移动')} disabled={locked} aria-disabled={busy || locked}
        draggable={!locked && !busy} onDragStart={drag.start} onDragEnd={drag.end} onKeyDown={event => {
          const direction = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key]
          if (direction) { event.preventDefault(); step(direction) }
        }}/>
      <SmallButton icon="up" label={t('上移')} disabled={busy || !movable(widgets, index, index - 1)} onClick={() => step(-1)}/>
      <SmallButton icon="down" label={t('下移')} disabled={busy || !movable(widgets, index, index + 1)} onClick={() => step(1)}/>
      <SmallButton className="oc-lock" icon={locked ? 'lock' : 'unlock'} label={lockLabel} aria-pressed={locked}
        disabled={busy || (!locked && !!dirty)} onClick={() => update({ locked: !locked }, lockLabel)}/>
      <SmallButton className="oc-remove" icon="trash" label={removeLabel} disabled={busy || locked || blocked || !!dirty}
        onClick={() => setConfirm(!confirm)}/>
    </div>}
    {editing && confirm && !dirty && <div className="oc-confirm" role="group">
      <span>{t(kind === 'notes' && widget.content ? '移除这段笔记？' : '从面板移除组件？资料仍保留在工程中。')}</span>
      <button type="button" className="ob-btn ob-quiet" onClick={() => setConfirm(false)}>{t('取消')}</button>
      <button type="button" className="ob-btn oc-remove" onClick={remove} disabled={busy || locked || blocked}>{t('移除')}</button>
    </div>}
    {kind === 'notes' ? <Notes {...view} {...{ widget, head, t, busy, editing, update, draft, setDraft, revision }}/> :
      <Records {...view} {...{ widget, widgets, head, t }}/>}
  </section>
}

export function Canvas({ project, editing, readOnly, t, act, open, selected, onSelect, filter, drafts, setDraftFor }) {
  return <Board key={project.id} project={project} editing={editing && !readOnly} readOnly={readOnly} t={t} act={act}
    open={open} selected={selected} onSelect={onSelect} drafts={drafts} setDraftFor={setDraftFor} filter={(filter || '').trim().toLowerCase()}/>
}

function Board({ project, editing, readOnly, t, act, open, selected, onSelect, filter, drafts, setDraftFor }) {
  const [jump, setJump] = React.useState(null)
  const [busy, setBusy] = React.useState(false)
  const [moving, setMoving] = React.useState(null)
  const [over, setOver] = React.useState(null)
  const pending = React.useRef(false)
  const snapshot = moving?.snapshot || project
  const { columns, widgets } = snapshot.layout
  const stale = project.revision !== snapshot.revision
  const records = React.useMemo(() => filter ? snapshot.records.filter(item =>
    ['title', 'text', 'channel', 'author', 'date', 'url'].some(field => item[field]?.toLowerCase().includes(filter)))
    : snapshot.records, [snapshot.records, filter])
  const jumpTo = (id, widget) => { onSelect(id); setJump({ id, widget }) }
  const end = () => { setMoving(null); setOver(null) }
  React.useEffect(() => { if (!editing) end() }, [editing])

  async function perform(payload) {
    if (pending.current || readOnly) return false
    pending.current = true
    setBusy(true)
    try { await act(payload); return true }
    catch { return false } // The parent presents action errors. Keep unsaved edits here.
    finally { pending.current = false; setBusy(false) }
  }
  const save = (next, reason, revision = snapshot.revision) =>
    perform({ action: 'layout', layout: { columns, widgets: next }, revision, reason })

  function move(from, to) {
    if (!editing || stale || !movable(widgets, from, to)) return
    const next = widgets.slice()
    next.splice(to, 0, next.splice(from, 1)[0])
    return save(next, t('移动组件'))
  }
  function drag(index) {
    return { active: moving?.index === index, end, start: event => {
      event.dataTransfer.effectAllowed = 'move'
      event.dataTransfer.setData(moveMime, widgets[index].id)
      setMoving({ snapshot: project, index })
    } }
  }
  function drop(index) {
    if (!editing || busy || stale) return {}
    const valid = moving ? movable(widgets, moving.index, index) : !widgets.slice(index).some(w => w.locked)
    if (!valid) return {}
    const marker = over === index ? (moving && moving.index < index ? 'oc-after' : 'oc-before') : ''
    return { marker, events: {
      onDragOver(event) {
        if (!event.dataTransfer.types.includes(moving ? moveMime : widgetMime)) return
        event.preventDefault()
        event.dataTransfer.dropEffect = moving ? 'move' : 'copy'
        setOver(index)
      },
      onDragLeave(event) {
        if (!event.currentTarget.contains(event.relatedTarget)) setOver(value => value === index ? null : value)
      },
      onDrop(event) {
        event.preventDefault()
        event.stopPropagation()
        end()
        if (moving) {
          if (event.dataTransfer.getData(moveMime) === widgets[moving.index].id) move(moving.index, index)
        } else {
          const type = event.dataTransfer.getData(widgetMime)
          if (type) perform({ action: 'widget.add', type, before: widgets[index]?.id })
        }
      },
    } }
  }
  const tail = drop(widgets.length)
  const pair = columns === 2 && widgets.length === 2 && kindOf(widgets[0]) === 'cards' && kindOf(widgets[1]) === 'timeline'
  return <div className="ob-canvas" aria-busy={busy}>
    <style>{styles}</style>
    {editing&&columns===2&&<p className="oc-narrow-note">{t('已保存双栏布局。窄栏内按顺序单列显示。')}</p>}
    {stale && <div role="status" className="oc-conflict">{t('拖动过程中工程有更新，请重新移动。')}</div>}
    <div className={`oc-grid ${columns === 2 ? 'oc-two' : ''} ${pair ? 'oc-pair' : ''}`}>
      {widgets.map((widget, index) => <Widget key={widget.id} {...{ widget, widgets, index, editing, readOnly, busy, t, move,
        records, selected, jump, jumpTo, onSelect, open, filter }} revision={snapshot.revision}
        draft={drafts[widget.id]} setDraft={value=>setDraftFor(widget.id,value)}
        drag={drag(index)} drop={drop(index)}
        update={(patch, reason, revision) => save(widgets.map(w => w === widget ? { ...w, ...patch } : w), reason, revision)}
        remove={() => save(widgets.filter(w => w !== widget), t('移除组件'))}/>) }
    </div>
    {!widgets.length ? <div className={`oc-blank ${tail.marker || ''}`} {...tail.events}>
      <Icon name="stack" size={26}/>
      <strong>{t(readOnly ? '还没有组件' : '选择资料的呈现方式')}</strong>
      {!readOnly && <>
        <p>{t(project.records.length ? '添加资料卡、时间线或对照表，已有资料会自动显示。' : '放一组资料卡，或先写一段笔记。')}</p>
        <div><button type="button" className="ob-btn ob-primary" onClick={() => open('widgets')}>
          <Icon name="plus" size={15}/>{t('添加组件')}</button>
          {!project.records.length && <button type="button" className="ob-btn" onClick={() => open('record', null)}>{t('手填第一条')}</button>}
        </div>
      </>}
    </div> : editing && <button type="button" className={`ob-btn ob-quiet oc-tail ${tail.marker || ''}`}
      {...tail.events} onClick={() => open('widgets')}><Icon name="plus" size={15}/>{t(over === widgets.length ? '拖入组件' : '添加组件')}</button>}
  </div>
}
