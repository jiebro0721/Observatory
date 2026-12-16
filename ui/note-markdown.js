// This small Markdown subset produces data for React, never HTML. Unrecognised
// syntax remains editable, including old notes containing literal markup.
export function noteUrl(value) {
  if (!/^https?:\/\/[^/]/i.test(value) || /[\s\u0000-\u001f\u007f<>\\]/.test(value)) return null
  try {
    const url = new URL(value)
    if (!url.username && !url.password) return url
  } catch { /* Keep malformed destinations as plain text. */ }
  return null
}

export function noteInline(text, depth = 0) {
  if (depth >= 4) return [text]
  const pattern = /\\([\\`*=!\[\]|])|`([^`\n]+)`|(!?)\[([^\[\]\n]*)\]\(((?:[^()\s]|\([^()\s]*\))+)\)|(\*\*|==)(.+?)\6/g
  const parts = []
  let offset = 0
  for (const match of text.matchAll(pattern)) {
    const [raw, escaped, code, image, label, href, marker, body] = match
    if (offset < match.index) parts.push(text.slice(offset, match.index))
    offset = match.index + raw.length
    if (escaped) parts.push(escaped)
    else if (code) parts.push({ type: 'code', text: code })
    else if (marker) parts.push({ type: marker === '**' ? 'strong' : 'mark', children: noteInline(body, depth + 1) })
    else {
      const url = noteUrl(href)
      parts.push(url ? { type: image ? 'image' : 'link', text: label, href: url.href, host: url.host } : raw)
    }
  }
  if (offset < text.length) parts.push(text.slice(offset))
  return parts
}

function listItem(line) {
  const [, indent, bullet, task, tick, text] = /^([ \t]*)(?:(\d{1,9}[.)]|[-+*])[ \t]+)?(\[([ xX])\](?:[ \t]+|$))?(.*)$/s.exec(line)
  if (!bullet && !task) return null
  return { indent, bullet, text, number: bullet?.length > 1 ? parseInt(bullet, 10) : undefined,
    checked: task ? tick !== ' ' : undefined }
}

// Only replace the tick. CRLF endings, whitespace and surrounding markup are
// part of the source, even when they aren't visible in the preview.
export function toggleTask(source, line) {
  const rows = source.split(/(\r\n?|\n)/)
  const row = rows[line * 2]
  const item = row && listItem(row)
  if (item?.checked == null) return source
  rows[line * 2] = row.replace(/\[[ xX]\]/, item.checked ? '[ ]' : '[x]')
  return rows.join('')
}

function cells(row) {
  return row.trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/).map(x => x.trim())
}

export function noteBlocks(source) {
  const rows = source.split(/\r\n?|\n/)
  const blocks = []
  let i = 0
  while (i < rows.length) {
    const line = i, row = rows[i++]
    if (!row.trim()) continue
    const previous = blocks.at(-1)
    if (/^\s*```[^`]*$/.test(row)) {
      const start = i
      while (i < rows.length && !/^\s*```\s*$/.test(rows[i])) i++
      blocks.push({ type: 'code', text: rows.slice(start, i++).join('\n') })
      continue
    }
    const heading = /^\s*(#{1,6})\s+(.+)$/.exec(row)
    if (heading) {
      blocks.push({ type: 'heading', level: heading[1].length, text: heading[2] })
      continue
    }
    if (row.includes('|') && rows[i]?.includes('|')) {
      const divider = cells(rows[i]), head = cells(row)
      if (head.length >= 2 && head.length === divider.length && divider.every(x => /^:?-{3,}:?$/.test(x))) {
        const table = { type: 'table', head, body: [] }
        i++
        while (rows[i]?.includes('|')) {
          const values = cells(rows[i])
          if (values.length !== head.length) break
          table.body.push(values)
          i++
        }
        blocks.push(table)
        continue
      }
    }
    const item = listItem(row)
    if (item) {
      const type = item.number == null ? 'ul' : 'ol'
      if (previous?.type === type && previous.items.at(-1).line === line - 1) previous.items.push({ ...item, line })
      else blocks.push({ type, items: [{ ...item, line }] })
      continue
    }
    const quote = /^\s*> ?/.exec(row)
    const type = quote ? 'quote' : 'paragraph', text = quote ? row.slice(quote[0].length) : row
    if (previous?.type === type && rows[line - 1].trim()) previous.text += '\n' + text
    else blocks.push({ type, text })
  }
  return blocks
}

// Return the replacement with its new selection, leaving focus and length
// checks to the textarea. No edits are applied while the IME is composing.
function replace(source, start, end, text, cursor = text.length, length = 0) {
  return { value: source.slice(0, start) + text + source.slice(end), start: start + cursor, end: start + cursor + length }
}

export function continueList(source, cursor) {
  const lines = source.slice(0, cursor).split(/\r\n?|\n/)
  const row = lines.pop(), item = listItem(row)
  if (!item || lines.filter(s => /^\s*```[^`]*$/.test(s)).length % 2) return null
  if (!item.text.trim() && (cursor === source.length || /[\r\n]/.test(source[cursor]))) {
    return replace(source, cursor - row.length, cursor, '')
  }
  const bullet = item.number == null ? item.bullet : `${item.number + 1}${item.bullet.at(-1)}`
  return replace(source, cursor, cursor, `\n${item.indent}${bullet ? bullet + ' ' : ''}${item.checked == null ? '' : '[ ] '}`)
}

const prefixes = { heading: '# ', quote: '> ', bullet: '- ', ordered: '1. ', task: '- [ ] ' }
const wrappers = { bold: '**', mark: '==', code: '`' }

function lineParts(row) {
  const indent = row.match(/^[ \t]*/)[0], body = row.slice(indent.length)
  const match = /^(#{1,6}[ \t]+|>[ \t]?)/.exec(body)
  if (match) return { indent, kind: body[0] === '#' ? 'heading' : 'quote', prefix: match[0], text: body.slice(match[0].length) }
  const item = listItem(row)
  if (!item) return { indent, prefix: '', text: body }
  const listKind = !item.bullet ? '' : item.number != null ? 'ordered' : 'bullet'
  const kind = item.checked != null ? 'task' : listKind
  return { indent, kind, listKind, prefix: body.slice(0, body.length - item.text.length), text: item.text }
}

function formatRows(source, start, end, action) {
  const from = source.slice(0, start).lastIndexOf('\n') + 1
  const to = source.indexOf('\n', Math.max(start, end - 1))
  const stop = to < 0 ? source.length : to
  const parts = source.slice(from, stop).split(/(\r?\n)/)
  const rows = parts.map((s, i) => i % 2 || (parts.length > 1 && !s.trim()) ? null : lineParts(s))
  const remove = rows.every(row => !row || row.kind === action || row.listKind === action)
  let index = 0, caret = start - from
  const result = rows.map((row, i) => {
    if (!row) return parts[i]
    const { indent, prefix, kind, text } = row
    let next = ''
    if (!remove) {
      if (action === 'ordered') next = `${++index}. `
      else next = kind === action ? prefix : prefixes[action]
    }
    // Keep the checkbox and its completion state when renumbering tasks.
    if (kind === 'task' && action !== 'task') next += prefix.slice(prefix.indexOf('['))
    if (!i) caret = indent.length + next.length + Math.max(0, caret - indent.length - prefix.length)
    return indent + next + text
  }).join('')
  return start === end ? replace(source, from, stop, result, caret) : replace(source, from, stop, result, 0, result.length)
}

// Wrap the text of selected lines, leaving list markers, checkboxes, heading
// levels and indentation at the start so the preview still recognises them.
function formatInline(source, start, end, mark) {
  const selected = source.slice(start, end)
  const parts = selected.split(/(\r?\n)/)
  const rows = parts.map((s, i) => {
    if (i % 2 || (parts.length > 1 && !s.trim())) return null
    const text = (i || !start || source[start - 1] === '\n') && s ? lineParts(s).text : s
    const prefix = s.slice(0, s.length - text.length)
    const wrapped = text.length >= mark.length * 2 && text.startsWith(mark) && text.indexOf(mark, mark.length) === text.length - mark.length
    return { text, prefix, wrapped }
  })
  const remove = rows.every(row => !row || row.wrapped || !row.text)
  if (parts.length === 1) {
    const { prefix, text, wrapped } = rows[0]
    const inner = start + prefix.length
    if (wrapped) {
      const content = text.slice(mark.length, -mark.length)
      return replace(source, inner, end, content, 0, content.length)
    }
    if (source.slice(0, inner).endsWith(mark) && source.slice(end).startsWith(mark))
      return replace(source, inner - mark.length, end + mark.length, text, 0, text.length)
    return replace(source, inner, end, mark + text + mark, mark.length, text.length)
  }
  const result = rows.map((row, i) => {
    if (!row?.text || (!remove && row.wrapped)) return parts[i]
    const { prefix, text } = row
    return prefix + (remove ? text.slice(mark.length, -mark.length) : mark + text + mark)
  }).join('')
  return replace(source, start, end, result, 0, result.length)
}

export function formatNote(source, start, end, action, t = text => text) {
  const selected = source.slice(start, end)
  if (Object.hasOwn(prefixes, action)) return formatRows(source, start, end, action)
  if (action === 'table' || action === 'fence' || (action === 'code' && selected.includes('\n'))) {
    const before = start && source[start - 1] !== '\n' ? '\n' : ''
    const after = end < source.length && source[end] !== '\n' ? '\n' : ''
    const table = action === 'table'
    const rows = table ? selected.split('\n').map(s => s.replace(/(?<!\\)\|/g, '\\|')) : []
    const a = before + (table ? '| ' : '```\n'), text = table ? rows.shift() || t('项目') : selected || t('代码')
    const body = rows.length ? rows.map(s => `| ${s} |   |`).join('\n') : '|   |   |'
    const b = (table ? ` | ${t('说明')} |\n| --- | --- |\n${body}` : '\n```') + after
    return replace(source, start, end, a + text + b, a.length, text.length)
  }
  if (action === 'link' || action === 'image') {
    const image = action === 'image', url = noteUrl(selected)
    const label = (!url && selected) || t(image ? '图片说明' : '链接文字')
    const prefix = image ? '![' : '[', href = url?.href || 'https://'
    const link = `${prefix}${label}](${href})`
    return url ? replace(source, start, end, link, prefix.length, label.length)
      : replace(source, start, end, link, link.length - href.length - 1, href.length)
  }
  return Object.hasOwn(wrappers, action) ? formatInline(source, start, end, wrappers[action]) : null
}
