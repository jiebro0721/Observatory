import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import { nodeMime, recordMime } from '../ui/note-state.js'

const src = file => new URL(`../ui/${file}`, import.meta.url)
const read = file => readFile(src(file), 'utf8')
const uri = code => `data:text/javascript;base64,${Buffer.from(code).toString('base64')}`

// Run the JSX handlers without a browser, real storage, or a DSH session. As in
// the workbench bundle, each UI module sees the same injected React instance.
const modules = { './note.css': uri(`export default ${JSON.stringify(await read('note.css'))}`) }
for (const file of ['icons.jsx', 'note-preview.jsx', 'note-references.jsx', 'note.jsx']) {
  const source = (await read(file)).replace(/from '([^']+)'/g, (_, path) => `from '${modules[path] ?? src(path).href}'`)
  const result = await transform(source, { loader: 'jsx', format: 'esm', target: 'es2022' })
  assert.deepEqual(result.warnings, [])
  modules[`./${file}`] = uri(result.code)
}
const { StickyNote, noteCss, noteEnglish } = await import(modules['./note.jsx'])

function setup(context, props = {}) {
  const widget = { id: 'note', type: 'notes', content: '笔记' }
  const project = { id: 'project', revision: 4, records: [{ id: 'item', title: '旧月相', version: 2 }], layout: { widgets: [widget,
    { id: 'path', type: 'path', path: { nodes: [{ id: 'node', label: '节点一' }] } }] } }
  const drafts = {}, calls = [], hooks = []
  const args = { t: key => key, widget, project, drafts, setDraftFor: (id, value) => { drafts[id] = value },
    onChange: async patch => calls.push(patch), open: (...params) => calls.push(params), ...props }
  let cursor = 0
  const previous = globalThis.React
  context.after(() => { if (previous) globalThis.React = previous; else delete globalThis.React })
  globalThis.React = {
    createElement: (type, props, ...children) => ({ type, props: props ?? {}, children: children.flat(Infinity) }),
    useState(initial) {
      const index = cursor++
      hooks[index] ??= initial
      return [hooks[index], next => { hooks[index] = next }]
    },
    useRef: initial => hooks[cursor++] ??= { current: initial },
    useMemo: fn => fn(), useLayoutEffect: fn => fn(),
  }
  const nodes = () => {
    cursor = 0
    const result = []
    function render(element) {
      if (!element?.type) return
      if (typeof element.type === 'function') { render(element.type(element.props)); return }
      result.push(element)
      element.children.forEach(render)
    }
    render(StickyNote(args))
    return result
  }
  const find = (type, label) => nodes().find(e => e.type === type && (!label ||
    e.children.includes(label) || e.props['aria-label'] === label || e.props.title?.includes(label)))?.props
  const click = label => find('button', label).onClick()
  return { args, drafts, calls, nodes, find, click }
}

test('便签 CSS 限定在 .obv 下并使用主题，预览和编辑界面提供英译', async () => {
  const result = await transform(noteCss, { loader: 'css', target: 'es2022' })
  assert.deepEqual(result.warnings, [])
  assert.doesNotMatch(noteCss, /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?)\(|:root\b|\b(?:html|body)\s*\{/i)
  for (const rule of result.code.matchAll(/^([^@{}\s].*?)\s*\{/gm)) assert.match(rule[1], /^\.obv\b/)
  assert.match(noteCss, /@container on-note/)
  for (const label of ['便签', '引用资料', '保存便签', '连接路径节点', '便签颜色', '背景不透明度', '两边都修改了',
    '只处理这些冲突，其他修改会保留。', '用新版正文替换草稿正文？', '确认替换',
    '粘贴后会超过 20000 字，原文已保留。请分段粘贴或先删减内容。']) assert.ok(noteEnglish[label])
})

test('便签渲染原样 HTML，图片点击后才加载，链接限制协议且阻断来源信息', context => {
  const { args, find, nodes, click } = setup(context)
  args.widget.content = '<script>1</script> **结论** [原件](https://example.org/a)\n![图片](https://example.org/photo)\n![非网络](file:/a)'
  assert.equal(find('script'), undefined)
  assert.ok(nodes().every(e => !('dangerouslySetInnerHTML' in e.props)))
  assert.ok(nodes().some(e => e.type === 'p' && e.children.includes('<script>1</script> ')))
  assert.ok(find('strong'))
  assert.equal(find('a').rel, 'noopener noreferrer')
  assert.equal(find('a').href, 'https://example.org/a')
  assert.equal(find('img'), undefined)
  click('https://example.org/photo')
  assert.equal(find('img').referrerPolicy, 'no-referrer')
  assert.equal(find('img').src, 'https://example.org/photo')
  click('收起图片')
  assert.equal(find('img'), undefined)
})

test('便签按需编辑和预览，待办、样式与引用进入同一草稿，仅明确保存时提交', async context => {
  const { args, drafts, calls, find, click } = setup(context)
  click('编辑便签')
  assert.equal(find('textarea').maxLength, 20000)
  find('textarea').onChange({ target: { value: '- [ ] 发布' } })
  click('预览')
  assert.equal(find('textarea').hidden, true)
  find('input').onChange()
  assert.equal(drafts.note.value, '- [x] 发布')
  click('便签颜色')
  click('薄荷')
  find('input').onChange({ target: { value: '35' } })
  args.selected = [{ widgetId: 'library', recordId: 'item', version: 2 }]
  click('资料与节点')
  click('引用选中项')
  assert.equal(calls.length, 0)
  await click('保存便签')
  assert.deepEqual(calls, [{ content: '- [x] 发布', noteStyle: { color: 'mint', opacity: 35, references: args.selected } }])
  assert.equal(drafts.note, null)
})

test('便签草稿遇冲突先核对，保存失败保留草稿，取消修改要确认，输入法选字不提交', async context => {
  const { args, drafts, calls, find, click } = setup(context)
  drafts.note = { base: '原文', value: '草稿', revision: 1 }
  assert.equal(find('button', '保存便签').disabled, true)
  click('继续编辑草稿')
  assert.equal(drafts.note.base, '笔记')
  assert.equal(find('button', '保存便签').disabled, false)
  find('textarea').onKeyDown({ key: 'Enter', ctrlKey: true, nativeEvent: { isComposing: true } })
  assert.equal(calls.length, 0)
  args.onChange = async () => { throw new Error('更新失败') }
  await click('保存便签')
  assert.equal(drafts.note.value, '草稿')
  click('取消')
  assert.ok(drafts.note)
  click('保留草稿')
  args.onChange = async () => false
  await click('保存便签')
  assert.equal(drafts.note.value, '草稿')
  click('取消')
  click('放弃草稿')
  assert.equal(drafts.note, null)
})

test('便签相同保存请求不能重发，完成时不清掉后来的草稿', async context => {
  const { args, drafts, calls, find } = setup(context)
  drafts.note = { base: '笔记', value: '草稿', revision: 1 }
  const wait = Promise.withResolvers()
  args.onChange = patch => { calls.push(patch); return wait.promise }
  const save = find('button', '保存便签').onClick
  const request = save()
  await save()
  assert.equal(calls.length, 1)
  drafts.note = { ...drafts.note, value: '新草稿' }
  find('textarea')
  wait.resolve(true)
  await request
  assert.equal(drafts.note.value, '新草稿')
})

test('使用新版只处理冲突的字段，其他未保存的正文和引用仍可一起保存', async context => {
  const { args, find, click, drafts, calls } = setup(context)
  click('编辑便签')
  find('textarea').onChange({ target: { value: '本地正文' } })
  click('便签颜色'); click('薄荷')
  click('资料与节点')
  find('select', '引用资料').onChange({ target: { value: 'item' } })
  args.widget.noteStyle = { color: 'rose', opacity: 75 }
  args.project.revision++
  assert.equal(find('button', '保存便签').disabled, true)
  click('使用新版')
  assert.equal(drafts.note.value, '本地正文')
  assert.equal(drafts.note.noteStyle.color, 'rose')
  assert.equal(drafts.note.noteStyle.opacity, 75)
  assert.equal(drafts.note.noteStyle.references[0].recordId, 'item')
  assert.equal(find('button', '保存便签').disabled, false)
  assert.deepEqual(calls, [])
  await click('保存便签')
  assert.equal(calls[0].content, '本地正文')
  assert.equal(calls[0].noteStyle.references[0].recordId, 'item')
})

test('遇到正文冲突时替换需要确认，新修订或本地输入会取消旧确认', context => {
  const { args, find, click, drafts, calls } = setup(context)
  click('编辑便签')
  find('textarea').onChange({ target: { value: '草稿' } })
  click('便签颜色'); click('薄荷')
  args.widget.content = '新版一'
  click('使用新版')
  assert.equal(drafts.note.value, '草稿')
  assert.ok(find('button', '确认替换'))
  click('保留草稿')
  assert.equal(drafts.note.value, '草稿')
  click('使用新版')
  args.widget.content = '新版二'
  args.project.revision++
  assert.equal(find('button', '确认替换'), undefined)
  click('使用新版')
  find('textarea').onChange({ target: { value: '又写了一句' } })
  assert.equal(find('button', '确认替换'), undefined)
  click('使用新版'); click('确认替换')
  assert.equal(drafts.note.value, '新版二')
  assert.equal(drafts.note.noteStyle.color, 'mint')
  assert.equal(find('button', '保存便签').disabled, false)
  assert.deepEqual(calls, [])
})

test('输入法组字期间回车、保存快捷键和工具栏都不会改写输入，预览后恢复选区', async context => {
  const { find, click, drafts, calls } = setup(context)
  click('编辑便签')
  const area = { value: '笔记', selectionStart: 0, selectionEnd: 0, focus() {},
    setSelectionRange(start, end) { this.selectionStart = start; this.selectionEnd = end } }
  find('textarea').ref.current = area
  find('textarea')
  Object.assign(area, { value: '- 选字', selectionStart: 2, selectionEnd: 4 })
  find('textarea').onChange({ target: area })
  const editor = find('textarea')
  const event = { key: 'Enter', nativeEvent: {}, currentTarget: area, preventDefault() { assert.fail('输入法选字不能拦截按键') } }
  editor.onCompositionStart()
  editor.onKeyDown({ ...event, ctrlKey: true })
  editor.onKeyDown({ ...event, key: 'b', ctrlKey: true })
  click('加粗'); await click('保存便签')
  assert.equal(drafts.note.value, '- 选字')
  assert.deepEqual(calls, [])
  editor.onCompositionEnd()
  editor.onKeyDown({ ...event, ctrlKey: true, nativeEvent: { keyCode: 229 } })
  click('预览')
  area.selectionStart = area.selectionEnd = 0
  click('编辑')
  find('textarea')
  assert.deepEqual([area.selectionStart, area.selectionEnd], [2, 4])
  click('加粗')
  assert.equal(drafts.note.value, '- **选字**')
  assert.deepEqual(calls, [])
})

test('超限粘贴不会被浏览器悄悄截掉一部分，替换选区和 Windows 换行按实际长度计算', context => {
  const { args, find, click, drafts, calls, nodes } = setup(context)
  const value = args.widget.content = '甲'.repeat(19999)
  click('编辑便签')
  function paste(text, selected = 0) {
    let prevented = false
    find('textarea').onPaste({ clipboardData: { getData(type) { assert.equal(type, 'text/plain'); return text } },
      currentTarget: { value, selectionStart: 0, selectionEnd: selected }, preventDefault() { prevented = true } })
    return prevented
  }
  assert.equal(paste('多行\r\n内容'), true)
  assert.equal(drafts.note.value, value)
  assert.ok(nodes().some(e => e.props.role === 'status' && e.children[0].includes('原文已保留')))
  assert.equal(paste('多行\r\n内容', 4), false)
  assert.equal(paste('多行\r\n内容', 3), true)
  assert.equal(paste('😀'), true)
  assert.equal(paste('😀', 1), false)
  assert.equal(paste(''), false)
  assert.deepEqual(calls, [])
})

test('便签快捷输入不越过两万字，清空后可直接用键盘提交', async context => {
  const { args, drafts, calls, find, click } = setup(context)
  args.widget.content = '- ' + '字'.repeat(19998)
  click('编辑便签')
  const event = { key: 'Enter', nativeEvent: {}, preventDefault() {},
    currentTarget: { value: args.widget.content, selectionStart: 20000, selectionEnd: 20000 } }
  find('textarea').onKeyDown(event)
  assert.equal(drafts.note.value, args.widget.content)
  find('textarea').onChange({ target: { value: '字'.repeat(20001) } })
  assert.equal(drafts.note.value, args.widget.content)
  find('textarea').onChange({ target: { value: '' } })
  find('textarea').onKeyDown({ ...event, metaKey: true })
  await Promise.resolve()
  assert.equal(calls[0].content, '')
  assert.equal(drafts.note, null)
})

test('便签历史版本链接将资料定位交给详情面板，已移除的资料不会错误指向相同标题', context => {
  const { args, calls, click, find } = setup(context)
  const ref = { widgetId: 'library', recordId: 'item', version: 1, field: 'text', start: 0, end: 2 }
  const current = args.project.records[0]
  current.history = [{ ...current, version: 1, text: '上弦月' }]
  args.widget.noteStyle = { references: [ref] }
  click('上弦')
  assert.deepEqual(calls, [['detail', current, ref]])
  args.project.records = [{ ...current, id: 'other' }]
  assert.equal(find('button', '上弦'), undefined)
  assert.ok(find('span', '资料已移除'))
})

test('便签拖入资料和节点可分别跳转，锁定与只读不允许修改，也不显示本地草稿', context => {
  const { args, drafts, calls, nodes, find, click } = setup(context)
  const drop = (type, data) => nodes()[0].props.onDrop({ type: 'drop', preventDefault() {}, stopPropagation() {},
    dataTransfer: { types: [type], getData: key => key === type ? JSON.stringify(data) : '' } })
  const node = { widgetId: 'path', nodeId: 'node' }
  drop(recordMime, ['item'])
  drop(nodeMime, node)
  click('旧月相')
  click('节点一')
  assert.deepEqual(calls, [['detail', args.project.records[0], drafts.note.noteStyle.references[0]], ['jump', node]])
  click('移除引用 1')
  assert.deepEqual(drafts.note.noteStyle.references, [node])
  for (const locked of [true, false]) {
    args.readOnly = !locked
    args.widget.locked = locked
    args.widget.content = '- [x] 已保存'
    assert.equal(find('textarea'), undefined)
    assert.equal(find('button', '编辑便签'), undefined)
    assert.equal(find('input').disabled, true)
    drop(recordMime, ['item'])
    assert.deepEqual(drafts.note.noteStyle.references, [node])
  }
})
