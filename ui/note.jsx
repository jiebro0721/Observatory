import { noteColors, noteLimit } from '../server/note.js'
import { Icon } from './icons.jsx'
import { continueList, formatNote, toggleTask } from './note-markdown.js'
import { NotePreview } from './note-preview.jsx'
import { NoteReferences, ReferencePicker } from './note-references.jsx'
import { addReferences, droppedReferences, nodeMime, noteState, noteTargets, recordMime, resolveNoteConflict } from './note-state.js'
export { default as noteCss } from './note.css'

export const noteEnglish = {
  '便签': 'Note', '写便签': 'Write a note', '编辑便签': 'Edit note', '空白便签': 'Empty note',
  '编辑': 'Edit', '预览': 'Preview', '保存便签': 'Save note', '保存中': 'Saving', '保存': 'Save', '取消': 'Cancel',
  '未保存': 'Unsaved', '放弃草稿': 'Discard draft', '保留草稿': 'Keep draft', '放弃当前草稿？': 'Discard this draft?',
  '写下想法，支持 Markdown…': 'Write a thought in Markdown…', '便签格式': 'Note formatting',
  '便签请控制在 20000 字以内': 'Keep your note within 20,000 characters.',
  '粘贴后会超过 20000 字，原文已保留。请分段粘贴或先删减内容。': 'This paste would exceed 20,000 characters. The note is unchanged. Paste a smaller selection or shorten the note first.',
  '保存失败，草稿已保留': 'Could not save. Your draft has been kept.',
  '便签在其他窗口有更新，请先核对新版。': 'This note changed in another window. Check the latest version first.',
  '最新版本': 'Latest version', '使用新版': 'Use latest', '继续编辑草稿': 'Keep editing draft',
  '两边都修改了': 'Edited in both versions', '只处理这些冲突，其他修改会保留。': 'Only the conflicting fields will change. Other edits will be kept.',
  '用新版正文替换草稿正文？': 'Replace the text of this draft with the latest text?', '确认替换': 'Replace text',
  '标题': 'Title', '加粗': 'Bold', '高亮': 'Highlight', '无序列表': 'Bulleted list', '有序列表': 'Numbered list',
  '待办': 'Task', '引用段落': 'Block quote', '代码': 'Code', '代码块': 'Code block', '链接': 'Link', '图片': 'Image',
  '表格': 'Table', '项目': 'Item', '说明': 'Description', '图片说明': 'Image description', '链接文字': 'Link text',
  '显示图片': 'Show image', '收起图片': 'Hide image', '图片加载失败，重试': 'Image unavailable. Retry', '打开大图': 'Open full image',
  '便签颜色': 'Note color', '背景不透明度': 'Background opacity', '素色': 'Neutral', '柔黄': 'Gold', '薄荷': 'Mint',
  '主题色': 'Accent', '玫瑰': 'Rose', '资料与节点': 'Records and nodes', '引用选中项': 'Reference selection',
  '引用资料': 'Reference a record', '连接路径节点': 'Link a path node', '暂无资料': 'No records', '暂无路径节点': 'No path nodes',
  '也可以将资料或节点拖入便签。': 'You can also drag records or nodes into this note.', '移除引用': 'Remove reference',
  '资料已移除': 'Record removed', '节点已移除': 'Node removed', '旧版本已过期': 'Version unavailable',
  '未命名资料': 'Untitled record', '节点': 'Node', '路径图': 'Path', '侧栏': 'Side panel', '正文': 'Text', '作者': 'Author',
  '字段': 'Field',
  '便签引用无效，请重新选择资料或节点': 'Select a record or node from this project.',
  '每张便签最多添加 256 个引用': 'Each note can hold up to 256 references.', '已添加此引用': 'Reference already added',
  '便签样式无效': 'Invalid note style', '请选择便签颜色': 'Choose a note color',
  '背景不透明度应在 0 到 100 之间': 'Background opacity must be between 0 and 100.',
}

const colors = { neutral: '素色', gold: '柔黄', mint: '薄荷', accent: '主题色', rose: '玫瑰' }
const conflictLabels = { content: '正文', color: '便签颜色', opacity: '背景不透明度', references: '资料与节点' }
const tools = [
  ['heading', '标题', 'H'], ['bold', '加粗', 'B', 'Ctrl+B'], ['mark', '高亮', '==', 'Ctrl+Shift+H'],
  ['bullet', '无序列表', 'list'], ['ordered', '有序列表', '1.'], ['task', '待办', 'check'], ['quote', '引用段落', '❞'],
  ['code', '代码', '<>'], ['fence', '代码块', '```'], ['link', '链接', 'link', 'Ctrl+K'], ['image', '图片', 'image'], ['table', '表格', 'table'],
]

function FormatBar({ t, format, busy }) {
  return <div className="on-tools" role="group" aria-label={t('便签格式')}>
    {tools.map(([id, name, glyph, shortcut]) => <button key={id} className="ob-btn ob-quiet" type="button" disabled={busy}
      aria-label={t(name)} title={[t(name), shortcut].filter(Boolean).join(' · ')} onMouseDown={e => e.preventDefault()} onClick={() => format(id)}>
      {glyph.length > 3 ? <Icon name={glyph} size={15}/> : glyph}
    </button>)}
  </div>
}

function NoteStyle({ t, style, update, busy }) {
  return <div className="on-options" role="group" aria-label={t('便签颜色')}>
    <div className="on-swatches">{noteColors.map(color => <button type="button" key={color} className="on-swatch" data-color={color}
      title={t(colors[color])} aria-label={t(colors[color])} aria-pressed={style.color === color} disabled={busy} onClick={() => update({ color })}>
      {style.color === color && <Icon name="check" size={14}/>}
    </button>)}</div>
    <label className="ob-meta">{t('背景不透明度')}
      <input type="range" min="0" max="100" value={style.opacity} disabled={busy} onChange={e => update({ opacity: +e.target.value })}/>
      <span>{style.opacity}%</span>
    </label>
  </div>
}

export function StickyNote({ t, widget, project, readOnly, drafts = {}, setDraftFor, onChange, open, selected = [], side }) {
  const allowed = !readOnly && !widget.locked && !project.archived
  const savedDraft = allowed ? drafts[widget.id] : undefined
  const state = noteState(widget, savedDraft, project.revision)
  const { content, style, draft, dirty, conflict, conflicts } = state
  const { value, noteStyle } = draft
  const [preview, setPreview] = React.useState(false)
  const [panel, setPanel] = React.useState('')
  const [message, setMessage] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [discard, setDiscard] = React.useState(false)
  const [confirmLatest, setConfirmLatest] = React.useState(null)
  const [hover, setHover] = React.useState(false)
  const pending = React.useRef(false), editor = React.useRef(null), selection = React.useRef(null)
  const active = React.useRef(savedDraft), composing = React.useRef(false)
  React.useLayoutEffect(() => {
    active.current = savedDraft
    return () => { active.current = null }
  }, [savedDraft])
  const editing = !!savedDraft, writing = editing && !preview
  const wantsTargets = !!(panel === 'refs' || noteStyle.references.length || (conflict && style.references.length))
  const targets = React.useMemo(() => wantsTargets ? noteTargets(project) : null,
    [wantsTargets, project.id, project.layout, project.records, project.fields])
  const setDraft = next => setDraftFor(widget.id, next)
  const update = patch => { setMessage(''); setDiscard(false); setConfirmLatest(null); setDraft({ ...draft, ...patch }) }
  const updateStyle = patch => update({ noteStyle: { ...noteStyle, ...patch } })
  const clear = () => { setDraft(null); setMessage(''); setPanel(''); setPreview(false); setDiscard(false); setConfirmLatest(null) }
  const edit = () => {
    if (!allowed || busy) return
    setPreview(false)
    if (!editing) update({})
    selection.current = { start: value.length, end: value.length }
  }
  const switchPreview = () => {
    if (!preview && editor.current) {
      selection.current = { start: editor.current.selectionStart, end: editor.current.selectionEnd }
    }
    setPreview(!preview)
  }

  React.useLayoutEffect(() => {
    if (!writing) composing.current = false
    if (!writing || !selection.current || !editor.current) return
    const { start, end } = selection.current
    editor.current.focus({ preventScroll: true })
    editor.current.setSelectionRange(start, end)
    selection.current = null
  }, [writing, value])

  async function save() {
    if (!allowed || !dirty || conflict || pending.current || composing.current) return
    pending.current = true
    setBusy(true)
    try {
      const result = await onChange({ content: value, noteStyle })
      if (active.current !== savedDraft) return
      if (result === false) setMessage('保存失败，草稿已保留')
      else clear()
    } catch { if (active.current === savedDraft) setMessage('保存失败，草稿已保留') }
    finally { pending.current = false; setBusy(false) }
  }

  function replace(next) {
    if (!next || !allowed || pending.current || composing.current) return
    if (next.value.length > noteLimit) { setMessage('便签请控制在 20000 字以内'); return }
    selection.current = next
    update({ value: next.value })
  }
  function format(action) {
    const area = editor.current
    if (writing && area && !composing.current) replace(formatNote(area.value, area.selectionStart, area.selectionEnd, action, t))
  }
  function paste(e) {
    // Native textarea pasting preserves undo and the selection, but maxLength
    // otherwise silently accepts just the first part of a long clipboard.
    const area = e.currentTarget
    const room = noteLimit - area.value.length + area.selectionEnd - area.selectionStart
    const text = e.clipboardData.getData('text/plain')
    if (text.length > room && text.replace(/\r\n/g, '\n').length > room) {
      e.preventDefault()
      setMessage('粘贴后会超过 20000 字，原文已保留。请分段粘贴或先删减内容。')
    }
  }
  function keydown(e) {
    if (composing.current || e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229 || e.keyCode === 229 || busy) return
    const area = e.currentTarget
    if (e.ctrlKey || e.metaKey) {
      const key = e.key.toLowerCase()
      const action = e.shiftKey ? (key === 'h' && 'mark') : ({ b: 'bold', k: 'link' })[key]
      if (action || key === 'enter' || key === 's') {
        e.preventDefault()
        if (action) format(action)
        else void save()
      }
    } else if (e.key === 'Enter' && !e.shiftKey && !e.altKey && area.selectionStart === area.selectionEnd) {
      const next = continueList(area.value, area.selectionStart)
      if (next) { e.preventDefault(); replace(next) }
    }
  }

  function add(items) {
    if (!allowed || busy) return
    try {
      const references = addReferences(noteStyle.references, items, targets || noteTargets(project))
      if (references.length === noteStyle.references.length) { setMessage('已添加此引用'); return }
      if (!editing) setPreview(true)
      setPanel('')
      updateStyle({ references })
    } catch (e) { setMessage(e.message) }
  }
  function handleDrop(event) {
    if (![nodeMime, recordMime].some(type => event.dataTransfer.types.includes(type))) return
    event.preventDefault()
    event.stopPropagation()
    if (!allowed || busy) { event.dataTransfer.dropEffect = 'none'; return }
    if (event.type === 'dragover') { event.dataTransfer.dropEffect = 'copy'; setHover(true); return }
    setHover(false)
    add(droppedReferences(event.dataTransfer))
  }
  const toggle = line => {
    if (!editing) setPreview(true)
    update({ value: toggleTask(value, line) })
  }
  const remove = index => updateStyle({ references: noteStyle.references.filter((_, i) => i !== index) })
  const editLabel = t(content ? '编辑便签' : '写便签')
  const options = (id, label, icon) => <button className="ob-btn ob-quiet" type="button" aria-label={t(label)} title={t(label)}
    aria-expanded={panel === id} disabled={busy} onClick={() => setPanel(panel === id ? '' : id)}>
    {icon ? <Icon name={icon} size={15}/> : <span className="on-dot"/>}
  </button>

  return <div className="on-note" data-color={noteStyle.color} data-drop={hover || undefined} style={{ '--on-opacity': `${noteStyle.opacity}%` }}
    onDragOver={handleDrop} onDrop={handleDrop} onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget)) setHover(false) }}>
    {allowed && !editing && <button type="button" className="ob-btn ob-quiet on-edit" aria-label={editLabel} title={editLabel} onClick={edit}>
      <Icon name="edit" size={14}/>{!content && editLabel}
    </button>}
    {editing && <div className="on-controls">
      <button className="ob-btn ob-quiet" type="button" disabled={busy} onClick={switchPreview}>
        <Icon name={preview ? 'edit' : 'eye'} size={14}/>{t(preview ? '编辑' : '预览')}
      </button>
      {options('style', '便签颜色')}{options('refs', '资料与节点', 'link')}
      <span className="ob-grow"/>
      <button type="button" className="ob-btn ob-quiet" disabled={busy} onClick={() => { setConfirmLatest(null); dirty ? setDiscard(true) : clear() }}>{t('取消')}</button>
      <button type="button" className="ob-btn ob-primary" aria-label={t('保存便签')} title={`${t('保存便签')} · Ctrl+Enter`}
        disabled={!dirty || conflict || busy} onClick={save}>{t(busy ? '保存中' : '保存')}</button>
    </div>}
    {discard && editing && <div className="on-feedback" role="alert">{t('放弃当前草稿？')}
      <button className="ob-btn" type="button" disabled={busy} onClick={() => setDiscard(false)}>{t('保留草稿')}</button>
      <button className="ob-btn" type="button" disabled={busy} onClick={clear}>{t('放弃草稿')}</button>
    </div>}
    {message && <div className="on-feedback" role="status">{t(message)}</div>}
    {conflict && <div className="on-feedback" role="alert">{t('便签在其他窗口有更新，请先核对新版。')}
      <div>{t('两边都修改了')} · {conflicts.map(key => t(conflictLabels[key])).join(' / ')}　{t('只处理这些冲突，其他修改会保留。')}</div>
      <details open><summary>{t('最新版本')} · {t(colors[style.color])} · {style.opacity}%</summary>
        <pre>{content || t('空白便签')}</pre>
        <NoteReferences {...{ t, targets, open, side }} references={style.references}/>
      </details>
      {conflicts.includes('content') && confirmLatest?.draft === savedDraft && confirmLatest?.revision === project.revision ? <div className="on-choice">
        <span>{t('用新版正文替换草稿正文？')}</span>
        <button className="ob-btn" type="button" disabled={busy} onClick={() => update(resolveNoteConflict(state, true))}>{t('确认替换')}</button>
        <button className="ob-btn" type="button" disabled={busy} onClick={() => setConfirmLatest(null)}>{t('保留草稿')}</button>
      </div> : <div className="on-choice">
        <button className="ob-btn" type="button" disabled={busy} onClick={() => {
          if (conflicts.includes('content')) { setDiscard(false); setConfirmLatest({ draft: savedDraft, revision: project.revision }) }
          else update(resolveNoteConflict(state, true))
        }}>{t('使用新版')}</button>
        <button className="ob-btn" type="button" disabled={busy} onClick={() => update(resolveNoteConflict(state, false))}>{t('继续编辑草稿')}</button>
      </div>}
    </div>}
    {editing && panel === 'style' && <NoteStyle {...{ t, busy }} style={noteStyle} update={updateStyle}/>}
    {editing && panel === 'refs' && <ReferencePicker {...{ t, busy, targets, add, side }} selected={Array.isArray(selected) ? selected : []}/>}
    {writing && <FormatBar {...{ t, busy, format }}/>}
    {editing && <textarea className="ob-field on-editor" hidden={!writing} aria-label={t('便签')} ref={editor} disabled={busy}
      value={value} rows={5} maxLength={noteLimit} placeholder={t('写下想法，支持 Markdown…')}
      onCompositionStart={() => { composing.current = true }} onCompositionEnd={() => { composing.current = false }}
      onBlur={() => { composing.current = false }} onPaste={paste}
      onKeyDown={keydown} onChange={e => e.target.value.length > noteLimit ? setMessage('便签请控制在 20000 字以内') : update({ value: e.target.value })}/>}
    {!writing && <div className="on-view" onDoubleClick={e => {
      if (!e.target.closest('input,button,a')) edit()
    }}>
      {value.trim() ? <NotePreview text={value} t={t} toggle={allowed && !busy ? toggle : null}/> :
        (!allowed || editing) && !noteStyle.references.length && <span className="ob-meta">{t('空白便签')}</span>}
    </div>}
    <NoteReferences {...{ t, targets, open, side }} references={noteStyle.references} remove={editing && !busy ? remove : null}/>
    {editing && <div className="on-status ob-meta">{dirty && <span>{t('未保存')}</span>}{value.length} / {noteLimit}</div>}
  </div>
}
