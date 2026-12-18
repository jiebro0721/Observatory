import { Icon } from './icons.jsx'
import { noteBlocks, noteInline } from './note-markdown.js'

function Image({ item, t, reading }) {
  const [state, setState] = React.useState('closed')
  const label = item.text || t('图片')
  if (reading && state !== 'open') return <span className="ob-meta" title={item.href}>
    <Icon name="image" size={14}/> {label} · {item.host}</span>
  if (state !== 'open') return <button type="button" className="ob-btn on-image-link" onClick={() => setState('open')}
    title={item.href}><Icon name="image" size={14}/><span>{t(state === 'failed' ? '图片加载失败，重试' : '显示图片')} · {label} · {item.host}</span></button>
  return <span className="on-image">
    <a {...!reading && { href:item.href, target:'_blank', rel:'noopener noreferrer', title:t('打开大图') }}>
      <img alt={label} src={item.href} referrerPolicy="no-referrer" onError={() => setState('failed')}/>
    </a>
    {!reading && <button type="button" className="ob-btn" aria-label={t('收起图片')} title={t('收起图片')} onClick={() => setState('closed')}><Icon name="close" size={14}/></button>}
  </span>
}

function inline(items, t, reading) {
  return items.map((item, i) => {
    if (typeof item === 'string') return item
    if (item.type === 'code') return <code key={i}>{item.text}</code>
    if (reading && item.type === 'link') return <span key={i} title={item.href}>{item.text || item.host}</span>
    if (item.type === 'link') return <a key={i} href={item.href} target="_blank" rel="noopener noreferrer" title={item.href}>{item.text || item.host}</a>
    if (item.type === 'image') return <Image key={`${i}-${item.href}`} item={item} t={t} reading={reading}/>
    const Tag = item.type === 'strong' ? 'strong' : 'mark'
    return <Tag key={i}>{inline(item.children, t, reading)}</Tag>
  })
}

export function NotePreview({ text, t, toggle, reading }) {
  const blocks = React.useMemo(() => noteBlocks(text), [text])
  const render = value => inline(noteInline(value), t, reading)
  return <div className="on-prose">{blocks.map((block, index) => {
    if (block.type === 'code') return <pre key={index}><code>{block.text}</code></pre>
    if (block.type === 'table') return <div key={index} className="on-table" tabIndex={0} role="region" aria-label={t('表格')}>
      <table><thead><tr>{block.head.map((cell, i) => <th key={i} scope="col">{render(cell)}</th>)}</tr></thead>
        <tbody>{block.body.map((row, j) => <tr key={j}>{row.map((cell, i) => <td key={i}>{render(cell)}</td>)}</tr>)}</tbody>
      </table>
    </div>
    if (block.items) {
      const List = block.type === 'ol' ? 'ol' : 'ul'
      return <List key={index}>{block.items.map(item => <li key={item.line} value={item.number}
        className={item.checked == null ? undefined : 'on-task'} data-done={item.checked || undefined}>
        {item.checked != null && (reading ? <span className="on-task-mark">{item.checked ? '✓' : '•'}</span>
          : <input type="checkbox" disabled={!toggle} checked={item.checked}
            aria-label={`${t('待办')} · ${item.text || item.line + 1}`} onChange={() => toggle(item.line)}/>)}
        {render(item.text)}
      </li>)}</List>
    }
    const Tag = block.type === 'heading' ? `h${block.level}` : block.type === 'quote' ? 'blockquote' : 'p'
    return <Tag key={index}>{render(block.text)}</Tag>
  })}</div>
}
