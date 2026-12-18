import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {transform} from 'esbuild'

const read=name=>readFile(new URL(`../${name}`,import.meta.url),'utf8')

test('DSH 插件清单与客户端实际依赖、语言包、宿主入口和锁文件一致',async()=>{
  const manifest=JSON.parse(await read('package.json'))
  const lock=JSON.parse(await read('package-lock.json'))
  assert.equal(manifest.version,lock.packages[''].version)
  assert.equal(manifest.version,lock.version)
  assert.ok(manifest.engines.dsh)
  const adapter=await read('ui/host.jsx')
  const modules=[...adapter.matchAll(/'(@deepseek-ai\/dsh-[a-z-]+)'/g)].map(m=>m[1])
  assert.deepEqual(manifest.dsh.client.inject,modules)
  assert.ok((await read(manifest.dsh.bundle.patch)).includes(manifest.name))
  for(const lang of ['zh','en']){
    const {meta}=JSON.parse(await read(`locale/${lang}.json`))
    assert.ok(meta.title && meta.description)
  }
  const host=await import(`../${manifest.exports['.']}`)
  assert.equal(typeof host.apply,'function')
  const client=await read(manifest.exports['./client'])
  assert.ok(client.includes(`window.__ModuleLoader__.load({id:${JSON.stringify(manifest.name)}`))
  for(const id of ['sidebar.panellist','sidebar.right.pane.tab','conversation.session.header.utilities','/observatory/project']){
    assert.ok(client.includes(id),`Missing client integration ${id}`)
  }
  assert.doesNotMatch(client,/require\(["']@deepseek-ai\//)
})

test('工作台不再打包旧专题界面、旧工具、定时检查和首页插图',async()=>{
  const host=await read('index.js'),client=await read('client.js')
  assert.doesNotMatch(host,/topics\.sqlite|openObservatory|createIntelligence|registerTool\(|\/observatory\/action|ctx\.timer/)
  assert.doesNotMatch(client,/旧专题|Legacy topics|\/observatory\/action|ob-sky|wakeLegacy|LegacyBoard|legacyLayout|下载旧布局|旧侧栏改动|旧预设|\/ob layout\b/)
  for(const label of ['手动创建','个人库','数据与备份','查看已归档工程','你想持续关注什么？'])assert.ok(client.includes(label))
})

test('新版工作台样式局部生效，颜色取自主题，画布以自身宽度决定列数',async()=>{
  for(const file of ['workbench','canvas','studio','forms','transfer','project','entries','free-board','note','materials','path','design']){
    const css=await read(`ui/${file}.css`)
    const result=await transform(css,{loader:'css',target:'es2022'})
    assert.deepEqual(result.warnings,[])
    assert.doesNotMatch(css,/#[\da-f]{3,8}\b|\b(?:rgba?|hsla?)\(|:root\b|(?:^|[\s,>~+])(?:html|body)\s*\{/i)
    for(const rule of result.code.matchAll(/^([^@{}\s].*?)\s*\{/gm))assert.match(rule[1],/^\.obv\b/)
  }
  const board=await read('ui/canvas.css')
  assert.match(board,/@container oc-board \(min-width: 730px\)/)
  assert.match(board,/\.oc-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\)/)
})

test('0.3 分发包含七个专用 Skill、菜单和原生引用桥，不再自动预填或常驻工程工具',async()=>{
  const manifest=JSON.parse(await read('package.json')),client=await read('client.js')
  assert.ok(manifest.files.includes('skills'))
  const {tasks,readSkill}=await import('../server/tasks.js')
  assert.deepEqual(Object.keys(tasks),['new','search','review','organize','compare','component','update'])
  for(const key of Object.keys(tasks))assert.ok(readSkill(key).length>60)
  await assert.rejects(read('skills/layout/SKILL.md'),{code:'ENOENT'})
  assert.doesNotMatch(client,/requestDraftInitialization|请结合这条|新对话会预填草稿/)
  for(const word of ['创建并编辑','创建并打开 /ob 菜单','insertQuote','自由画板','路径图','资料库','便签','设计面板预设'])assert.ok(client.includes(word),word)
})
