import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import test from 'node:test'
import {runInNewContext} from 'node:vm'
import {transform} from 'esbuild'
import {builtins,setPosition} from '../server/board-layout.js'
import {budgetMax,normalizeBudget,normalizeIncrement} from '../server/budget.js'
import {arrange} from '../server/layout.js'
import {applyMaterials} from '../server/materials.js'
import {normalizeLimits,readItem} from '../server/records.js'
import {briefStatus,taskBlock} from '../ui/view-state.js'
import {referenceProblem} from '../ui/references.js'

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

async function loadClient(){
  const manifest=JSON.parse(await read('package.json'))
  const client=await read(manifest.exports['./client'])
  const entries=[],imports=[],slots=new Map(),locales={}
  // No global React or CommonJS globals: only the loader can supply them.
  runInNewContext(client,{window:{__ModuleLoader__:{load:entry=>entries.push(entry)}},AbortController,clearTimeout})
  assert.equal(entries.length,1)
  assert.equal(entries[0].id,manifest.name)
  const plugin=entries[0].factory(id=>{
    imports.push(id)
    return {createElement:(type,props)=>({type,props}),useSyncExternalStore:(_,snapshot)=>snapshot()}
  })
  assert.deepEqual(imports,['react'])
  assert.deepEqual([...plugin.inject],['slots','locale','inputTriggers','sessions'])
  let language='en'
  plugin.apply({
    effect:install=>install(),inject(){},
    slots:{inject:(_,install)=>install(),register:(meta,render)=>slots.set(meta.name,{meta,render})},
    locale:{
      register:(_,lang,dict)=>{locales[lang]=dict},
      bind:()=>(key,params)=>locales[language][key].replace(/\{(\w+)\}/g,(token,name)=>params?.[name]??token),
    },
  })
  const main=slots.get('main').render()
  assert.equal(main.props.side,false)
  const {t}=main.type(main.props).props
  return {t,label:slots.get('sidebar.panellist').meta.label,switchTo:lang=>{language=lang}}
}

test('分发客户端通过 DSH 工厂加载宿主 React，并在没有可选服务时注册主区和语言包',async()=>{
  const {label,t,switchTo}=await loadClient()
  assert.equal(label(),'Observatory')
  assert.equal(t('阅读模式'),'Reading mode')
  switchTo('zh')
  assert.equal(t('阅读模式'),'阅读模式')
  assert.equal(label(),'观测站')
})

test('动态组件名、工程状态、任务提示与实际服务端校验错误均有英文词条',async()=>{
  const {t}=await loadClient()
  const translated=key=>{
    assert.match(key,/\p{Script=Han}/u)
    assert.match(t(key),/[a-z]/i,key)
    assert.doesNotMatch(t(key),/\p{Script=Han}/u,key)
  }
  for(const key of [
    ...Object.values(builtins),briefStatus({status:'running',task:'search'}),briefStatus({status:'failed'}),
    taskBlock('component','x',false),taskBlock('review','',true),referenceProblem({records:[]},[{recordId:'gone'}]),
    '原任务未完成或已停止，请检查工程记录。','对话状态已变化，请重新核对。','当前任务未授权此操作',
    '本次任务的范围要求相互矛盾，请改写后重新提交。本次均未执行。',
    '原任务要求不允许续搜，请明确搜索范围后重新提交搜集任务。',
    '原任务的执行实例已退出或不在当前工程库，本轮已中断，未自动重试。',
  ])translated(key)
  const check=action=>assert.throws(action,error=>{translated(error.message);return true})
  check(()=>setPosition({},{group:'invalid group'}))
  check(()=>arrange({layout:{columns:2,widgets:[]}}, {columns:2,widgets:[],sideIndependent:true},{}))
  check(()=>readItem({title:42},true))
  check(()=>normalizeBudget({tier:'missing'}))
  for(const key of Object.keys(budgetMax)){
    check(()=>normalizeBudget({tier:'custom',...budgetMax,[key]:0}))
    check(()=>normalizeIncrement({...budgetMax,[key]:-1}))
  }
})

test('仅在错误控件中翻译含参报错，保留用户字段、渠道名和任务编号原文',async()=>{
  const {t,switchTo}=await loadClient()
  const error=message=>t(message,{error:true})
  const project={fields:[{id:'n',name:'标题 · {id} $&',type:'number'}],records:[]}
  const check=(action,expected)=>assert.throws(action,({message})=>{
    assert.equal(error(message),expected)
    assert.equal(t(message),message)
    switchTo('zh')
    assert.equal(error(message),message)
    switchTo('en')
    return true
  })
  check(()=>applyMaterials(project,{action:'materials.save',item:{title:'test',values:{n:'abc'}}}),
    'Check the value of “标题 · {id} $&”.')
  check(()=>normalizeLimits({'知乎':1,zhihu:2}),'More than one limit was set for the channel “知乎”.')
  assert.match(error('工程关联保存失败，未能确认撤销。请在 DSH 自动化中检查任务 id-123'),/task id-123 in DSH Automations/)
  for(const text of ['附件 · 请检查「标题」的值','渠道 知乎 重复设置了上限！','未知错误','constructor'])assert.equal(error(text),text)
})

test('工作台不再打包旧专题界面、旧工具、定时检查和首页插图',async()=>{
  const host=await read('index.js'),client=await read('client.js')
  assert.doesNotMatch(host,/topics\.sqlite|openObservatory|createIntelligence|registerTool\(|\/observatory\/action|ctx\.timer/)
  assert.doesNotMatch(client,/旧专题|Legacy topics|\/observatory\/action|ob-sky|wakeLegacy|LegacyBoard|legacyLayout|下载旧布局|旧侧栏改动|旧预设|整理与排版|填入工程目标/)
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

test('分发包含八个任务、按需指引、菜单和原生引用桥，不再自动预填或常驻工程工具',async()=>{
  const manifest=JSON.parse(await read('package.json')),client=await read('client.js')
  assert.ok(manifest.files.includes('skills'))
  const {tasks,readSkill,guideTopics,readGuide,permissions}=await import('../server/tasks.js')
  assert.deepEqual(Object.keys(tasks),['new','search','review','organize','layout','compare','component','update'])
  for(const key of Object.keys(tasks))assert.ok(readSkill(key).length>60)
  assert.deepEqual(Object.keys(guideTopics),['evidence','collect','explain','layout','design'])
  for(const topic of Object.keys(guideTopics))assert.ok(readGuide(permissions('new',true),topic).length>60)
  for(const word of ['整理资料','排版画板','资料说明'])assert.ok(client.includes(word))
  assert.doesNotMatch(client,/requestDraftInitialization|请结合这条|新对话会预填草稿/)
  for(const word of ['创建并编辑','创建并打开 /ob 菜单','insertQuote','自由画板','路径图','资料库','便签','设计面板预设'])assert.ok(client.includes(word),word)
})
