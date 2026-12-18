import { Icon } from './icons.jsx'
import { keys, materialTarget } from './material-model.js'
import { libraryRef, nodeKey } from './note-state.js'

const recordName = (record, t) => record.title || record.text?.slice(0, 80) || record.url || t('未命名资料')
const nodeName = (node, t) => [node.widget.title || t('路径图'), node.label || `${t('节点')} ${node.index + 1}`]
  .filter(Boolean).join(' · ')

export function ReferencePicker({ targets, selected, add, t, busy }) {
  const { records, nodes } = targets
  return <div className="on-options" role="group" aria-label={t('资料与节点')}>
    {!!selected.length && <button type="button" className="ob-btn" disabled={busy} onClick={() => add(selected)}>
      <Icon name="plus" size={14}/>{t('引用选中项')} ({selected.length})
    </button>}
    <select className="ob-field" value="" aria-label={t('引用资料')} disabled={!records.size || busy}
      onChange={e => add([libraryRef(records.get(e.target.value))])}>
      <option value="" disabled>{t(records.size ? '引用资料' : '暂无资料')}</option>
      {Array.from(records.values(), record => <option value={record.id} key={record.id}>{recordName(record, t)}</option>)}
    </select>
    <select className="ob-field" value="" aria-label={t('连接路径节点')} disabled={!nodes.size || busy}
      onChange={e => add([nodes.get(e.target.value).ref])}>
      <option value="" disabled>{t(nodes.size ? '连接路径节点' : '暂无路径节点')}</option>
      {Array.from(nodes, ([key, node]) => <option value={key} key={key}>{nodeName(node, t)}</option>)}
    </select>
    <span className="ob-meta">{t('也可以将资料或节点拖入便签。')}</span>
  </div>
}

function Reference({ label, icon, onClick }) {
  if (!onClick) return <span className="on-citation"><Icon name={icon} size={13}/>{label}</span>
  return <button type="button" className="ob-btn ob-quiet" title={label} onClick={onClick}>
    <Icon name={icon} size={13}/><span>{label}</span>
  </button>
}

function RecordLink({ item, targets, open, t }) {
  const current = targets.records.get(item.recordId)
  if (!current) return <span className="ob-meta">{t('资料已移除')}</span>
  const record = materialTarget(current, item)
  const field = targets.fields.find(f => `values.${f.id}` === item.field)?.name || (item.field && t(keys[item.field] || '字段'))
  const range = item.start != null && record?.[item.field]?.slice(item.start, item.end)
  const source = !item.nodeId && targets.widgets.get(item.widgetId)?.title
  const label = [source, recordName(record || current, t), field, range && `“${range.slice(0, 80)}”`,
    item.version && `v${item.version}`, !record && t('旧版本已过期')].filter(Boolean).join(' · ')
  return <Reference label={label} icon="book" onClick={open && (() => open('detail', current, item))}/>
}

export function NoteReferences({ t, references, targets, open, remove }) {
  if (!references.length) return null
  return <ul className="on-references" aria-label={t('资料与节点')}>{references.map((ref, index) => {
    const node = ref.nodeId && targets.nodes.get(nodeKey(ref))
    return <li key={JSON.stringify(ref)}>
      {ref.nodeId && (node ? <Reference label={nodeName(node, t)} icon="link" onClick={open && (() => open('jump', node.ref))}/>
        : <span className="ob-meta">{t('节点已移除')}</span>)}
      {ref.recordId && <RecordLink item={ref} {...{ targets, t, open }}/>}
      {remove && <button type="button" className="ob-btn ob-quiet on-remove" title={t('移除引用')}
        aria-label={`${t('移除引用')} ${index + 1}`} onClick={() => remove(index)}><Icon name="close" size={13}/></button>}
    </li>
  })}</ul>
}
