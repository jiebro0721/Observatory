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

test('新版工作台样式局部生效，颜色取自主题，画布以自身宽度决定列数',async()=>{
  for(const file of ['workbench','canvas','studio','forms','transfer']){
    const css=await read(`ui/${file}.css`)
    const result=await transform(css,{loader:'css',target:'es2022'})
    assert.deepEqual(result.warnings,[])
    assert.doesNotMatch(css,/#[\da-f]{3,8}\b|\b(?:rgba?|hsla?)\(|:root\b|\b(?:html|body)\s*\{/i)
    for(const rule of result.code.matchAll(/^([^@{}\s].*?)\s*\{/gm))assert.match(rule[1],/^\.obv\b/)
  }
  const board=await read('ui/canvas.css')
  assert.match(board,/@container oc-board \(min-width: 730px\)/)
  assert.match(board,/\.oc-grid\s*\{[^}]*grid-template-columns:\s*minmax\(0, 1fr\)/)
})
