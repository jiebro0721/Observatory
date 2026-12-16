import { isDeepStrictEqual } from 'node:util'
import { builtins, check, definition, fields, templateAppearance, uid } from './layout.js'
import { boardOptions, checkBoards, geometryKeys } from './board-layout.js'
import { cleanDesign } from './design.js'
import { templateProblem, unsupported, widgetLimit } from './template-plan.js'

const format = 'observatory-library'
const invalid = '组件或模板格式有误，请检查文件内容'
const tooMany = '每个文件最多包含 200 个组件和 200 个模板'
const tooLarge = '组件与模板文件不能超过 1 MiB'
const inconsistent = '模板中的组件编号或版本与定义不一致'

function data(item, key) {
  const prop = Object.getOwnPropertyDescriptor(item, key)
  return prop?.enumerable && Object.hasOwn(prop, 'value')
}

function record(item, keys, optional=[]) {
  check(item && Object.getPrototypeOf(item) === Object.prototype &&
    keys.every(key => data(item, key)) && Reflect.ownKeys(item).every(key =>
      keys.includes(key) || optional.includes(key) && data(item,key)), invalid)
}

function list(items, max, message = invalid) {
  check(Array.isArray(items) && Object.getPrototypeOf(items) === Array.prototype, invalid)
  check(items.length <= max, message)
  check(Reflect.ownKeys(items).length === items.length + 1, invalid)
  for (let i = 0; i < items.length; i++) check(data(items, i), invalid)
  return items
}

// Inspect descriptors before calling any nested sanitizer. A bundle may arrive
// as a JS object during preview, not only as the result of JSON.parse.
function plain(value, depth=0) {
  if (value===null || typeof value==='string' || typeof value==='boolean' || Number.isFinite(value)) return
  check(typeof value==='object' && depth<16,invalid)
  if (Array.isArray(value)) {
    for (const child of list(value,8192)) plain(child,depth+1)
  } else {
    check(Object.getPrototypeOf(value)===Object.prototype,invalid)
    for (const key of Reflect.ownKeys(value)) {
      check(typeof key==='string' && data(value,key),invalid)
      plain(value[key],depth+1)
    }
  }
}

function title(value, max = 48) {
  check(typeof value === 'string' && value.length && value.length <= max && value === value.trim() &&
    value.isWellFormed() && !/[\p{Cc}\p{Bidi_Control}\u2028\u2029]/u.test(value), '请检查组件或模板的名称和长度')
}

function design({version, kind, fields, density, accent, limit, design:custom}) {
  const result={version, kind, fields:fields.slice(), density, accent, limit}
  if (custom!==undefined) result.design=cleanDesign(custom)
  return result
}

const snapshotKey = c => JSON.stringify([c.title, design(c)])

// Validate the complete file before allocating any local IDs. A deleted widget
// may exist solely in snapshots, but each (reference, version) has one meaning.
function validate(bundle) {
  record(bundle, ['format','version','components','templates'])
  check(bundle.format === format && bundle.version === 1, '不支持此文件格式或版本，请选择观测站导出的组件与模板文件')
  const active = new Map(), versions = new Map()
  function component(c) {
    record(c, ['id','version','title','kind','fields','density','accent','limit'], ['design'])
    check(typeof c.id === 'string' && /^c[1-9]\d{0,3}$/.test(c.id) &&
      Number.isSafeInteger(c.version) && c.version > 0 && c.version < Number.MAX_SAFE_INTEGER, invalid)
    title(c.title)
    list(c.fields, fields.length)
    if (Object.hasOwn(c,'design')) {
      plain(c.design)
      check(c.design!==null,invalid)
    }
    definition(c, {id:c.id})
    const key = `${c.id}/${c.version}`, value = snapshotKey(c)
    check(!versions.has(key) || versions.get(key) === value, inconsistent)
    versions.set(key, value)
  }
  for (const c of list(bundle.components, 200, tooMany)) {
    component(c)
    check(!active.has(c.id), inconsistent)
    active.set(c.id, c.version)
  }
  for (const item of list(bundle.templates, 200, tooMany)) {
    record(item, ['title','layout'])
    title(item.title)
    record(item.layout, ['columns','widgets'], ['boards','sideIndependent'])
    const {columns,widgets,...options}=item.layout
    check([1,2].includes(columns), invalid)
    plain(options)
    check(isDeepStrictEqual(options,boardOptions(options)),invalid)
    for (const w of list(widgets, widgetLimit)) {
      record(w, ['type','title'], ['component',...geometryKeys,'side','showRead','noteStyle','disabled'])
      title(w.title, 64)
      check(typeof w.type === 'string', invalid)
      if (Object.hasOwn(builtins, w.type)) check(!Object.hasOwn(w, 'component'), invalid)
      else {
        component(w.component)
        check(w.type === w.component.id && (!active.has(w.type) || w.component.version <= active.get(w.type)), inconsistent)
      }
      const {type,title:caption,component:snapshot,...appearance}=w
      plain(appearance)
      // Even a known nested field is forbidden if template cleanup would
      // remove it, for example a node label or a reference to a private note.
      check(isDeepStrictEqual(appearance,templateAppearance(w)),invalid)
    }
    checkBoards(item.layout)
  }
  check(Buffer.byteLength(JSON.stringify(bundle, null, 2)) <= 1024 * 1024, tooLarge)
  return bundle
}

export function exportLibrary(library) {
  // File-local references preserve links without exposing database IDs.
  const refs = new Map()
  function component(c) {
    check(typeof c?.id === 'string' && c.id && !Object.hasOwn(builtins, c.id), invalid)
    check(!unsupported(c,true),'无法识别组件版本，请升级观测站')
    if (!refs.has(c.id)) refs.set(c.id, `c${refs.size + 1}`)
    list(c.fields, fields.length)
    return {id:refs.get(c.id), title:c.title, ...design(c)}
  }
  function widget(w) {
    const {type, title} = w
    const appearance=templateAppearance(w)
    if (typeof type === 'string' && Object.hasOwn(builtins, type)) return {type, title,...appearance}
    check(w.component && w.component.id === type, inconsistent)
    const snapshot = component(w.component)
    return {type:snapshot.id, title, component:snapshot,...appearance}
  }
  function template(item) {
    const error=templateProblem(item)
    check(!error,error)
    const {title,layout}=item
    return {title,layout:{columns:layout.columns,...boardOptions(layout),widgets:list(layout.widgets,widgetLimit).map(widget)}}
  }
  return validate({format, version:1,
    components:list(library.components, 200, tooMany).map(component),
    templates:list(library.templates, 200, tooMany).map(template)})
}

function copyName(name, n) {
  const suffix = ` (${n})`
  return name.slice(0, 48 - suffix.length).replace(/[\uD800-\uDBFF]$/, '').trimEnd() + suffix
}

function isCopy(original, candidate) {
  const n = Number(/ \((\d+)\)$/.exec(candidate)?.[1])
  return Number.isSafeInteger(n) && n > 1 && copyName(original, n) === candidate
}

const sameDesign = (a, b) => JSON.stringify(design(a)) === JSON.stringify(design(b))
function sameLayout({layout:a}, {layout:b}) {
  if (a.columns!==b.columns || a.widgets.length!==b.widgets.length || !isDeepStrictEqual(boardOptions(a),boardOptions(b))) return false
  return a.widgets.every((w, i) => {
    const other = b.widgets[i]
    if (w.title !== other.title || !isDeepStrictEqual(templateAppearance(w),templateAppearance(other))) return false
    const c = w.component, d = other.component
    if (!c || !d) return w.type === other.type
    // Editing a previously imported copy may change the next available suffix.
    // The original template still has the exact design it was imported with.
    return sameDesign(c, d) && (c.title === d.title || isCopy(c.title, d.title))
  })
}

export function importLibrary(library, bundle) {
  validate(bundle)
  const next = structuredClone(library), updated = Date.now()
  const report = {added:0, skipped:0, components:{added:0, skipped:0}, templates:{added:0, skipped:0}, conflicts:[]}

  // Compare each prospective name, including previously imported copies. Leave
  // names explicitly requested by other items in this file available to them.
  function merge(kind, incoming, equal, create) {
    const group = kind + 's', items = next[group]
    const names = new Set(items.map(x => x.title)), reserved = new Set(incoming.map(x => x.title))
    return incoming.map(item => {
      let name = item.title
      if (names.has(name)) {
        const same = items.find(x => x.title === name && equal(item, x)) ??
          items.find(x => !reserved.has(x.title) && isCopy(name, x.title) && equal(item, x))
        if (same) {
          report.skipped++
          report[group].skipped++
          return same
        }
        let n = 2
        do { name = copyName(item.title, n++) } while (names.has(name) || reserved.has(name))
        report.conflicts.push({kind, from:item.title, to:name})
      }
      const added = {id:uid(), title:name, updated, ...create(item)}
      items.push(added)
      names.add(name)
      report.added++
      report[group].added++
      return added
    })
  }

  const installed = merge('component', bundle.components, sameDesign, design)
  const targets = new Map(bundle.components.map((c, i) => [c.id, installed[i]]))
  const history = new Map(), detached = new Map()
  for (const c of next.versions??[]) history.set(`${c.id}/${c.version}`,snapshotKey(c))
  for (const {layout} of next.templates) for (const {component:c} of layout.widgets) {
    if (c) history.set(`${c.id}/${c.version}`, snapshotKey(c))
  }
  function widget(input) {
    const {type,title,component:c}=input
    const w = {id:uid(), type, title, locked:false, content:'',...templateAppearance(input)}
    if (!c) return w
    const target = targets.get(type)
    if (target?.version === c.version) {
      w.component = {id:target.id, title:target.title, updated:target.updated, ...design(target)}
    }
    else {
      // Two libraries can have identical current widgets but different histories.
      // Give unrelated snapshots their own ID without adding them to the library.
      const key = `${target?.id}/${c.version}`, value = snapshotKey(c)
      let id = target?.id
      if (!id || history.has(key) && history.get(key) !== value) {
        if (!detached.has(type)) detached.set(type, uid())
        id = detached.get(type)
      } else history.set(key, value)
      w.component = {id, title:c.title, ...design(c), updated}
    }
    w.type = w.component.id
    return w
  }
  merge('template', bundle.templates, sameLayout, ({layout}) => ({
    layout:{columns:layout.columns,...boardOptions(layout), widgets:layout.widgets.map(widget)}}))
  return {library:next, report}
}
