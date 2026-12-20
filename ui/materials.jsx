import { Icon } from './icons.jsx'
import { imageRef } from '../server/attachment-ref.js'
import { Attachment } from './attachments.js'
import { useInspector } from './inspector.js'
import { referenceKey } from './references.js'
import { hasExplanation, recordLink } from './record-view.js'
import { sourceNames } from './source-model.js'
import {
  accepts, beginQuickEdit, boxHits, checkPayload, chooseMaterials, detailRef, draftStatus, excludedContent, explanationChange,
  fieldChanged, fieldDraft, fieldNames, fieldValue, filterMaterials, importWouldReplace, inputLimit, isInline, keys, materialDay,
  materialFragment, materialList, materialNames, materialPrompt, materialRange, materialRef, materialSelection,
  materialTarget, materialType, parseData, parseTable, patchField, prepareMaterialFile, recordMime, splitTags, tableText,
} from './material-model.js'

export { materialsEnglish } from './material-messages.js'

const icons = { text:'note', link:'link', image:'image', document:'book', table:'table', data:'stack' }
const stamp = time => Number.isFinite(time) ? new Date(time).toLocaleString() : ''
const selections = props => Array.isArray(props.selected) ? props.selected : props.refs ?? []
const labelOf = (r, t) => !r.title || r.title === '我的笔记' ? t('我的笔记') : r.title
const format = (value, t) => typeof value === 'boolean' ? t(value ? '是' : '否') : Array.isArray(value) ? value.join(', ') : value ?? ''
const composing = e => e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229
const preventIme = e => { if (e.key === 'Enter' && composing(e)) e.preventDefault() }

export function Tool({ icon, label, children, className = '', buttonRef, ...props }) {
  return <button type="button" ref={buttonRef} className={`ob-btn ob-quiet ${className}`} title={label} aria-label={label} {...props}>
    {icon && <Icon name={icon} size={15}/>}{children}
  </button>
}

// Mount the inspector only for the open panel, not once per record in a long list.
function ToolPanel({ t, id, label, title, trigger, dismiss, close, children }) {
  const panel = React.useRef(null)
  useInspector(panel, true, dismiss, { width:300, trigger })
  React.useLayoutEffect(() => {
    panel.current?.querySelector(':enabled')?.focus({ preventScroll:true })
  }, [])
  return <div ref={panel} id={id} role="dialog" aria-label={title} popover="manual" className="ow-inspector om-tool-panel">
    <div className="ob-flex om-tool-heading"><strong className="ob-grow">{label}</strong>
      <Tool icon="close" label={t('关闭')} onClick={close}/></div>
    {children}
  </div>
}

export function useToolPanel(t, label, title = label) {
  const [expanded, setExpanded] = React.useState(false)
  const trigger = React.useRef(null), id = React.useId()
  const dismiss = () => setExpanded(false)
  const close = () => { dismiss(); trigger.current?.focus({ preventScroll:true }) }
  const button = { label, 'aria-label':title, buttonRef:trigger, 'aria-haspopup':'dialog',
    'aria-expanded':expanded, 'aria-controls':expanded ? id : undefined, onClick:() => setExpanded(!expanded) }
  const onKeyDown = e => {
    if (expanded && e.key === 'Escape' && !composing(e)) { e.stopPropagation(); e.preventDefault(); close() }
  }
  const panel = children => expanded && <ToolPanel {...{ t, id, label, title, trigger, dismiss, close }}>{children()}</ToolPanel>
  return { button, panel, close, onKeyDown }
}

export function RecordActions({ t, title, children, more, starred, onStar, busy, starLabel = t(starred ? '取消收藏' : '收藏') }) {
  const { button, panel, close, onKeyDown } = useToolPanel(t, t('更多操作'), `${t('更多操作')} · ${title}`)
  const run = fn => () => { close(); fn() }
  const star = onStar && <Tool icon="star" className="om-star" label={starLabel} aria-label={`${starLabel} · ${title}`}
    disabled={busy} aria-pressed={!!starred} onClick={run(onStar)}>{!starred && starLabel}</Tool>
  return <div className="om-record-tools" onKeyDown={onKeyDown}>
    <div className="ob-flex om-actions" role="group" aria-label={`${t('资料操作')} · ${title}`}>
      {children}
      {starred && (star || <span role="img" className="om-star" aria-label={t('已收藏')}><Icon name="star" size={15}/></span>)}
      {more && <Tool icon="more" {...button}>
        <span className="om-action-label">{t('更多')}</span></Tool>}
    </div>
    {more && panel(() => <div className="om-secondary">
      {!starred && star}{more(run)}
    </div>)}
  </div>
}

function Choices({ options, ...props }) {
  return <select className="ob-field" {...props}>{options.map(([value,label]) =>
    <option key={value} value={value}>{label}</option>)}</select>
}

function useSave(act) {
  const pending = React.useRef(false)
  const live = React.useRef(true)
  React.useEffect(() => {
    live.current = true
    return () => { live.current = false }
  },[])
  const [busy, setBusy] = React.useState(false)
  const [problem, setProblem] = React.useState('')
  async function run(payload, success, form) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setProblem('')
    try {
      const saved = await act(payload, form)
      if (live.current) success?.(saved)
    }
    catch (e) { setProblem(e.message) }
    finally { pending.current = false; setBusy(false) }
  }
  return { busy, run, problem, setProblem }
}

function ErrorLine({ t, message }) {
  return message ? <div role="alert" className="ob-meta om-error">{t(message,{error:true})}</div> : null
}

function ValueInput({ t, fieldKey, field, initial, ...props }) {
  const common = { name:fieldKey, className:'ob-field', ...props }
  if (common.value == null) common.defaultValue = initial ?? ''
  if (field?.type === 'boolean') return <Choices {...common} options={[[ '', t('留空') ], ['true', t('是')], ['false', t('否')]]}/>
  if (fieldKey === 'text') return <textarea {...common} rows={4} maxLength={inputLimit(fieldKey)}/>
  const type = field?.type ?? (['url','image'].includes(fieldKey) ? 'url' : 'text')
  return <input {...common} type={type} step={type === 'number' ? 'any' : undefined}
    maxLength={inputLimit(fieldKey,type)}/>
}

export function MaterialPrompt({ t, prompt, cancel, confirm }) {
  const dialog = React.useRef(null)
  const heading = React.useId()
  React.useLayoutEffect(() => {
    const el = dialog.current
    el.showModal()
    return () => el.close()
  },[])
  const deleting = prompt.kind === 'delete', discard = prompt.kind === 'discard'
  const [headingText,action] = {
    delete:['移到回收站','确认移到回收站'], discard:['还有内容未保存','放弃草稿'],
    replace:['替换现有内容？','替换内容'], revert:['恢复这个版本？','恢复为新版本'],
    omit:['有些内容不会保存','仍要保存'],
  }[prompt.kind]
  return <dialog ref={dialog} className="ob-modal om-confirm" aria-labelledby={heading} onCancel={e => {
    e.preventDefault(); e.stopPropagation(); cancel()
  }}>
    <strong id={heading}>{t(headingText)}</strong>
    <p>{prompt.label}</p>
    {!!prompt.hidden && <p className="om-error">{t('其中有')} {prompt.hidden} {t('条资料未显示在当前列表中。')}</p>}
    {prompt.message && <p className="ob-meta">{t(prompt.message)}</p>}
    {deleting && <p className="ob-meta">{t('资料会从所有组件中移除，之后可以从回收站恢复。')}</p>}
    {prompt.discard && <p className="om-error">{t('未保存的快速编辑也会被放弃。')}</p>}
    <div className="ob-flex">
      <button className="ob-btn" type="button" autoFocus onClick={cancel}>{t(discard || prompt.kind === 'omit' ? '继续编辑' : '取消')}</button>
      <button className="ob-btn om-danger" type="button" onClick={confirm}>{t(action)}</button>
    </div>
  </dialog>
}

function useQuickEdit(t, act, project) {
  const [edit,setEdit] = React.useState(null)
  const [prompt,setPrompt] = React.useState(null)
  const { busy, run, problem, setProblem } = useSave(act)
  const form = React.useRef(null)
  const focus = () => form.current?.querySelector('.ob-field')?.focus()
  const done = () => { setEdit(null); setProblem('') }
  function leave(action, next) {
    if (busy) return
    const question = materialPrompt(edit,{next})
    if (question?.kind === 'keep') { focus(); return }
    const proceed = () => { done(); action?.() }
    if (question) setPrompt({ ...question, label:edit.title, proceed })
    else proceed()
  }
  const begin = (record,key) => {
    const next = beginQuickEdit(record,key)
    leave(() => setEdit(next), next)
  }
  function remove(ids, action, hidden = 0) {
    if (busy || !ids.length) return
    const question = materialPrompt(edit, {deleting:ids,hidden})
    const names = ids.slice(0,3).map(id => project.records.find(r => r.id === id)).filter(Boolean).map(r => labelOf(r,t))
    const label = [ids.length > 1 && `${ids.length} ${t('条资料')}`, ...names, ids.length > 3 && '…'].filter(Boolean).join(' · ')
    setPrompt({ ...question, label, proceed:() => action(question.ids, () => {
      if (edit && question.ids.includes(edit.id)) done()
    }, question.discard ? form.current : undefined) })
  }
  function cancel() {
    setPrompt(null)
    if (prompt.kind === 'discard') requestAnimationFrame(focus)
  }
  const dialog = prompt && <MaterialPrompt t={t} prompt={prompt} cancel={cancel} confirm={() => {
    setPrompt(null)
    prompt.proceed()
  }}/>
  return { edit, setEdit, begin, leave, remove, done, dialog, form, busy, run, problem }
}

// Compare only the field being edited. The user can explicitly accept a
// newer baseline without losing the draft typed before the refresh.
function QuickEdit({ t, quick, project, record, saved, outside }) {
  const { edit, setEdit, done, busy, run, problem } = quick
  const fieldKey = edit.key
  const { latest, changed, dirty, missing } = draftStatus(edit,record)
  const field = project.fields?.find(f => `values.${f.id}` === fieldKey)
  const label = field?.name || t(keys[fieldKey])
  return <form ref={quick.form} className="om-quick" aria-busy={busy} data-modified={dirty} onClick={e => e.stopPropagation()}
    onReset={e => { e.preventDefault(); if (!busy) quick.leave() }}
    onKeyDown={e => {
      if (composing(e)) return preventIme(e)
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); quick.leave() }
    }} onSubmit={e => {
      e.preventDefault()
      if (missing || changed || busy) return
      const item = patchField(edit.id, fieldKey, edit.value)
      run({action:'materials.save', item}, () => { done(); saved?.() }, e.currentTarget)
    }}>
    <label>{label}<ValueInput t={t} fieldKey={fieldKey} field={field} value={edit.value}
      onChange={e => setEdit({ ...edit, value:e.target.value })} autoFocus={!outside && !dirty} disabled={busy}/></label>
    {missing && <div role="alert" className="ob-meta">{t('资料已移除，可复制草稿后取消编辑。')}</div>}
    {changed && <div role="alert" className="ob-meta">
      {t('其他窗口保存了以下内容')}<p className="om-copy">{latest == null || latest === '' ? t('留空') : format(latest,t)}</p>
      <button className="ob-btn" type="button" onClick={() => setEdit({ ...edit, base:latest })}>{t('已对照新版，继续编辑我的草稿')}</button>
    </div>}
    <div className="ob-flex">
      <button className="ob-btn ob-primary" disabled={busy || changed || missing}>{t('保存')}</button>
      <button type="reset" className="ob-btn ob-quiet" disabled={busy}>{t('取消')}</button>
    </div>
    <ErrorLine t={t} message={problem}/>
  </form>
}

function useFieldEditor(t, act, fields) {
  const [draft, setDraft] = React.useState(() => fieldDraft())
  const [base, setBase] = React.useState(null)
  const [prompt, setPrompt] = React.useState(null)
  const { busy, run, problem, setProblem } = useSave(act)
  const dirty = fieldChanged(draft,base)
  function reset(field) {
    setBase(field)
    setDraft(fieldDraft(field))
    setProblem('')
  }
  function leave(callback, next) {
    if (busy) return
    const proceed = () => { reset(next); callback?.() }
    if (!dirty) return proceed()
    setPrompt({ kind:'discard', label:draft.name || t('自定义字段'), proceed })
  }
  const dialog = prompt && <MaterialPrompt t={t} prompt={prompt} cancel={() => setPrompt(null)} confirm={() => {
    setPrompt(null)
    prompt.proceed()
  }}/>
  const stale = !!base && fieldChanged(base,fields.find(f => f.id === base.id))
  return { draft, setDraft, busy, dirty, leave, dialog, stale, problem, run, reset }
}

function FieldManager({ t, fields, editor, feedback }) {
  const { draft, setDraft, busy, dirty, leave, stale, problem, run, reset } = editor
  const { id, name, type } = draft
  const selected = fields.find(f => f.id === id)
  return <form className="om-panel om-field-editor" onKeyDown={preventIme} aria-busy={busy} data-modified={dirty} onSubmit={e => {
    e.preventDefault()
    if (busy || stale || !dirty || !name.trim()) return
    run({ action:'materials.field', field:{ id:id || undefined, name, type } }, () => {
      reset()
      feedback(t(id ? '字段已更新' : '字段已添加'))
    }, e.currentTarget)
  }}>
    <div className="ob-flex">
      <label>{t('自定义字段')}<Choices value={id} disabled={busy} onChange={e => leave(null, fields.find(f => f.id === e.target.value))}
        options={[[ '', t('新增字段') ], ...fields.map(f => [f.id, f.name])]}/></label>
      <label>{t('字段名称')}<input name="fieldName" className="ob-field" required maxLength={48} disabled={busy}
        value={name} onChange={e => setDraft({ ...draft, name:e.target.value })} placeholder={t('例如，价格或续航')}/></label>
      <label>{t('字段类型')}<Choices name="fieldType" value={type} disabled={busy} onChange={e => setDraft({ ...draft, type:e.target.value })}
        options={Object.entries(fieldNames).map(([value,label]) => [value,t(label)])}/></label>
      <button className="ob-btn" disabled={busy || stale || !dirty || !name.trim()}>{t(id ? '保存更改' : '添加字段')}</button>
      {(dirty || stale) && <button type="button" className="ob-btn ob-quiet" disabled={busy} onClick={() => leave(null, selected)}>{t('取消')}</button>}
    </div>
    <ErrorLine t={t} message={stale ? '字段已更新，请复制草稿后重新选择字段。' : problem}/>
  </form>
}

function Filters({ records, filter, set, t }) {
  const options = (items, title, selected) => [[ '', t(title) ], ...[...new Set([...items,selected].filter(Boolean))].sort().map(item => [item,item])]
  const input = name => ({ value:filter[name] ?? '', onChange:e => set(name, e.target.value) })
  return <div className="ob-flex om-panel">
    <label>{t('来源')}<Choices {...input('channel')} options={options(records.map(r => r.channel), '所有来源', filter.channel)}/></label>
    <label>{t('类型')}<Choices {...input('type')}
      options={[[ '', t('所有类型') ], ...Object.entries(materialNames).map(([value,label]) => [value,t(label)])]}/></label>
    <label>{t('标签')}<Choices {...input('tag')} options={options(records.flatMap(r => r.tags ?? []), '所有标签', filter.tag)}/></label>
    <label>{t('起始日期')}<input className="ob-field" type="date" {...input('from')} max={filter.to}/></label>
    <label>{t('截止日期')}<input className="ob-field" type="date" {...input('to')} min={filter.from}/></label>
    <span className="ob-meta">{t('按发布日期筛选，未填写时用收录日期。')}</span>
  </div>
}

function SelectionBar({ t, selection, trash, busy, readOnly, clear, perform, remove, place, bring, records, narrow }) {
  const { active, ids, matching, outside, collapsed } = selection
  const [menu, setMenu] = React.useState('')
  const [tagText, setTagText] = React.useState('')
  const tags = splitTags(tagText)
  const rows = ids.map(id => records.get(id))
  const unread = rows.some(r => r.unread), starred = rows.every(r => r.star)
  const stale = active.some(ref => ref.version != null && ref.version !== (records.get(ref.recordId)?.version ?? 1))
  const applyTags = operation => perform(operation, ids, { tags }, clear)
  const toggleMenu = name => setMenu(menu === name ? '' : name)
  return <section className="om-selection" aria-label={t('批量操作')}>
    <div className="ob-flex">
      <strong aria-live="polite">{!trash && <>{active.length} {t('项引用')} · </>}{ids.length} {t('条资料')}</strong>
      {!readOnly && (trash ? <button type="button" className="ob-btn ob-primary" disabled={busy} onClick={() => perform('restore', ids, {}, clear)}>
        <Icon name="undo"/>{t('恢复资料')}</button> : <>
        <button type="button" className="ob-btn ob-primary" disabled={busy || stale || active.length > 100} onClick={() => bring(active)}>
          <Icon name="chat"/>{t('带入对话')}</button>
        <button type="button" className="ob-btn" disabled={busy} draggable onDragStart={e => {
          e.dataTransfer.effectAllowed = 'copy'
          e.dataTransfer.setData(recordMime, JSON.stringify(ids))
        }} onClick={() => place(ids)}><Icon name="plus"/>{t('加入画板')}</button>
        <button type="button" className="ob-btn ob-quiet" disabled={busy} onClick={() => perform(unread ? 'read' : 'unread', ids)}>
          <Icon name="check"/>{t(unread ? '标为已读' : '标为未读')}</button>
        <button type="button" className="ob-btn ob-quiet" disabled={busy} onClick={() => perform(starred ? 'unstar' : 'star', ids)}>
          <Icon name="star"/>{t(starred ? '取消星标' : '星标')}</button>
        <button type="button" className="ob-btn ob-quiet" aria-expanded={menu === 'tags'} onClick={() => toggleMenu('tags')}>{t('标签')}</button>
        <button type="button" className="ob-btn ob-quiet om-danger" disabled={busy} onClick={() => remove(ids,outside+collapsed)}>
          <Icon name="trash"/>{t('移到回收站')} · {ids.length}</button>
      </>)}
      <Tool icon="close" label={t('取消选中')} disabled={busy} onClick={clear}/>
    </div>
    {!!(outside || collapsed) && <div className="ob-flex ob-meta om-scope" role="status">
      {!!outside && <span>{t('筛选范围外仍选中')} {outside} {t('条资料')}</span>}
      {!!collapsed && <span>{t('尚未展开')} {collapsed} {t('条资料')}</span>}
      {!!outside && !!matching.size && <button type="button" className="ob-btn ob-quiet" disabled={busy} onClick={narrow}>{t('仅保留匹配项')} {matching.size}</button>}
    </div>}
    {stale && <div className="ob-meta">{t('部分引用版本已变化，请重新选择后再带入对话。')}</div>}
    {active.length > 100 && <div className="ob-meta">{t('一次请选择 1 至 100 个引用')}</div>}
    {menu === 'tags' && !trash && !readOnly && <form className="ob-flex om-tagging" onKeyDown={preventIme} onSubmit={e => { e.preventDefault(); applyTags('tag') }}>
      <input className="ob-field ob-grow" autoFocus required aria-label={t('标签')} placeholder={t('用逗号分隔多个标签')}
        value={tagText} onChange={e => setTagText(e.target.value)}/>
      <button className="ob-btn" disabled={busy || !tags.length}>{t('添加标签')}</button>
      <button className="ob-btn ob-quiet" type="button" disabled={busy || !tags.length} onClick={() => applyTags('untag')}>{t('移除标签')}</button>
    </form>}
  </section>
}

function Picture({ r, t, project, small }) {
  const [remote, setRemote] = React.useState('')
  if (React.isValidElement(r.illustration)) return r.illustration
  if (!r.image) return null
  if (imageRef(r.image)) return <Attachment image={r.image} t={t} project={project.id}
    className={small ? 'om-thumb' : 'om-photo'} alt={labelOf(r,t)}/>
  if (isInline(r.image) || remote === r.image) return <img className={small ? 'om-thumb' : 'om-photo'} src={r.image}
    referrerPolicy="no-referrer" loading="lazy" draggable={false} alt={labelOf(r,t)} onError={() => setRemote('failed')}/>
  if (!recordLink(r.image)) return null
  const label = t(remote === 'failed' ? '图片加载失败，重试' : '显示图片')
  return <Tool icon="image" label={label} onClick={() => setRemote(r.image)} className="om-show-image">{label}</Tool>
}

function Thumbnail({ r, t, project }) {
  const type = materialType(r)
  return <div className="om-kind" data-picture={!!(r.image || r.illustration)}>
    {r.image || r.illustration ? <Picture r={r} t={t} project={project} small/> : <Icon name={icons[type]} size={20}/>}
    <span>{t(materialNames[type])}</span>
  </div>
}

function Tags({ tags }) {
  return tags?.map(tag => <span key={tag} className="ob-badge">{tag}</span>)
}

// Generated text is separate from the editable and quotable source fields.
function Explanation({ item, t, compact }) {
  if (!hasExplanation(item)) return null
  const stale = item.explanationStale && <span className="om-stale">{t('待更新')}</span>
  if (compact) return <div className="om-excerpt">
    <strong>{t('资料说明')}</strong> {stale} {item.explanation}
  </div>
  return <section className="om-explanation" aria-label={t('资料说明')}>
    <div className="ob-flex"><strong>{t('资料说明')}</strong><span className="ob-meta">{t('Agent 整理')}</span>{stale}</div>
    <div className="om-copy">{item.explanation}</div>
  </section>
}

function MaterialRow({ r, state }) {
  const { t, project, readOnly, open, place, trash, view, selected, ids, busy, quick, perform, remove, pick, hits } = state
  const { edit } = quick
  const table = view === 'table', title = labelOf(r,t), picked = selected.has(r.id), writable = !readOnly && !trash
  const editing = edit?.id === r.id && writable
  const start = key => state.begin(r,key)
  const props = {
    'data-material-id':r.id, 'data-picked':picked || hits.includes(r.id), draggable:writable && !editing && !state.boxMode && !busy,
    onDragStart:e => {
      if (!writable || editing || state.boxMode || busy) { e.preventDefault(); return }
      e.dataTransfer.effectAllowed = 'copy'
      e.dataTransfer.setData(recordMime, JSON.stringify(picked ? ids : [r.id]))
    },
    onClick:e => { if (!e.target.closest('button, input, select, textarea, a, label, form, .om-record-tools')) pick(r,e) },
  }
  const mixed = picked && !state.whole.has(r.id)
  const mark = <input className="om-check" type="checkbox" checked={picked && !mixed} readOnly disabled={busy}
    ref={el => { if (el) el.indeterminate = mixed }} aria-checked={mixed ? 'mixed' : picked}
    title={mixed ? t('已在其他位置选中资料或片段。点击可取消这条资料的全部选择。') : undefined}
    aria-label={`${t(picked ? '取消这条资料的全部选择' : '选中')} · ${title}`}
    onClick={e => pick(r,e)}/>
  const heading = <button type="button" className="om-title" title={title} onClick={e => {
    if (e.shiftKey || e.metaKey || e.ctrlKey) pick(r,e)
    else open('detail', r)
  }}>
    {r.unread && <span className="ob-dot ob-live" role="img" aria-label={t('未读')}/>}{title}
  </button>
  const actions = <RecordActions {...{ t, title, busy }} starred={!trash && !!r.star} starLabel={t(r.star ? '取消星标' : '星标')}
    onStar={writable && (() => perform(r.star ? 'unstar' : 'star',[r.id]))} more={writable && (run => <>
      <Tool icon="edit" label={t('快速编辑')} aria-pressed={editing} disabled={busy} onClick={run(() => editing ? quick.leave() : start('title'))}>{t('快速编辑')}</Tool>
      <Tool icon="plus" label={t('加入画板')} disabled={busy} onClick={run(() => place([r.id]))}>{t('加入画板')}</Tool>
      <Tool icon="trash" label={t('删除资料')} disabled={busy} className="om-danger" onClick={run(() => remove([r.id]))}>{t('删除资料')}</Tool>
    </>)}>
    {trash && !readOnly && <Tool icon="undo" label={t('恢复资料')} disabled={busy} onClick={() => perform('restore',[r.id])}>{t('恢复资料')}</Tool>}
  </RecordActions>
  const editor = editing && <QuickEdit key={edit.key} {...{t, quick, project}} record={r}/>
  const valueButton = (key, label, value) => {
    const summary = value === '' ? '—' : String(value).slice(0,240)
    return writable ? <button type="button" className="om-value" title={`${t('快速编辑')} · ${label}`}
      onClick={() => start(key)}>{summary}</button> : <span>{summary}</span>
  }
  if (table) return <tr {...props}>
    <td>{mark}</td><td>{editing && edit.key === 'title' ? editor : heading}<Explanation t={t} item={r} compact/></td>
    <td>{t(materialNames[materialType(r)])}</td>
    {state.columns.map(([key,label]) => <td key={key}>{editing && edit.key === key ? editor : valueButton(key, label, format(fieldValue(r,key),t))}</td>)}
    <td>{actions}</td>
  </tr>
  return <article {...props} className="om-item">
    {mark}<Thumbnail r={r} t={t} project={project}/>
    <div className="om-content">
      {heading}
      <div className="ob-meta">{[r.channel === '我的笔记' ? t('我的笔记') : r.channel, r.author, materialDay(r)].filter(Boolean).join(' · ')}</div>
      <Explanation t={t} item={r} compact/>
      {r.text && <div className="ob-snippet" onDoubleClick={() => writable && start('text')}>{r.text.slice(0,300)}</div>}
      {trash && <div className="ob-meta">{t('删除于')} {stamp(r.deletedAt)}</div>}
      {!!r.tags?.length && <div className="om-tags"><Tags tags={r.tags}/></div>}
      {!!project.fields?.length && <div className="om-values">{project.fields.map(f =>
        <span key={f.id}>{f.name} {valueButton('values.'+f.id, f.name, format(r.values?.[f.id],t))}</span>)}</div>}
      {editing && <div className="om-inline">
        <Choices aria-label={t('编辑字段')} value={edit.key} onChange={e => start(e.target.value)}
          options={[['title',t('标题')], ['text',t('正文')], ...state.columns]}/>
        {editor}
      </div>}
    </div>{actions}
  </article>
}

export function useMarquee(t, choose, { available, busy, mayStart } = {}) {
  const drag = React.useRef(null)
  const [armed, setArmed] = React.useState(false)
  const [box, setBox] = React.useState(null)
  const boxMode = armed && available
  const hintId = React.useId()
  const label = t(boxMode ? '退出框选' : '框选')
  const help = t('单击选一条，拖动选多条。Shift 增选，Esc 退出。')
  const reset = e => {
    const start = drag.current
    if (!start || e && start.id !== e.pointerId) return
    drag.current = null
    if (!e && start.root.hasPointerCapture(start.id)) start.root.releasePointerCapture(start.id)
    setBox(null)
  }
  const exit = () => { reset(); setArmed(false) }
  React.useEffect(() => { if (!available) exit() }, [available])
  const scope = {
    onKeyDown(e) {
      if ((!boxMode && !drag.current) || e.key !== 'Escape' || composing(e) || e.defaultPrevented) return
      e.stopPropagation(); e.preventDefault(); exit()
    },
    onBlur(e) { if (boxMode && !e.currentTarget.contains(e.relatedTarget)) exit() },
  }
  const button = available && <Tool icon="marquee" label={label} title={help} className="om-box" aria-pressed={boxMode}
    aria-describedby={boxMode ? hintId : undefined} disabled={busy && !boxMode} onClick={e => {
      if (boxMode) return exit()
      if (mayStart && !mayStart()) return
      e.currentTarget.focus({ preventScroll:true })
      setArmed(true)
    }}><span>{label}</span></Tool>
  const hint = boxMode && <div id={hintId} className="om-box-hint" role="status">{help}</div>
  const hitTest = (e, start) => {
    if (Math.abs(e.clientX - start.x) + Math.abs(e.clientY - start.y) < 4) return null
    const area = { left:Math.min(start.x,e.clientX), top:Math.min(start.y,e.clientY), right:Math.max(start.x,e.clientX), bottom:Math.max(start.y,e.clientY) }
    return { area, hits:boxHits(start.root.querySelectorAll('[data-material-id]'), area) }
  }
  const events = {
    onPointerDown(e) {
      if (busy || !available || drag.current || e.button !== 0 || !e.isPrimary) return
      const row = e.target.closest('[data-material-id]')
      if (!boxMode && (e.pointerType === 'touch' || row)) return
      if (e.target.closest('input, form, textarea, select, button, a, label, thead, [contenteditable=true], .om-record-tools, .ow-inspector')) return
      const el = e.currentTarget
      const rect = el.getBoundingClientRect(), scale = rect.width / el.offsetWidth || 1
      if (e.clientX >= rect.left + el.clientWidth*scale || e.clientY >= rect.top + el.clientHeight*scale) return
      drag.current = { root:el, row:row?.dataset.materialId, id:e.pointerId, x:e.clientX, y:e.clientY, append:e.shiftKey || e.ctrlKey || e.metaKey }
      el.setPointerCapture(e.pointerId)
      e.preventDefault()
    },
    onPointerMove(e) {
      const start = drag.current
      if (!start || start.id !== e.pointerId) return
      const result = hitTest(e, start)
      if (!result) { setBox(null); return }
      const { area, hits } = result
      const root = e.currentTarget, rect = root.getBoundingClientRect()
      const scale = rect.width / root.offsetWidth || 1
      const style = { left:(area.left - rect.left)/scale + root.scrollLeft, top:(area.top - rect.top)/scale + root.scrollTop,
        width:(area.right - area.left)/scale, height:(area.bottom - area.top)/scale }
      setBox({ hits, style })
    },
    onPointerUp(e) {
      const start = drag.current
      if (!start || start.id !== e.pointerId) return
      const hits = hitTest(e, start)?.hits ?? (boxMode && start.row ? [start.row] : [])
      reset(e)
      setArmed(false)
      if (hits.length && !busy) choose(hits, start.append)
    },
    onLostPointerCapture:reset,
    onPointerCancel:reset,
  }
  return { box, events, scope, boxMode, button, hint, exit }
}

export function Materials(props) {
  const { t, project, readOnly, act, selectMany, toggle, open, bring, place, setView:remember } = props
  const initial = props.view?.library ?? {}
  const [view, setView] = React.useState(initial.view ?? 'list')
  const [trash, setTrash] = React.useState(initial.trash ?? false)
  const [trashIds, setTrashIds] = React.useState([])
  const [list, setList] = React.useState(() => materialList(trash,initial))
  const [otherList, setOtherList] = React.useState(() => materialList(!trash,initial.otherList))
  const { filter, sort, limit } = list
  const [panel, setPanel] = React.useState('')
  React.useEffect(() => {
    remember?.(old => ({ ...old, library:{ view, trash, ...list, otherList } }))
  }, [remember, view, trash, list, otherList])
  const quick = useQuickEdit(t,act,project)
  const [feedback, setFeedback] = React.useState('')
  const anchor = React.useRef(null)
  const fields = project.fields ?? []
  const fieldEditor = useFieldEditor(t,act,fields)
  const source = trash ? project.trash ?? [] : project.records
  const records = React.useMemo(() => new Map(source.map(r => [r.id,r])), [source])
  const matches = React.useMemo(() => filterMaterials(source,filter,sort), [source,filter,sort])
  const shown = matches.slice(0,limit)
  const selection = materialSelection(project,records,selections(props),matches,limit,trash ? trashIds : null)
  const { active, ids, selected, whole, matching } = selection
  const { busy:saving, run, problem, setProblem } = useSave(act)
  const busy = saving || quick.busy || fieldEditor.busy
  const outside = quick.edit && !shown.some(r => r.id === quick.edit.id)
  const perform = (operation, ids, extra, done, form) => run({action:'materials.batch', operation, ids, ...extra}, () => {
    if (operation === 'restore') {
      const restored = new Set(ids)
      setTrashIds(prev => prev.filter(id => !restored.has(id)))
    }
    const text = { restore:'已恢复', read:'已标为已读', unread:'已标为未读',
      star:'已加星标', unstar:'已取消星标', tag:'已添加标签', untag:'已移除标签' }
    setFeedback(text[operation] ? `${t(text[operation])} · ${ids.length}` : '')
    done?.()
  },form)
  const remove = (ids, hidden) => quick.remove(ids, (confirmed, done, form) => perform('delete',confirmed,{},done,form), hidden)
  const resetGesture = () => { anchor.current = null; exit() }
  const update = (key, value) => {
    resetGesture()
    setList({ filter:key ? { ...filter, [key]:value } : {}, sort, limit:40 })
  }
  const setSort = sort => {
    resetGesture()
    setList({ ...list, sort })
  }
  const choose = (items, append) => {
    if (!trash) selectMany(chooseMaterials(project, active, items, append), false)
    else setTrashIds(prev => [...new Set([...(append ? prev : []), ...items.map(r => r.id)])])
  }
  const pick = (r,e) => {
    if (busy) return
    if (e.shiftKey && anchor.current) choose(materialRange(matches,anchor.current,r.id), true)
    else {
      anchor.current = r.id
      if (trash) setTrashIds(prev => prev.includes(r.id) ? prev.filter(id => id !== r.id) : [...prev, r.id])
      else if (selected.has(r.id)) selectMany(active.filter(ref => ref.recordId !== r.id),false)
      else toggle(materialRef(project,r),e)
    }
  }
  const { box, events, boxMode, scope, button, hint, exit } = useMarquee(t, (hits, append) => {
    choose(hits.map(id => records.get(id)).filter(Boolean), append)
    anchor.current = hits.at(-1)
  }, { available:!!matches.length, busy })
  const clear = () => { anchor.current = null; choose([],false) }
  const narrow = () => {
    resetGesture()
    if (trash) setTrashIds([...matching])
    else selectMany(active.filter(ref => matching.has(ref.recordId)),false)
  }
  const showTrash = () => fieldEditor.leave(() => quick.leave(() => {
    resetGesture()
    setTrash(!trash)
    setTrashIds([])
    setPanel('')
    setProblem('')
    setFeedback('')
    setList(otherList)
    setOtherList(list)
  }))
  const showPanel = name => {
    const switchTo = () => setPanel(name === panel ? '' : name)
    if (panel === 'fields') fieldEditor.leave(switchTo)
    else if (name === 'fields') quick.leave(switchTo)
    else switchTo()
  }
  const columns = [...fields.map(f => ['values.'+f.id, f.name]), ...['channel','author','date','tags','url'].map(k => [k,t(keys[k])])]
  if (view === 'table') columns.push(['text',t('正文')])
  const sortOptions = [ ...(trash ? [['deletedAt', t('删除时间')]] : []), ['updated',t('更新时间')], ['created',t('收录时间')],
    ['date',t('发布日期')], ['title',t('标题')], ['channel',t('来源')], ['type',t('类型')], ...fields.map(f => ['values.'+f.id,f.name]) ]
  const filtered = Object.values(filter).some(Boolean)
  const extraFilters = ['channel','type','tag','from','to'].filter(name => filter[name]).length
  const begin = (record,key) => {
    if (busy) return
    if (panel === 'fields') fieldEditor.leave(() => { setPanel(''); quick.begin(record,key) })
    else quick.begin(record,key)
  }
  const state = { t, project, readOnly, open, place, trash, view, selected, whole, ids, busy, quick, perform, remove, pick, begin,
    columns, boxMode, hits:box?.hits ?? [] }
  const rows = shown.map(r => <MaterialRow key={r.id} r={r} state={state}/>)
  return <section className="om-library" aria-label={t(trash ? '回收站' : '资料库')} {...scope}>
    <div className="ob-flex om-toolbar">
      <label className="ob-search ob-flex"><Icon name="search" size={15}/>
        <input type="search" placeholder={t(trash ? '搜索回收站' : '搜索工程资料')} aria-label={t(trash ? '搜索回收站' : '搜索工程资料')}
          value={filter.query ?? ''} onChange={e => update('query',e.target.value)}/>
      </label>
      <div className="ob-segments" role="group" aria-label={t('资料视图')}>
        {Object.entries({list:'列表',table:'表格',grid:'网格'}).map(([key,label]) =>
          <Tool icon={key} label={t(label)} key={key} aria-pressed={view === key} onClick={() => setView(key)}/>) }
      </div>
      <div className="ob-flex om-sort">
        <Choices options={sortOptions} aria-label={t('排序')} value={sort.by} onChange={e => setSort({by:e.target.value,desc:sort.desc})}/>
        <Tool icon={sort.desc ? 'down' : 'up'} label={t(sort.desc ? '降序，切换为升序' : '升序，切换为降序')}
          onClick={() => setSort({ ...sort,desc:!sort.desc })}/>
      </div>
      <Tool icon={trash ? 'back' : 'trash'} label={t(trash ? '返回资料库' : '回收站')} disabled={busy} aria-pressed={trash} onClick={showTrash}>
        {t(trash ? '返回资料库' : '回收站')}{!trash && !!project.trash?.length && <span className="ob-count">{project.trash.length}</span>}
      </Tool>
    </div>
    <div className="ob-flex om-filterline">
      <strong>{t(filtered ? '匹配' : trash ? '回收站' : '全部')} <span className="ob-count">{matches.length}{filtered ? ` / ${source.length}` : ''}</span></strong>
      <Tool icon="filter" label={t('筛选')} aria-expanded={panel === 'filters'} aria-pressed={!!extraFilters || panel === 'filters'} onClick={() => showPanel('filters')}>
        {t('筛选')}{extraFilters > 0 && ` ${extraFilters}`}
      </Tool>
      <Tool label={t('未读')} aria-pressed={!!filter.unread} onClick={() => update('unread',!filter.unread)}><span className="ob-dot ob-live"/>{t('未读')}</Tool>
      <Tool icon="star" label={t('星标')} aria-pressed={!!filter.star} onClick={() => update('star',!filter.star)}>{t('星标')}</Tool>
      {filtered && !!matches.length && <Tool label={t('清除筛选')} onClick={() => update()}>{t('清除筛选')}</Tool>}
      <span className="ob-grow"/>
      {!trash && !readOnly && <Tool icon="columns" label={t('自定义字段')} aria-expanded={panel === 'fields'} onClick={() => showPanel('fields')}>{t('自定义字段')}</Tool>}
      {!!matches.length && <>
        {button}
        <Tool label={t('全选匹配')} disabled={busy || matching.size === matches.length} onClick={() => choose(matches,true)}>{t('全选匹配')} {matches.length}</Tool>
        {!readOnly && !trash && <Tool icon="check" label={`${t('全部已读')} · ${matches.length}`} disabled={busy || !matches.some(r => r.unread)}
          onClick={() => perform('read', matches.map(r => r.id))}>{t('全部已读')} {matches.length}</Tool>}
      </>}
    </div>
    {panel === 'filters' && <Filters t={t} records={source} filter={filter} set={update}/>}
    {panel === 'fields' && !readOnly && !trash && <FieldManager {...{t,fields}} editor={fieldEditor} feedback={setFeedback}/>}
    {fieldEditor.dialog}
    {ids.length > 0 && <SelectionBar key={String(trash)} {...{t, selection, trash, busy, readOnly, clear, perform, remove, place, bring, records, narrow}}/>}
    {outside && <div className="om-panel om-draft">
      <strong>{t('正在编辑筛选结果外的资料')} · {quick.edit.title}</strong>
      <QuickEdit key={`${quick.edit.id}/${quick.edit.key}`} {...{t, quick, project}} record={records.get(quick.edit.id)} outside/>
    </div>}
    {quick.dialog}
    {hint}
    <ErrorLine t={t} message={problem}/>
    {!problem && feedback && <div className="ob-flex ob-meta om-feedback" role="status">{feedback}<Tool icon="close" label={t('关闭')} onClick={() => setFeedback('')}/></div>}
    {rows.length ? <div className={`om-results om-${view}`} data-box={boxMode} {...events}>
      {view === 'table' ? <table className="om-table-grid"><thead><tr>
        <th aria-label={t('选中')}/><th>{t('标题')}</th><th>{t('类型')}</th>
        {columns.map(([key,label]) => <th key={key}>{label}</th>)}<th>{t('资料操作')}</th>
      </tr></thead><tbody>{rows}</tbody></table> : rows}
      {box && <div aria-hidden="true" className="om-marquee" style={box.style}/>}
    </div> : <div className="ob-zero"><Icon name={trash ? 'trash' : 'book'} size={24}/>
      <div><strong>{t(filtered ? '没有匹配的资料' : trash ? '回收站为空' : '还没有资料')}</strong>
        {filtered ? <button type="button" className="ob-btn om-reset" onClick={() => update()}>{t('清除筛选')}</button>
          : <p>{t(trash ? '删除的资料可在这里恢复。' : '添加文本、链接或图片，也可以导入本地文档和表格。')}</p>}
      </div>
    </div>}
    {matches.length > limit && <button className="ob-btn om-more" type="button" onClick={() => setList(old => ({...old,limit:old.limit+40}))}>
      {t('显示更多')} · {limit} / {matches.length}</button>}
  </section>
}

function TablePreview({ table, t }) {
  const [count, setCount] = React.useState(20)
  return <div className="om-sheet">
    <table><tbody>{table.slice(0,count).map((row,i) => <tr key={i}>{row.map((cell,j) =>
      <td key={j}>{cell}</td>)}</tr>)}</tbody></table>
    {count < table.length && <button type="button" className="ob-btn ob-quiet" onClick={() => setCount(count+50)}>
      {t('显示更多')} · {count} / {table.length}</button>}
  </div>
}

function ImportFile({ t, type, onLoad, source, pending, setPending, setProblem }) {
  const [error, setError] = React.useState('')
  async function choose(e) {
    const input = e.currentTarget, upload = input.files?.[0]
    input.value = ''
    if (!upload) return
    setPending(true)
    setError('')
    setProblem('')
    try { onLoad(await prepareMaterialFile(upload,type)) }
    catch (err) { setError(`${upload.name} · ${t(err.message || '文件读取失败，请重新选择。')}`) }
    finally { setPending(false) }
  }
  return <div className="om-file">
    <label className="om-file-picker"><span className="ob-btn">{t(type === 'image' ? '选择本地图片' : type === 'document' ? '选择本地文档' : '从文件读取')}</span>
      <input key={type} type="file" accept={accepts[type]} onChange={choose}/></label>
    {pending && <progress aria-label={t('读取中')}/>}
    {error && <span className="ob-meta om-error" role="alert">{error}</span>}
    {source && <span className="ob-meta om-imported" role="status">
      {t(source.bytes ? '已读取' : '当前文件')} · {source.name}
      {!!source.bytes && ` · ${Math.ceil(source.bytes/1024)} KB`}
      {!!source.rows && ` · ${source.rows} ${t('行')} × ${source.columns} ${t('列')}`}
    </span>}
    <span className="ob-meta">{accepts[type].replaceAll('image/','').replaceAll(',', ' · ')} · {t('最多 1.5 MB')}</span>
  </div>
}

export function MaterialEditor({ t, project, library, record, act, close, readOnly }) {
  const editor = React.useRef(null)
  const sourceList = React.useId()
  const names = React.useMemo(() => sourceNames(library,project), [library,project])
  const [type, setType] = React.useState(record ? materialType(record) : 'text')
  const [text, setText] = React.useState(record?.text ?? '')
  const [original] = React.useState(() => ({ table:record?.table ? tableText(record.table) : '',
    data:record?.data ? JSON.stringify(record.data,null,2) : '' }))
  const [table, setTable] = React.useState(original.table)
  const [data, setData] = React.useState(original.data)
  const [image, setImage] = React.useState(record?.image ?? '')
  const [file, setFile] = React.useState(record?.file)
  const [pending, setPending] = React.useState(false)
  const [imports, setImports] = React.useState({})
  const [prompt, setPrompt] = React.useState(null)
  const { busy, problem, setProblem, run } = useSave(act)
  const current = { text, table, data, image, document:file }
  const omitted = excludedContent(type,{file,table,data})
  const replacedFile = file !== record?.file && !(file?.blob && file.blob === record?.file?.blob)
  const fileChanged = replacedFile || isInline(image) && image !== record?.image ||
    (type !== 'table' && table !== original.table) || (type !== 'data' && data !== original.data)
  const values = project.fields ?? []
  function onLoad({value,source}) {
    const proceed = () => {
      const setter = { document:setFile, table:setTable, data:setData, image:setImage, text:setText }
      setter[type](value)
      setImports(prev => ({...prev,[type]:source}))
      const title = editor.current?.elements.namedItem('title')
      if (title && (!title.value.trim() || title.value === imports[type]?.name.slice(0,240))) title.value = source.name.slice(0,240)
    }
    if (importWouldReplace(current[type],value)) {
      const label = type === 'text' ? '正文' : materialNames[type]
      setPrompt({kind:'replace',label:`${t(label)} · ${source.name}`,message:'读取新文件将替换这里的内容。取消可保留原内容。',proceed})
    } else proceed()
  }
  function submit(e) {
    e.preventDefault()
    if (busy || pending || readOnly || prompt) return
    const form = new FormData(e.currentTarget)
    const item = { id:record?.id, type, text, tags:splitTags(form.get('tags')) }
    for (const key of ['title','url','channel','author','date']) item[key] = form.get(key).trim()
    if (image !== (record?.image ?? '')) item.image = image
    if (values.length) item.values = Object.fromEntries(values.map(f => [f.id, form.get(`values.${f.id}`) || null]))
    try {
      if (type === 'document') {
        if (!file) throw new Error('请选择支持的本地文档')
        if (replacedFile) item.file = file
      }
      if (type === 'table') item.table = parseTable(table)
      if (type === 'data' && (!record?.data || data !== original.data)) item.data = parseData(data)
      if (type === 'image' && !image) throw new Error('请填写图片链接或选择本地图片')
      checkPayload(item)
      const proceed = () => run({action:'materials.save',item}, () => close?.(), editor.current)
      if (omitted.length) setPrompt({ kind:'omit', label:omitted.map(key => t(materialNames[key])).join(' · '),
        message:'当前资料类型不会保存上面的内容。继续编辑可切回原类型。', proceed })
      else proceed()
    } catch (e) { setProblem(e.message) }
  }
  const control = (name, attrs) => <label>{t(keys[name])}
    <ValueInput fieldKey={name} t={t} initial={record?.[name]} {...attrs}/></label>
  const source = imports[type] ?? (type === 'document' && file ? {name:file.name} : null)
  const picker = <ImportFile key={type} {...{ t, type, onLoad, pending, setPending, setProblem, source }}/>
  return <><form ref={editor} className="om-form" onSubmit={submit} onKeyDown={preventIme} autoComplete="off"
    aria-busy={pending || busy} data-modified={fileChanged}>
    <fieldset className="ob-stack" disabled={readOnly || pending || busy}>
      <input type="hidden" name="fileChanged" value={String(fileChanged)}/>
      <label>{t('资料类型')}
        <Choices name="type" value={type} onChange={e => { setType(e.target.value); setProblem('') }}
          options={Object.entries(materialNames).map(([key,label]) => [key,t(label)])}/></label>
      {control('title', { autoFocus:true, placeholder:t('选填') })}
      {control('url', { required:type === 'link', placeholder:t('填写公开网址') })}
      {type === 'text' && <details><summary>{t('从文本文件导入')}</summary>{picker}</details>}
      {type === 'image' && picker}
      {type === 'document' && <>
        {picker}
        <div className="ob-meta">{t('保存文档原件。可在下方补充摘录，便于搜索与引用。')}</div>
      </>}
      {type === 'table' && <>
        <label>{t('表格内容')}<textarea className="ob-field om-code" name="table" spellCheck={false} value={table} required
          onChange={e => {
            setTable(e.target.value)
            if (imports.table) setImports(prev => ({...prev,table:undefined}))
          }} rows={6} placeholder={t('从电子表格粘贴，或用逗号分列')}/></label>
        {picker}
      </>}
      {type === 'data' && <>
        <label>{t('JSON 对象或数组')}<textarea className="ob-field om-code" name="data" value={data} required spellCheck={false}
          onChange={e => setData(e.target.value)} rows={7} placeholder={'{"price": 128, "unit": "CNY"}'}/></label>
        {picker}
      </>}
      {isInline(image) ? <div className="ob-flex">
        {imageRef(image) ? <Attachment project={project.id} t={t} image={image} className="om-thumb" alt={t('本地图片')}/>
          : <img className="om-thumb" alt={t('本地图片')} src={image}/>}
        <Tool icon="close" label={t('移除图片')} onClick={() => { setImage(''); setImports(prev => ({...prev,image:undefined})) }}>{t('移除图片')}</Tool>
      </div> : type === 'image' && <label>{t('图片链接')}<input type="url" name="image" className="ob-field" maxLength={8192}
        placeholder={t('填写公开网址')} value={image} onChange={e => setImage(e.target.value)}/></label>}
      <label>{t(type === 'text' ? '正文' : '摘要或笔记')}
        <textarea className="ob-field" name="text" maxLength={256000} rows={type === 'text' ? 6 : 3} value={text} onChange={e => setText(e.target.value)}/></label>
      <label>{t('标签')}<input className="ob-field" name="tags" defaultValue={record?.tags?.join(', ')} placeholder={t('用逗号分隔多个标签')}/></label>
      {!!values.length && <section className="om-form-values">
        <strong>{t('自定义字段')}</strong>
        <div className="om-pair">{values.map(field => <label key={field.id}>{field.name}
          <ValueInput {...{t, field}} fieldKey={`values.${field.id}`} initial={record?.values?.[field.id]}/></label>)}</div>
      </section>}
      <div className="om-pair">
        {control('channel', { list:names.length ? sourceList : undefined, placeholder:t('自动识别或手动填写') })}
        {!!names.length && <datalist id={sourceList}>{names.map(name => <option key={name} value={name}/>)}</datalist>}
        {control('author')}
      </div>
      {control('date', { placeholder:t('YYYY-MM-DD 或 ISO 时间') })}
      {type !== 'image' && !isInline(image) && <label>{t('图片链接')}<input type="url" name="image" className="ob-field" maxLength={8192}
        placeholder={t('填写公开网址')} value={image} onChange={e => setImage(e.target.value)}/></label>}
      <ErrorLine t={t} message={problem}/>
      <div className="om-save ob-flex">
        {busy && <progress aria-label={t('保存中…')}/>}
        <button type="submit" className="ob-btn ob-primary">{t(busy ? '保存中…' : record ? '保存更改' : '保存资料')}</button>
      </div>
    </fieldset>
  </form>
    {prompt && <MaterialPrompt t={t} prompt={prompt} cancel={() => setPrompt(null)} confirm={() => {
      setPrompt(null)
      prompt.proceed()
    }}/>}
  </>
}

function SourceText({ name, text, highlight, select }) {
  const Block = name === 'title' ? 'h3' : 'div'
  const start = highlight?.start, end = highlight?.end
  const marked = Number.isInteger(start) && Number.isInteger(end) && start >= 0 && start < end && end <= text.length
  const capture = e => select(materialFragment(e.currentTarget, window.getSelection()))
  return <Block className="om-copy" tabIndex={0} onPointerUp={capture} onKeyUp={capture}>
    {marked ? <>{text.slice(0,start)}<mark>{text.slice(start,end)}</mark>{text.slice(end)}</> : text}
  </Block>
}

function SourceValue({ t, item, name, type, highlight, select, value, project }) {
  if (name === 'title' || name === 'text') return <SourceText {...{name,highlight,select}} text={value}/>
  if (name === 'image') return <div className="ob-flex"><Picture r={item} t={t} project={project}/>
    {recordLink(value) && <a className="om-link" href={value} target="_blank" rel="noopener noreferrer">{t('查看图片')}<Icon name="external" size={13}/></a>}
  </div>
  if (name === 'file') {
    const label = <><Icon name="backup"/>{t('下载原件')} · {value.name}</>
    return value.blob ? <Attachment className="om-link" t={t} project={project.id} file={value}>{label}</Attachment>
      : <a className="om-link" download={value.name} href={`data:application/octet-stream;base64,${value.data}`}>{label}</a>
  }
  if (name === 'tags') return <div><Tags tags={value}/></div>
  if (name === 'table') return <TablePreview t={t} table={value}/>
  if (name === 'data') return <pre className="om-copy om-code">{JSON.stringify(value,null,2)}</pre>
  if ((name === 'url' || type === 'url') && recordLink(value)) return <a className="om-link" href={value} target="_blank" rel="noopener noreferrer">
    {value}<Icon name="external" size={13}/></a>
  return <div className="om-copy">{format(value,t)}</div>
}

function DetailFields({ t, item, project, citation, selected, toggle, bring, quick, editable, base, afterEdit }) {
  const [fragment, setFragment] = React.useState(null)
  const edit = quick.edit?.key
  const fields = Object.entries(keys).map(([k,label]) => [k,t(label)])
  fields.push(...(project.fields ?? []).map(f => ['values.'+f.id, f.name, f.type]))
  const picked = new Set(selected.map(referenceKey))
  const actions = (ref,label) => <div className="ob-flex om-actions">
    <Tool icon="check" label={`${t('选中')} · ${label}`} aria-pressed={picked.has(referenceKey(ref))} onClick={e => toggle(ref,e)}/>
    <Tool icon="chat" label={`${t('仅引用')} · ${label}`} onClick={() => bring([ref])}/>
  </div>
  return <div className="om-parts">
    {fields.map(([name,label,type]) => {
      const value = fieldValue(item,name)
      const empty = value == null || value === '' || name === 'tags' && !value.length
      const canEdit = editable && !['image','table','data','file'].includes(name)
      if (empty && !(canEdit && (edit === name || name.startsWith('values.')))) return null
      const focus = citation?.field === name
      const ref = { ...base, field:name }
      const excerpt = editable && fragment?.name === name ? { ...ref, start:fragment.start, end:fragment.end } : null
      return <section key={name} className="om-part" data-focused={focus}>
        <div className="ob-flex om-part-header">
          <span className="ob-grow ob-meta">{label}</span>
          {canEdit && <Tool icon="edit" label={`${t('快速编辑')} · ${label}`} aria-pressed={edit === name} onClick={() => quick.begin(item,name)}/>}
          {editable && !empty && actions(ref,label)}
        </div>
        {edit === name && editable ? <QuickEdit {...{t,quick,project}} record={item}
          saved={() => { setFragment(null); afterEdit() }}/>
          : <SourceValue {...{t,item,name,type,value,project}} highlight={focus ? citation : null}
            select={range => setFragment(range && { name, ...range })}/>}
        {excerpt && <div className="ob-flex om-quote">
          <span className="ob-grow">{t('选区')} · {value.slice(excerpt.start,excerpt.end).slice(0,64)}</span>
          <Tool icon="check" label={t('选中片段')} aria-pressed={picked.has(referenceKey(excerpt))} onClick={e => toggle(excerpt,e)}>{t('选中片段')}</Tool>
          <Tool icon="chat" label={t('仅引用片段')} onClick={() => bring([excerpt])}>{t('仅引用片段')}</Tool>
        </div>}
      </section>
    })}
  </div>
}

export function MaterialDetail(props) {
  const { t, project, record, act, open, close, bring, toggle, place, readOnly, citation } = props
  const selected = selections(props)
  const current = project.records.find(r => r.id === record.id) ?? project.trash?.find(r => r.id === record.id) ?? record
  const trash = current.deletedAt != null
  const history = current.history ?? []
  const [show, setShow] = React.useState(() => citation?.version != null && citation.version !== (current.version ?? 1) ? null : 'current')
  const [restore, setRestore] = React.useState(null)
  const target = materialTarget(current,citation)
  const item = show == null ? target : show === 'current' ? current : history[show]
  const historical = item !== current
  const editable = !readOnly && !historical && !trash
  const quick = useQuickEdit(t,act,project)
  const { run, problem, busy:saving } = useSave(act)
  const busy = quick.busy || saving
  const section = React.useRef(null)
  const key = historical ? `history-${history.indexOf(item)}` : current.id
  React.useEffect(() => {
    const root = section.current
    const focus = root?.querySelector('mark') ?? root?.querySelector('[data-focused=true]')
    if (focus) focus.scrollIntoView({block:'center', inline:'nearest'})
  },[key,citation])
  const single = (operation,done,form) => run({action:'materials.batch', ids:[current.id], operation}, done, form)
  const versionLabel = r => r.version || r === current ? `v${r.version ?? 1}` : t('早期版本')
  const changeLabel = (entry, index) => {
    const change = explanationChange(history[index-1],entry)
    return change && <span className="om-change">{t(change)}</span>
  }
  const ref = detailRef(project,current,citation)
  const active = selected.some(other => referenceKey(other) === referenceKey(ref))
  return <article className="om-detail ob-stack" ref={section} aria-busy={busy}>
    {quick.dialog}
    {restore && <MaterialPrompt t={t} prompt={restore} cancel={() => setRestore(null)} confirm={() => {
      setRestore(null)
      if (!readOnly && !trash && !busy) run(restore.payload, () => setShow('current'))
    }}/>}
    <div className="ob-flex">
      {item && <><strong>{versionLabel(item)} · {t(materialNames[materialType(item)])}</strong>
        <span className="ob-meta">{t(item.manual ? item.created === item.updated ? '手动录入' : '手动编辑' : 'Agent 收集')}</span>
        {changeLabel(item, historical ? history.indexOf(item) : history.length)}</>}
      <span className="ob-grow"/>
      {historical && <button className="ob-btn" type="button" onClick={() => setShow('current')}>{t('返回当前版本')}</button>}
      {editable && <>
        <Tool icon="star" className="om-star" label={t(current.star ? '取消星标' : '星标')} disabled={busy} aria-pressed={!!current.star} onClick={() => single(current.star ? 'unstar' : 'star')}/>
        <Tool icon="edit" label={t('编辑资料')} onClick={() => open('record',current)}>{t('编辑资料')}</Tool>
        <Tool icon="trash" className="om-danger" label={t('删除资料')} disabled={busy}
          onClick={() => quick.remove([current.id], (ids,done,form) => single('delete',close,form))}/>
      </>}
      {trash && !readOnly && <button className="ob-btn" type="button" disabled={busy} onClick={() => single('restore',close)}>{t('恢复资料')}</button>}
    </div>
    <ErrorLine t={t} message={problem}/>
    {item ? <>
      {historical && <div className="om-version ob-flex"><span className="ob-grow">{t('历史版本')} · {stamp(item.updated)}</span>
        {!trash && !readOnly && <button className="ob-btn" type="button" disabled={busy} onClick={() => setRestore({
          kind:'revert', label:`${labelOf(item,t)} · ${versionLabel(item)} · ${stamp(item.updated)}`,
          message:'这份内容将成为最新版本。当前内容会保留在版本历史中。',
          payload:{ action:'materials.revert', id:current.id, version:item.version, historyIndex:history.indexOf(item), revision:project.revision },
        })}>{t('恢复为新版本')}</button>}
      </div>}
      <Explanation {...{ item, t }}/>
      {editable && <div className="ob-meta">{t('勾选多个字段，或选取一段文字单独引用。')}</div>}
      <DetailFields key={key} {...{ t, item, project, selected, toggle, bring, quick, editable }} base={ref}
        afterEdit={() => setShow('current')} citation={item === target ? citation : null}/>
      <div className="ob-meta">{t('收录于')} {stamp(current.created)} · {t('更新于')} {stamp(item.updated)}</div>
    </> : <div className="ob-meta" role="status">{t('引用的版本已不在历史中。')}</div>}
    {!!history.length && <section className="om-history">
      <strong>{t('版本历史')} · {history.length}</strong>
      {history.map((entry,index) => <button key={index} type="button" className="ob-btn ob-quiet" aria-pressed={item === entry}
        onClick={() => quick.leave(() => { setShow(index); section.current?.scrollIntoView({block:'start'}) })}>
        <span>{versionLabel(entry)}</span><span className="ob-grow">{labelOf(entry,t)}{changeLabel(entry,index)}</span>
        <span className="ob-meta">{stamp(entry.updated)}</span>
      </button>).reverse()}
    </section>}
    {editable && <div className="ob-flex om-detail-actions">
      <Tool icon="check" label={t('选中整条')} aria-pressed={active} onClick={e => toggle(ref,e)}>{t('选中整条')}</Tool>
      <Tool icon="plus" label={t('加入画板')} onClick={() => place([current.id])}>{t('加入画板')}</Tool>
      <button className="ob-btn" type="button" onClick={() => bring([ref])}>{t('引用整条')}</button>
      {!!selected.length && <button className="ob-btn ob-primary" type="button" onClick={() => bring(selected)}>
        <Icon name="chat" size={14}/>{t('带入对话')} · {selected.length}</button>}
    </div>}
  </article>
}
