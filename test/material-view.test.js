import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'
import { recordIds, selectReferences } from '../ui/references.js'
import { materialsEnglish } from '../ui/material-messages.js'
import {
  beginQuickEdit, boxHits, checkPayload, chooseMaterials, detailRef, draftStatus, excludedContent, explanationChange, fieldChanged, fieldDraft,
  fieldValue, fileContent, filterMaterials, importWouldReplace, materialDay, materialList, materialPrompt, materialRange,
  materialRef, materialSelection, materialTarget, materialType, parseData, parseTable, patchField, prepareMaterialFile,
  recordMime, splitTags, tableText,
} from '../ui/material-model.js'

test('列表、表格和网格共用搜索、组合筛选、日期和数值排序，不改原项目顺序', () => {
  const records = [
    { id:'a', title:'A', channel:'相机', updated:1, date:'2026-02-28T23:59:55-08:00', tags:['轻便'], unread:true, star:true,
      values:{ price:9 }, type:'image', image:'https://example.com/a.png' },
    { id:'b', title:'B', channel:'相机', updated:2, date:'2026-03-01', url:'https://example.com', tags:['轻便'], values:{price:0}, star:true },
    { id:'c', title:'C', channel:'个人', updated:3, created:new Date(2025,5,10).getTime(), table:[['文本','开销']], values:{price:80} },
    { id:'d', title:'D', channel:'个人', updated:4, data:{ labels:['JSON 标签'] } },
    { id:'e', title:'E', channel:'个人', updated:5, file:{ name:'封面.pdf' } },
  ]
  const ids = list => list.map(r => r.id)
  assert.deepEqual(ids(filterMaterials(records)), ['e','d','c','b','a'])
  assert.deepEqual(ids(filterMaterials(records, { channel:'相机', from:'2026-02-01', to:'2026-02-28', unread:true,
    star:true, tag:'轻便', type:'image', query:'  A  ' })), ['a'])
  assert.equal(materialDay(records[2]), '2025-06-10')
  assert.deepEqual(ids(filterMaterials(records, { from:'2025-06-10',to:'2025-06-10' })), ['c'])
  assert.deepEqual(ids(filterMaterials(records, {}, { by:'values.price', desc:false })), ['b','a','c','d','e'])
  assert.equal(materialType(records[1]), 'link')
  for (const [query,id] of [['开销','c'], ['封面','e'], ['json 标签','d'], ['80','c'], ['example.com','b']]) {
    assert.deepEqual(ids(filterMaterials(records,{ query })), [id])
  }
  assert.deepEqual(ids(records), ['a','b','c','d','e'])
})

test('资料说明参与资料库搜索，详情版本可区分说明新增、更新、移除和待更新', () => {
  const base = { id:'x', title:'X', updated:1, explanation:'第一版说明' }
  assert.deepEqual(filterMaterials([base,{id:'y',title:'Y',updated:2,explanation:'关键事实'}], {query:'关键事实'}).map(r => r.id), ['y'])
  assert.equal(explanationChange(undefined, base), '')
  assert.equal(explanationChange({}, base), '新增资料说明')
  assert.equal(explanationChange(base, {...base, explanation:'第二版说明'}), '更新资料说明')
  assert.equal(explanationChange(base, {...base, explanationStale:true}), '资料说明待更新')
  assert.equal(explanationChange(base, {...base, explanation:''}), '移除资料说明')
  assert.equal(explanationChange({...base, explanationStale:true}, base), '更新资料说明')
  assert.equal(explanationChange(base, {...base, text:'其它字段'}), '')
  assert.equal(explanationChange({version:1}, {...base, version:4}), '')
  assert.deepEqual(filterMaterials([{...base, explanation:'旧 Agent 注释', explanationStale:true}], {query:'  aGenT  '}).map(r => r.id), ['x'])
  for (const key of ['资料说明','Agent 整理','待更新','新增资料说明','更新资料说明','移除资料说明','资料说明待更新']) assert.ok(materialsEnglish[key],key)
})

async function materialUI(context) {
  const src = file => new URL(`../ui/${file}`, import.meta.url)
  const jsx = (await readFile(src('materials.jsx'),'utf8')).replace(/from '([^']+)'/g, (_,path) =>
    `from '${path === './icons.jsx' ? 'data:text/javascript,export function Icon(){}' : src(path).href}'`)
  const { code } = await transform(jsx, { loader:'jsx', format:'esm', target:'es2022' })
  const { MaterialDetail, MaterialEditor, Materials } = await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`)
  const previous = globalThis.React
  context.after(() => { if (previous) globalThis.React = previous; else delete globalThis.React })
  let cursor, slots = []
  globalThis.React = {
    Fragment:'fragment', useEffect() {}, useLayoutEffect() {}, useId:() => 'hint', useMemo:fn => fn(),
    useRef:current => ({current}), isValidElement:() => false,
    createElement:(type, props, ...children) => ({ type, props:{...props, children:children.flat(Infinity)} }),
    useState(value) {
      const index = cursor++
      if (!(index in slots)) slots[index] = typeof value === 'function' ? value() : value
      return [slots[index], next => { slots[index] = typeof next === 'function' ? next(slots[index]) : next }]
    },
  }
  function render(component, props = {}) {
    cursor = 0
    const nodes = [], text = []
    function visit(el) {
      if (typeof el === 'string') text.push(el)
      if (!el?.type) return
      if (typeof el.type === 'function') return visit(el.type(el.props))
      nodes.push(el.props)
      el.props.children.forEach(visit)
    }
    visit(component({ t:key => key, ...props }))
    return { nodes, text, button:label => nodes.find(p => p['aria-label'] === label && p.onClick) }
  }
  return { MaterialDetail, MaterialEditor, Materials, render, reset:() => { slots = [] } }
}

test('详情与资料库独立呈现说明，保留原字段和安全链接，切换历史不会泄漏当前说明或显示编辑入口', async context => {
  const { MaterialDetail, MaterialEditor, Materials, render:draw, reset } = await materialUI(context)
  const original = {id:'r', version:1, title:'原题', text:'原文', manual:true, url:'https://example.com/#原件',
    values:{ reference:'http://example.org/a?b=1', broken:'https://u:pw@example.com/', text:'https://example.net/' }}
  const old = { ...original, version:2, explanation:'旧说明' }
  const record = { ...original, version:3, text:'最新摘录', explanation:'新说明', explanationStale:true, history:[original, old] }
  const project = { id:'p', records:[record], fields:['reference','broken','text'].map(id => ({id,name:id,type:id === 'text' ? 'text' : 'url'})) }
  const render = (component, props) => draw(component, { project, record, ...props })
  const current = render(MaterialDetail)
  for (const value of ['原题','最新摘录','新说明','待更新','Agent 整理','新增资料说明','更新资料说明',original.values.broken,original.values.text]) {
    assert.ok(current.text.includes(value),value)
  }
  assert.ok(current.button('快速编辑 · 正文'))
  for (const verb of ['快速编辑','选中','仅引用']) assert.equal(current.button(`${verb} · 资料说明`),undefined)
  const links = current.nodes.filter(p => p.href)
  assert.deepEqual(links.map(p => p.href), [original.url, original.values.reference])
  assert.ok(links.every(p => p.target === '_blank' && p.rel === 'noopener noreferrer' && p.children.includes(p.href)))
  current.nodes.find(p => p.onClick && p.key === 1).onClick()
  const history = render(MaterialDetail)
  assert.ok(history.text.includes('旧说明') && history.text.includes('原文'))
  assert.equal(history.text.includes('新说明') || history.text.includes('待更新'),false)
  history.nodes.find(p => p.onClick && p.key === 0).onClick()
  assert.equal(render(MaterialDetail).nodes.some(p => p.className === 'om-explanation'),false)
  reset()
  assert.equal(render(MaterialEditor).nodes.some(p => p.name === 'explanation' || p.name === 'explanationStale'),false)
  for (const view of ['list','grid','table']) {
    reset()
    const library = render(Materials,{view:{library:{view, filter:{query:'新说明'}}}})
    assert.ok(library.text.includes('新说明') && library.text.includes('待更新') && library.text.includes('最新摘录'))
    assert.equal(library.nodes.find(p => p.className === 'om-excerpt').onDoubleClick,undefined)
  }
})

test('按完整排序结果跨页 Shift 连选，框选只命中重叠条目，跨实例引用与写入去重分开', () => {
  const records = Array.from({length:44}, (_,i) => ({ id:`r${i}`, version:2, updated:i }))
  const p = { id:'project', records }
  const range = materialRange(filterMaterials(records),'r1','r40')
  assert.equal(range.length, 40)
  assert.equal(range.at(0).id, 'r40')
  assert.equal(range.at(-1).id, 'r1')
  assert.deepEqual(materialRange(records, 'missing', 'r3'), [records[3]])
  const list = records.map(({ id },i) => ({ dataset:{materialId:id}, getBoundingClientRect:() => ({left:0,right:200,top:i*10,bottom:i*10+10}) }))
  assert.deepEqual(boxHits(list,{ left:140,right:250,top:10,bottom:25 }), ['r1','r2'])
  const ref = materialRef(p,records[1])
  const selected = selectReferences(p, [ref], [{...ref,widgetId:'w',nodeId:'path'},materialRef(p,records[2])], {append:true})
  assert.equal(selected.length, 3)
  assert.deepEqual(recordIds(selected), ['r1','r2'])
  assert.equal(recordMime,'application/x-observatory-records')
  assert.deepEqual(materialRef(p,records[0],'text',{start:0,end:3}),
    {project:'project', widgetId:'library', recordId:'r0', version:2, field:'text', start:0, end:3})
  assert.deepEqual(detailRef(p,records[0],{widgetId:'timeline',recordId:'r0',nodeId:'n1',side:true,field:'title',start:0,end:2}),
    {project:'project',widgetId:'timeline',recordId:'r0',version:2,nodeId:'n1',side:true})
})

test('定位历史按资料编号和版本，版本失效不回落到当前内容', () => {
  const r = {id:'r',version:3,history:[{id:'r',version:1}]}
  assert.equal(materialTarget(r,{recordId:'r',version:1}), r.history[0])
  assert.equal(materialTarget(r,{recordId:'r',version:2}), null)
  assert.equal(materialTarget(r,{recordId:'other',version:3}), null)
  assert.equal(materialTarget(r,{recordId:'r',version:3}), r)
  assert.deepEqual(patchField('r','values.price',0), {id:'r',values:{price:0}})
  assert.equal(fieldValue(patchField('r','values.test',false),'values.test'),false)
  assert.equal(fieldValue(patchField('r','values.test',''),'values.test'),null)
  assert.deepEqual(splitTags('首选, 次选、 首选， 实拍'), ['首选','次选','实拍'])
})

test('跨视图全选、追加和框选保留片段与节点的精确引用，批量写入按资料去重', () => {
  const rows = Array.from({length:55}, (_,i) => ({id:`r${i}`, version:4, updated:i}))
  const [a,b,c] = rows, project = {id:'p',records:rows}, records = new Map(rows.map(row => [row.id,row]))
  const partial = materialRef(project,a,'text',{start:1,end:20})
  const path = {...materialRef(project,a),widgetId:'route',nodeId:'n',side:true}
  const exact = [partial,path,{...materialRef(project,b),widgetId:'cards'}]
  const refs = [...exact,{...partial,project:'q'}, {...partial,recordId:'missing'}]
  const first = materialSelection(project,records,refs,rows,40)
  assert.deepEqual(first.active,exact)
  assert.deepEqual(first.ids,['r0','r1'])
  assert.deepEqual([...first.selected],['r0','r1'])
  assert.deepEqual([...first.whole],[])
  const all = selectReferences(project,[],chooseMaterials(project,first.active,rows,true))
  assert.equal(all.length,56)
  assert.deepEqual(all.slice(0,3),exact)
  assert.equal(all.filter(ref => ref.recordId === 'r0').length,2)
  const picked = materialSelection(project,records,all,rows,40)
  assert.equal(picked.whole.size,53)
  assert.equal(picked.collapsed,15)
  assert.equal(picked.outside,0)
  assert.deepEqual(chooseMaterials(project,all,[c,a,c],false),[partial,path,materialRef(project,c)])
  assert.deepEqual(chooseMaterials(project,all,[],false),[])
  assert.deepEqual(chooseMaterials(project,all,[a,b,c],true),all)
})

test('排序、加载更多和筛选后，对未显示的已选项单独计数，回收站与资料库互不串选', () => {
  const rows = Array.from({length:86}, (_,i) => ({id:`r${i}`,title:`A${i}`,updated:i,star:i%2===0}))
  const project = {id:'p', records:rows}, map = new Map(rows.map(r => [r.id,r]))
  const refs = [0,1,2,3,84].map(i => materialRef(project,rows[i]))
  const initial = materialList(false,{filter:{star:true},sort:{by:'title',desc:false},limit:80})
  const matches = filterMaterials(rows,initial.filter,initial.sort)
  const scope = materialSelection(project,map,refs,matches,40)
  assert.deepEqual([scope.outside,scope.collapsed],[2,1])
  const question = materialPrompt(null,{deleting:scope.ids,hidden:scope.outside+scope.collapsed})
  assert.deepEqual(question,{kind:'delete',ids:['r0','r1','r2','r3','r84'],discard:false,hidden:3})
  assert.deepEqual(scope.active.filter(r=>scope.matching.has(r.recordId)),[refs[0],refs[2],refs[4]])
  const expanded = materialSelection(project,map,refs,matches,initial.limit)
  assert.deepEqual([expanded.outside,expanded.collapsed],[2,0])
  const empty = materialSelection(project,map,refs,filterMaterials(rows,{query:'无结果'}),40)
  assert.deepEqual([empty.outside,empty.collapsed,empty.matching.size],[5,0,0])
  const trash = materialSelection(project,map,refs,matches,40,['r1','r2','r2','removed'])
  assert.deepEqual(trash.ids,['r1','r2'])
  assert.equal(trash.outside,1)
  assert.deepEqual(trash.active,[])
  assert.deepEqual(materialList(true),{filter:{},sort:{by:'deletedAt',desc:true},limit:40})
  assert.deepEqual(materialList(false,initial),initial)
  assert.deepEqual(materialList(false),{filter:{},sort:{by:'updated',desc:true},limit:40})
})

test('新字段名称和类型单独修改均标记草稿，取消可从原字段恢复', () => {
  const source = {id:'p',name:'价格',type:'number'}
  const draft = fieldDraft(source)
  assert.equal(fieldChanged(draft,source),false)
  assert.equal(fieldChanged({...draft,name:'价格（含税）'},source),true)
  assert.equal(fieldChanged({...draft,type:'text'},source),true)
  assert.equal(fieldChanged(draft,{...source,name:'新价格'}),true)
  assert.equal(fieldChanged(draft,undefined),true)
  assert.deepEqual(fieldDraft(source),source)
  assert.equal(fieldChanged(fieldDraft(),null),false)
  assert.equal(fieldChanged({...fieldDraft(),type:'date'}),true)
})

test('快速编辑跨行、字段、历史和回收站切换需要确认，取消离开时保留初始值与输入', () => {
  const record = { id:'A', title:'旧标题', values:{ price:0, available:false }, tags:['好看','棕色'] }
  const draft = beginQuickEdit(record,'title')
  assert.equal(draftStatus(draft,record).dirty, false)
  assert.equal(materialPrompt(draft), null)
  draft.value = '未提交标题'
  const copy = structuredClone(draft)
  assert.equal(materialPrompt(draft,{next:beginQuickEdit(record,'title')}).kind,'keep')
  assert.equal(materialPrompt(draft,{next:beginQuickEdit(record,'tags')}).kind,'discard')
  assert.equal(materialPrompt(draft,{next:beginQuickEdit({...record,id:'B'},'title')}).kind,'discard')
  assert.equal(materialPrompt(draft).kind,'discard')
  assert.deepEqual(draft,copy)
  assert.equal(draftStatus(draft,record).dirty,true)
  draft.value = draft.initial
  assert.equal(materialPrompt(draft),null)
  assert.equal(beginQuickEdit(record,'tags').value,'好看, 棕色')
  assert.equal(beginQuickEdit(record,'values.price').value,'0')
  assert.equal(beginQuickEdit(record,'values.available').value,'false')
})

test('筛选与刷新不改变快编草稿，原字段变更需对照，已删除的原资料不能保存', () => {
  const record = {id:'A',title:'旧标题',text:'旧正文'}
  const draft = {...beginQuickEdit(record,'text'),value:'新正文'}
  assert.deepEqual(filterMaterials([record],{ query:'其它' }),[])
  assert.equal(draftStatus(draft,{...record,title:'新标题'}).changed,false)
  const changed = draftStatus(draft,{...record,text:'并发修改'})
  assert.deepEqual(changed,{dirty:true,changed:true,missing:false,latest:'并发修改'})
  assert.equal(draftStatus({...draft,base:changed.latest},{...record,text:'并发修改'}).changed,false)
  for (const removed of [undefined, {...record,id:'B'}, {...record,deletedAt:0}]) assert.equal(draftStatus(draft,removed).missing,true)
  assert.equal(draft.value,'新正文')
})

test('列表、批量和详情删除统一先确认，确认列表固定且仅提示相关资料的未保存草稿', () => {
  const draft = {...beginQuickEdit({id:'A',title:'旧标题'},'title'),value:'未保存'}
  assert.deepEqual(materialPrompt(null,{deleting:['B']}),{kind:'delete',ids:['B'],discard:false})
  assert.deepEqual(materialPrompt(draft,{deleting:['B']}),{kind:'delete',ids:['B'],discard:false})
  const ids = ['A','B'], prompt = materialPrompt(draft,{deleting:ids})
  ids.push('C')
  assert.deepEqual(prompt,{kind:'delete',ids:['A','B'],discard:true})
  assert.equal(draft.value,'未保存')
})

test('CSV、制表符粘贴和 JSON 保留引号、换行、空单元格和数据类型', () => {
  const table = [['编号','名称','备注'], ['0123','A,B','他说"好"\r\n另起一行'], ['', '=SUM(1,2)', '']]
  assert.deepEqual(parseTable('\uFEFF编号,名称,备注\r\n0123,"A,B","他说""好""\r\n另起一行"\r\n,"=SUM(1,2)",\r\n'), table)
  assert.deepEqual(parseTable(tableText(table)),table)
  assert.deepEqual(parseTable('a\tb\tc\n0\t\tfoo\n'), [['a','b','c'], ['0','','foo']])
  const quoted = [['a\tb','c'], ['']]
  assert.deepEqual(parseTable(tableText(quoted)), quoted)
  assert.throws(() => parseTable('a,"b'),/引号/)
  assert.throws(() => parseTable(''),/表格/)
  assert.throws(() => parseTable('x,'.repeat(256)),/容量/)
  assert.deepEqual(parseData('[{"value":false},0]'), [{value:false},0])
  for (const value of ['null','"a"','[','123']) assert.throws(() => parseData(value),/JSON/)
})

test('粘贴和文件导入的 TSV 跳过单列标题，识别引号内换行后的分隔符，不拆分金额', async () => {
  const rows = [
    ['年度汇总\r\n编号\t金额\r\n001\t1,200\r\n', [['年度汇总'], ['编号','金额'], ['001','1,200']]],
    ['"年度\n""汇总"""\t金额\n002\t2,500', [['年度\n"汇总"','金额'], ['002','2,500']]],
  ]
  for (const [input, expected] of rows) {
    assert.deepEqual(parseTable(input),expected)
    const {value,source} = await prepareMaterialFile(new File([input],'报表.TSV'),'table')
    assert.equal(source.rows,expected.length)
    assert.equal(source.columns,2)
    assert.deepEqual(parseTable(value),expected)
    assert.deepEqual(parseTable(tableText(expected)),expected)
  }
  const oneColumn = await prepareMaterialFile(new File(['金额\n1,200\n2,500'],'金额.tsv'),'table')
  assert.equal(oneColumn.source.columns,1)
  assert.deepEqual(parseTable(oneColumn.value),[['金额'],['1,200'],['2,500']])
  const csv = await prepareMaterialFile(new File(['编号,备注\t说明\n001,样例'],'报表.CSV'),'table')
  assert.deepEqual(parseTable(csv.value),[['编号','备注\t说明'],['001','样例']])
  assert.deepEqual(parseTable('"字段\t名\n第二行",值\n001,2'),[['字段\t名\n第二行','值'],['001','2']])
})

test('粘贴及文件导入在 JSON 传输前拒绝不安全整数和溢出，保留数字字符串、普通小数和边界值', async () => {
  for (const [number,reason] of [['1744985738373283841',/整数/],['-9007199254740993',/整数/],['1e400',/数值/],['-1e400',/数值/]]) {
    const text = `{"rows":[{"id":${number}}]}`
    const specific = error => reason.test(error.message) && /字符串/.test(error.message) && !!materialsEnglish[error.message]
    assert.throws(() => parseData(text),specific)
    await assert.rejects(prepareMaterialFile(new File([text],'编号.json'),'data'),specific)
  }
  const valid = '[9007199254740991,-9007199254740991,1.25,1e-8,"1744985738373283841","1e400",null,false]'
  const {value} = await prepareMaterialFile(new File([valid],'编号.json'),'data')
  assert.deepEqual(parseData(value),[Number.MAX_SAFE_INTEGER,Number.MIN_SAFE_INTEGER,1.25,1e-8,'1744985738373283841','1e400',null,false])
})

test('资料编辑器保存使用原文件分隔符，重新粘贴后重新判断；有损 JSON 不会发起保存', async context => {
  const {MaterialEditor, render, reset} = await materialUI(context)
  const formData = globalThis.FormData
  context.after(() => { globalThis.FormData = formData })
  globalThis.FormData = class { get() { return '' } }
  const sent = [], act = async payload => { sent.push(payload.item) }
  const draw = record => render(MaterialEditor,{project:{fields:[]},act,record})
  const change = (name,value) => draw().nodes.find(n => n.name === name).onChange({target:{value}})
  const submit = async record => {
    draw(record).nodes.find(n => n.onSubmit).onSubmit({preventDefault(){},currentTarget:{}})
    await Promise.resolve()
  }
  change('type','table')
  const upload = new File(['金额\n1,200'],'金额.tsv')
  await draw().nodes.find(n => n.type === 'file').onChange({currentTarget:{files:[upload]}})
  const contents = draw().nodes.find(n => n.name === 'table').value
  change('table',contents.replace('金额','票价'))
  await submit()
  assert.deepEqual(sent[0].table,[['票价'],['1,200']])
  change('table','编号,金额\n002,200')
  await submit()
  assert.deepEqual(sent[1].table,[['编号','金额'],['002','200']])
  reset()
  change('type','data')
  change('data','{"id":9007199254740993}')
  await submit()
  assert.equal(sent.length,2)
  assert.ok(draw().text.some(s => s.includes('整数超出安全范围')))
  change('data','{"id":"9007199254740993"}')
  await submit()
  assert.deepEqual(sent[2].data,{id:'9007199254740993'})
  reset()
  await submit({id:'legacy',type:'data',data:{id:2 ** 53}})
  assert.equal(sent[3].id,'legacy')
  assert.ok(!Object.hasOwn(sent[3],'data'))
})

test('文件从用户选取的 File 对象读取，独立检查文件大小与整个 POST 的 UTF-8 字节数', async () => {
  const doc = await fileContent(new File(['# 资料'],'原件.md'),'document')
  assert.deepEqual(doc, {name:'原件.md',mime:'text/markdown',data:Buffer.from('# 资料').toString('base64')})
  assert.equal(await fileContent(new File(['x\ny'],'笔记.txt'),'text'),'x\ny')
  const img = await fileContent(new File([Uint8Array.from([255,216,255])],'A.JPG'),'image')
  assert.equal(img,'data:image/jpeg;base64,/9j/')
  await assert.rejects(fileContent(new File(['<svg/>'],'bad.svg'),'image'),/不支持/)
  await assert.rejects(fileContent(new File([new Uint8Array(1500001)],'big.pdf'),'document'),/1.5 MB/)
  assert.doesNotThrow(() => checkPayload({file:doc}))
  assert.throws(() => checkPayload({text:'中'.repeat(700000)}),/2 MB/)
})

test('本地导入成功后给出文件名、字节数与实际表格行列数，失败或取消不会覆盖草稿', async () => {
  const csv = new File(['编号,值\n0001,"第1行\n第2行"\n2,,extra\n'],'表.csv')
  const table = await prepareMaterialFile(csv,'table')
  assert.deepEqual(table.source,{name:'表.csv',bytes:csv.size,rows:3,columns:3})
  assert.equal(table.value,await csv.text())
  const current = '未保存的输入'
  assert.equal(importWouldReplace(current,table.value),true)
  assert.equal(importWouldReplace('',table.value),false)
  assert.equal(importWouldReplace(table.value,table.value),false)
  const file = await prepareMaterialFile(new File(['A'],'原件.md'),'document')
  assert.deepEqual(file.source,{name:'原件.md',bytes:1})
  assert.deepEqual(file.value,{name:'原件.md',mime:'text/markdown',data:'QQ=='})
  assert.equal(importWouldReplace(file.value,{...file.value}),false)
  assert.equal(importWouldReplace(file.value,{...file.value,data:'Qg=='}),true)
  assert.equal(importWouldReplace(file.value,{...file.value,name:'副本.md'}),true)
  await assert.rejects(prepareMaterialFile(new File(['bad,"'],'坏.csv'),'table'),/引号/)
  await assert.rejects(prepareMaterialFile(new File(['{'],'坏.json'),'data'),/JSON/)
  assert.deepEqual(excludedContent('table',{file:file.value,table:table.value,data:'{}'}),['document','data'])
  assert.deepEqual(excludedContent('text',{file:file.value,table:table.value,data:''}),['document','table'])
  assert.deepEqual(excludedContent('document',{file:file.value,table:'',data:''}),[])
})

test('资料库新增的范围提示、危险操作、导入状态和字段冲突均有英文词条', () => {
  for (const key of ['匹配','筛选范围外仍选中','尚未展开','仅保留匹配项','其中有','条资料未显示在当前列表中。',
    '取消这条资料的全部选择','已在其他位置选中资料或片段。点击可取消这条资料的全部选择。','字段已添加','字段已更新',
    '字段已更新，请复制草稿后重新选择字段。','已读取','当前文件','行','列','文件读取失败，请重新选择。',
    '替换现有内容？','替换内容','读取新文件将替换这里的内容。取消可保留原内容。','有些内容不会保存','仍要保存',
    '当前资料类型不会保存上面的内容。继续编辑可切回原类型。','恢复这个版本？','这份内容将成为最新版本。当前内容会保留在版本历史中。']) {
    assert.ok(materialsEnglish[key],key)
  }
})

test('资料库 JSX 可解析，CSS 仅作用于 .obv 并沿用主题颜色', async () => {
  const read = name => readFile(new URL(`../ui/${name}`, import.meta.url),'utf8')
  const jsx = await transform(await read('materials.jsx'), { loader:'jsx', target:'es2022' })
  assert.deepEqual(jsx.warnings, [])
  const css = await read('materials.css')
  const result = await transform(css, { loader:'css', target:'es2022' })
  assert.deepEqual(result.warnings, [])
  assert.doesNotMatch(css, /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?)\(|:root\b|\b(?:html|body)\s*\{/i)
  for (const rule of result.code.matchAll(/^([^@{}\s].*?)\s*\{/gm)) assert.match(rule[1], /^\.obv\b/)
})
