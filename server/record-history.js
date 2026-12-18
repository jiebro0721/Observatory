// Stored and transported history is a backwards chain, local to one record.
// Rebuild it from full versions after every edit: trimming the middle of the
// history or pinning v1 never leaves a pointer into an evicted version.
const fields = ['text','table','data','values']

function repeated(key, value, next) {
  if (key === 'text') return typeof value === 'string' && value.length >= 512 && value === next
  if (!value || !next || typeof value !== 'object' || typeof next !== 'object') return false
  if (key === 'values' && !Object.keys(value).length) return false
  return value === next || JSON.stringify(value) === JSON.stringify(next)
}

function versions(record, pack) {
  if (!record.history?.length) return record
  const history = record.history.slice()
  let next = record
  for (let i=history.length-1;i>=0;i--) {
    const old = history[i]
    if (pack) {
      if (Object.hasOwn(old,'sameAsNext')) throw new Error('资料历史格式无效，请检查工程库')
      const keys = fields.filter(key => repeated(key,old[key],next[key]))
      if (keys.length) {
        const entry = history[i] = { ...old, sameAsNext:keys }
        for (const key of keys) delete entry[key]
      }
      next = old
    } else {
      if (Object.hasOwn(old,'sameAsNext')) {
        const {sameAsNext, ...entry} = old
        if (!Array.isArray(sameAsNext) || !sameAsNext.length || sameAsNext.length > fields.length) throw new Error('资料历史格式无效，请检查工程库')
        for (const key of sameAsNext) {
          if (!fields.includes(key) || !Object.hasOwn(next,key) || Object.hasOwn(entry,key)) throw new Error('资料历史格式无效，请检查工程库')
          entry[key] = next[key]
        }
        history[i] = entry
      }
      next = history[i]
    }
  }
  return { ...record, history }
}

// Only these two record collections use the codec. In particular layout
// undo/redo stacks and user JSON with similar property names are opaque.
export function recordHistory(project, pack) {
  const result = { ...project }
  for (const list of ['records','trash']) {
    if (Array.isArray(project[list])) result[list] = project[list].map(record => versions(record,pack))
  }
  return result
}

export function viewHistory(value, pack) {
  if (Array.isArray(value?.records)) return recordHistory(value,pack)
  if (Array.isArray(value?.project?.records)) return {...value,project:recordHistory(value.project,pack)}
  return value
}
