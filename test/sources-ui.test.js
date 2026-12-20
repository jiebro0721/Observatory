import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { runInNewContext } from 'node:vm'
import { build, transform } from 'esbuild'
import { sourceKey, builtinSources } from '../server/source-list.js'
import { normalizeSourcePolicy, normalizeSources, sourcesChanged } from '../server/sources.js'
import { canMerge, changesBetween, runSummary } from '../ui/view-state.js'
import { sourceEnglish } from '../ui/source-english.js'
import { sourceCatalogEnglish } from '../ui/source-catalog-english.js'
import {
  editSource, entryProblem, replaceSource, runSources, sourceChanges, sourceNames,
  sourceOverview, sourcePayload, sourcePreview, sourceSnapshot, sourceText, toggleSources,
} from '../ui/source-model.js'

const read=name=>readFile(new URL(`../ui/${name}`,import.meta.url),'utf8')
const guide='https://example.org/guide/'
const library={revision:7,sources:[{url:guide,description:'手册'}]}
const project={id:'p',revision:5}
const rowFor=(state,url)=>state.rows.find(row=>sourceKey(row.url)===sourceKey(url))
const actions=(base,layer,changes={})=>sourceChanges({base,current:base,layer,overview:sourcePreview(base,layer),...changes})

test('加载信源界面不依赖浏览器 URL 全局变量，不读写宿主或 DOM',async()=>{
  const {outputFiles,warnings}=await build({entryPoints:[fileURLToPath(new URL('../ui/sources.jsx',import.meta.url))],
    bundle:true,write:false,format:'cjs',platform:'browser',target:'es2022'})
  assert.deepEqual(warnings,[])
  const module={exports:{}}
  runInNewContext(outputFiles[0].text,{module})
  assert.equal(typeof module.exports.Sources,'function')
  assert.equal(typeof module.exports.SourceStatus,'function')
})

test('信源只填网址即可直接保存；只提交当前层原始字段，改网址会重新推导名称',()=>{
  const base=sourceSnapshot({revision:1})
  const layer=base.global,editor=editSource(base,layer)
  assert.equal(actions(base,layer,{editor}).modified,false)
  editor.item.url=guide
  const state=actions(base,layer,{editor})
  assert.equal(state.canSave,true)
  assert.equal(state.preview.enabled[0].name,'example.org')
  const payload=sourcePayload({},null,state.next)
  assert.deepEqual(payload,{action:'sources.save',sources:[{url:guide,name:'',description:'',enabled:true}]})
  assert.deepEqual(normalizeSources(payload.sources),payload.sources)
  assert.deepEqual(layer.entries,[])
  const loaded=sourceSnapshot({sources:payload.sources})
  const edit=editSource(loaded,loaded.global,sourcePreview(loaded).enabled[0])
  assert.equal(edit.fixed,false)
  assert.equal(edit.item.name,'')
  edit.item={...edit.item,url:'https://example.net/docs'}
  const changed=actions(loaded,loaded.global,{editor:edit})
  assert.deepEqual(changed.preview.enabled.map(row=>row.name),['example.net'])
  const deleted=replaceSource(changed.next,changed.preview.enabled[0],null)
  assert.equal(sourcePreview(loaded,deleted).enabled.length,0)
})

test('全局默认与工程覆盖按网址识别，取消继承仍可逐条启用和恢复，保存不改变渠道限制',()=>{
  const base=sourceSnapshot(library,project),parent=sourcePreview(base)
  const guideRow=rowFor(parent,guide)
  assert.equal(guideRow.scope,'global')
  assert.equal(parent.enabled.length,1)
  assert.ok(parent.rows.filter(r=>r.scope==='builtin').every(row=>!row.enabled))
  assert.equal(editSource(base,base.local,guideRow).fixed,true)
  const disabled=toggleSources(base,base.local,[guideRow],false)
  assert.equal(disabled.entries.length,1)
  assert.equal(disabled.entries[0].name,'')
  assert.equal(rowFor(sourcePreview(base,disabled),guide).base,'global')
  assert.equal(sourcePreview(base,disabled).enabled.length,0)
  const restored=replaceSource(disabled,guideRow,null)
  assert.deepEqual(restored,base.local)
  assert.equal(sourcePreview(base,restored).enabled.length,1)
  const isolated={...restored,inherit:false}
  const off=sourcePreview(base,isolated)
  assert.equal(off.enabled.length,0)
  const own=toggleSources(base,isolated,[rowFor(off,guide)],true)
  const payload=sourcePayload(library,project,own)
  assert.deepEqual(payload,{action:'settings',libraryRevision:7,sourcePolicy:{inherit:false,mode:'prefer',entries:[{url:guide,name:'',description:'手册',enabled:true}]}})
  assert.deepEqual(normalizeSourcePolicy(payload.sourcePolicy,library),payload.sourcePolicy)
  assert.equal(sourcePreview(base,replaceSource(own,guideRow,null)).enabled.length,0)
  assert.equal(sourcePreview(base).enabled[0].enabled,true)
})

test('只收指定信源：空集和仅二维码均不可保存；已核实文章直链可加入，不能用名称替代地址',()=>{
  const base=sourceSnapshot({},project),rows=sourcePreview(base).rows
  const qr=rows.find(item=>item.referenceOnly)
  assert.equal(qr.url,'https://www.deepseek.com/images/qr-wechat.png')
  const only={...base.local,mode:'only'}
  assert.equal(actions(base,only).canSave,false)
  const withQr=toggleSources(base,only,[qr],true)
  const invalid=actions(base,withQr)
  assert.equal(invalid.canSave,false)
  assert.equal(invalid.preview.enabled.length,1)
  assert.equal(invalid.preview.eligible,0)
  assert.match(invalid.preview.problem,/微信文章直链/)
  const article={url:'https://mp.weixin.qq.com/s/example-article',name:qr.name}
  const combined=replaceSource(withQr,null,article)
  const valid=actions(base,combined)
  assert.equal(valid.canSave,true)
  assert.equal(valid.preview.eligible,1)
  assert.equal(valid.preview.enabled.length,2)
  assert.equal(sourcePayload({},project,combined).sourcePolicy.entries.some(entry=>'referenceOnly' in entry||'scope' in entry),false)
})

test('批量只修改筛选所示且状态不同的行，限额不足时不产生部分更改',()=>{
  const base=sourceSnapshot(library,project),all=sourcePreview(base)
  const picked=all.rows.slice(0,3)
  const on=toggleSources(base,base.local,picked,true)
  assert.equal(on.entries.length,2)
  assert.equal(sourcePreview(base,on).enabled.length,3)
  assert.strictEqual(toggleSources(base,on,sourcePreview(base,on).enabled,true),on)
  const off=toggleSources(base,on,sourcePreview(base,on).enabled,false)
  assert.equal(off.entries.length,3)
  assert.equal(sourcePreview(base,off).enabled.length,0)
  const nearlyFull={...base.local,entries:Array.from({length:39},(_,i)=>({url:`https://example.net/${i}`}))}
  assert.equal(toggleSources(base,nearlyFull,picked,true),null)
  assert.equal(nearlyFull.entries.length,39)
})

test('重复、非网页地址和未完成编辑不能被忽略，也不能静默提交旧草稿',()=>{
  const base=sourceSnapshot(library,project),layer=base.local,rows=sourcePreview(base).rows
  for(const url of ['https://EXAMPLE.org/guide',guide+'?utm_source=mail','https://github.com/?utm_source=mail',
    'javascript:void(0)','file:///demo','not a URL','https://example.org/'+'x'.repeat(2048)]){
    assert.ok(entryProblem({url},null,rows))
  }
  assert.equal(entryProblem({url:guide},rows[0],rows),'')
  assert.equal(entryProblem({url:guide+'?q=1'},null,rows),'')
  const draft={...layer,inherit:false}
  const pending=editSource(base,draft)
  assert.equal(actions(base,draft,{editor:pending}).canSave,false)
  for(const flags of [{readOnly:true},{busy:true},{current:sourceSnapshot({},project)},{current:sourceSnapshot(library,{...project,sourcePolicy:draft})}]){
    const state=actions(base,draft,flags)
    assert.equal(state.modified,true)
    assert.equal(state.canSave,false)
    assert.equal(state.next.inherit,false)
  }
  const unrelated=sourceSnapshot({...library,revision:11},{...project,revision:10,title:'新名称'})
  assert.equal(actions(base,draft,{current:unrelated}).canSave,true)
  const payload=sourcePayload(library,project,draft)
  const latest={...project,sourcePolicy:{...layer,mode:'only'}}
  assert.deepEqual(changesBetween(project,latest,payload),['sourcePolicy'])
  assert.equal(canMerge(project,latest,payload),false)
  assert.equal(canMerge(project,{...project,archived:true},payload),false)
  assert.equal(canMerge(project,{...project,title:'新名称'},payload),true)
  assert.equal(canMerge(project,latest,{action:'settings',title:'新名称'}),true)
})

test('手动来源只建议有效名称，保留用户文案；运行中和已压缩历史均使用当轮统计',()=>{
  const sources=[{url:guide,name:'说明'},{url:'https://example.net/',name:'说明'},{url:'https://example.org/old',enabled:false,name:'旧版'}]
  assert.deepEqual(sourceNames({sources},project),['说明'])
  assert.deepEqual(sourceNames({sources},{...project,sourcePolicy:{inherit:false}}),[])
  const translate=key=>sourceCatalogEnglish[key]??'translated'
  assert.equal(sourceText(sourceOverview({sources},project).enabled[0],'name',translate),'说明')
  const qr=builtinSources.find(item=>item.referenceOnly)
  assert.equal(sourceText(qr,'name',translate),'Official DeepSeek WeChat account')
  assert.equal(sourceText({...qr,name:'标题'},'name',translate),'标题')
  assert.equal(sourceText({...qr,url:guide},'description',translate),qr.description)
  const run={sourcePolicy:{mode:'only',entries:[{url:guide},qr]},outOfScope:3}
  assert.match(runSources(run,key=>key),/只收指定信源.*2.*拦截 3/)
  assert.match(runSources({...run,sourcePolicy:{mode:'prefer',count:0}},key=>key),/优先参考.*0.*拦截 3/)
  assert.match(runSources({budget:{}},key=>key),/优先参考.*0.*拦截 0/)
  assert.equal(runSources({},key=>key),'')
})

test('排队信源变更的系统提示可翻译，同文普通摘要保持原样',()=>{
  const t=key=>sourceCatalogEnglish[key]
  const run={status:'failed',summary:sourcesChanged}
  assert.match(runSummary({...run,systemSummary:true},t),/Sources changed/)
  assert.equal(runSummary(run,t),sourcesChanged)
})

test('信源视图支持窄栏与中英文，复用现有主题、模态框和保存保护',async()=>{
  const [jsx,model,css]=await Promise.all(['sources.jsx','source-model.js','sources.css'].map(read))
  for(const [text,loader] of [[jsx,'jsx'],[css,'css']])assert.deepEqual((await transform(text,{loader,target:'es2022'})).warnings,[])
  assert.doesNotMatch(css,/#[\da-f]{3,8}\b|\b(?:rgba?|hsla?)\(|:root\b/i)
  assert.match(css,/@container obs/)
  assert.match(jsx,/data-modified=\{modified\} aria-busy=\{busy\}/)
  assert.match(jsx,/approved&&recordLink\(row\.url\)/)
  const hint='选定信源仅供参考，不限制 web_search 和 web_fetch，AI 仍可查找、访问和收录其他公开来源。'
  assert.ok(jsx.includes(hint))
  assert.match(jsx,/默认模式（优先参考）：.*t\(preferHint\)/)
  assert.match(jsx,/layer\.mode==='only'.*:preferHint/)
  assert.match(sourceEnglish[hint],/do not restrict web_search or web_fetch.*other public sources/)
  const shared=new Set(['内置','选填','已启用','取消','说明','未保存','保存中…','确认删除','已归档','只读预览'])
  for(const [,label] of (jsx+model).matchAll(/'([^'\n]*\p{Script=Han}[^'\n]*)'/gu)){
    if(!shared.has(label))assert.match(sourceEnglish[label],/[a-z]/i,label)
  }
  for(const item of builtinSources)for(const value of [item.name,item.description]){
    if(/\p{Script=Han}/u.test(value))assert.match(sourceCatalogEnglish[value],/[a-z]/i,value)
  }
})
