import assert from 'node:assert/strict'
import test from 'node:test'
import { permissions, restrictions, tasks } from '../server/tasks.js'

const blank = [
  '空白工程','空白项目','新建空白画板','空白画布','只建空白工程','只建空白','创建一个空白工程，先不要搜索',
  '先建一个空白的项目','请做成空白画板','建个空白工程','只新建一个空白','请创建一张空白画布',
  '只需要新建一个空白工程','仅建空白','建立一个空白项目','只创建空白画布','要一张空白的画板',
  '只要空白工程，不要添加组件','请使用空白画布','请先做一个空白项目','工程要求：空白画板',
  '这次要空白工程','请用空白面板','新建空白的工程即可','建一个空项目','只建一个空白画板，不做初搜',
  '工程名：日记。只建空白工程','追踪星舰；只创建一个空白工程','只建一个空白，不联网','先建空白工程，别添加卡片',
  '请按要求：“只建空白工程”','“只建空白工程”','请创建“空白工程”','创建一块空白画板',
  'blank project','only create a blank board','Create an empty project','An empty board, no web search',
  'Start with a blank canvas','A BLANK PROJECT only','Please create a blank project and do not search',
]
const notBlank = [
  '不要做成空白工程，搜集三条','别做成空白画板，先搜集几条','不用空白工程','不要空白画布','别建空白项目',
  '不想要空白工程','无需创建空白项目','不要建一个空白工程','不要创建一个空白的工程','不要只建空白工程',
  '这次不是空白画板','不能做成空白工程','请不要用空白画布','别给我创建空白项目','不要弄成空白画板',
  '别从空白画布开始','别做一个空白的工程','请不要新建空白项目','不打算创建一个空白工程','要非空白工程',
  '不要建空白工程，先联网检索','不需要新建空白画布','没要求空白画板','不是要建空白工程','不必建空白工程',
  '空白工程是什么','研究空白画布的用法','搜集空白工程模板','以「空白画板」为题','项目叫做空白工程',
  '搜索关于空白项目的资料','介绍如何创建空白工程','主题：空白工程','《空白画布》','讨论“空白工程”',
  '不要做成“空白工程”，搜集三条','不需要“空白工程”','研究空白画板，不联网','空白工程教程',
  'do not create a blank project',"don't make it an empty board",'not a blank project','No blank canvas',
  'avoid creating an empty project','research blank canvas techniques','Search for “blank project” examples',
]
const offline = [
  '不需要联网，只整理已有资料','不想联网','先别联网','不上网','请勿联网','不要联网','本次禁止联网','严禁联网',
  '先不检索','别再搜了','不必联网','不需要你联网','不希望联网','无需上网','请不要上网搜索','别进行任何检索',
  '不要主动联网','这次取消初搜','跳过初搜','不允许搜集','不用网搜','不搜','不需要再去联网','无须在线搜索',
  '离线','只离线处理','只用本地资料','只整理已有资料','先别上网，查查已有资料','禁止任何网络访问',
  '不需要搜索，直接总结','先不要联网，再整理本地资料','不使用互联网','禁止访问外网','别上网查','只检索已有资料',
  '先搜索已有资料，不需要联网','要求：“不联网”','「不联网」，只看已有内容','请“不要联网”','要求：\n不 联 网',
  '先别联网，不用搜索太多','不联网\n> 请联网搜索','禁止联网，标题为「联网搜索」','禁止联网，研究离线地图',
  'Offline','work offline','OFFLINE ONLY','no web search','never browse','no internet','no network access',
  "don't use the web",'do not fetch','Skip the initial search','Do not go online',"don't search online",'do not browse the internet',
  'no need to search','without searching','do not connect to the internet','Use only local files','Only use existing materials',
  'do not access the network','Do not use any online search','No online searches','Instructions: “do not search”',
  '请离线总结已有资料','只做离线总结','全程离线汇总','禁止调用联网工具','别调用 web_search',
  '不允许使用 web_search 或 web_fetch','请勿调用 `web_fetch`','不要联网或搜索','Do not call `web_search`',
  'Do not access external websites','Never use web_search or web_fetch',
]
const online = [
  '不用搜索太多，先收 3 条','不要搜太多','别搜过多','不必查太多，先搜三条','无需搜索很多','不要检索太久',
  '不用搜那么多','别搜超过三篇','不需要搜索太多资料','不用搜太广','不用搜得太多','不要搜索超过 3 条',
  '别搜太频繁','少搜一点，找三个来源','不用初搜太多','搜集不超过3条','只要三条','请联网，只搜三条',
  '不要离线，直接联网','不用离线','不要使用离线模式','不必离线处理','不是不联网，先查官方','不是不需要联网',
  '允许联网','不要禁止联网','不想跳过初搜','搜索离线地图','离线词典测评','离线模式的应用场景',
  '调研离线优先架构','关于离线阅读器','对比离线地图与在线地图','搜索不联网也能使用的应用','不联网也能用的词典',
  '研究不需要联网的软件','查找无需联网的工具','搜集关于离线工作的文章','解释什么叫离线模式','主题：不联网',
  '查找“不联网”的案例','帮我检索「不要联网」这四个字','标题：“不联网”，搜索三条','以“离线”为关键词',
  '“不联网”是什么意思','引用：不联网','> 不要联网\n找三篇论文','举例：`禁止联网`，请联网搜索',
  '```text\n不要搜索\n```\n请搜索三篇','查询 offline maps','search offline dictionaries','offline maps',
  'no need to search too much, collect 3',"don't search for too many sources",'do not search the web too much',
  'no more than 3 searches',"don't work offline",'not offline','research offline mode','find articles about offline learning',
  'Look up “do not browse”','Search for a program that works offline','Topic: offline','Find offline maps online',
  '查找 web_search 的使用教程','查找离线总结工具','研究离线总结软件','查找 `web_fetch` 使用教程',
]
const layoutOnly = [
  '只排版','仅排版','仅仅排版','只做排版','只需排版','仅需重排','只重排现有组件','这次只进行排版',
  '仅调整已有组件的位置','只调整现有布局','只调整尺寸','只调整画板的布局','只调整现有组件的大小',
  '只移动现有卡片','只对齐','仅重新布局','只允许排版','只用已有组件','仅使用现有组件','不新增','别新增',
  '禁止添加','不要添加任何组件','不需要新增组件','不想新增组件','不必新建组件','无需创建新组件','不能增加',
  '不允许新增','请勿再添加','不要额外新增','别再新建','不要增删组件','不新增，按主题整理已有卡片',
  '请不要增加新的表格','「只排版」','要求：“不要新增组件”','请只排版，不要添加组件','只调整已有卡片的位置',
  'layout only','Layout-only','only rearrange the widgets','Only move cards','only resize the widgets','Just adjust the layout',
  'Do not add new components','no new widgets','no new components',"don't create a new widget",'without adding anything',
  '只调整现有组件','只调现有组件','只调整已有组件','仅调整现有的组件','只改原有组件','只调整当前的卡片','only adjust existing widgets',
]
const canAdd = [
  '不要只排版','不用只排版','不要仅仅排版','并非只排版','不是只排版','不仅排版','不仅仅排版','不只排版',
  '不要只重排','不用仅调整组件的位置','别只做排版','不要只调整布局','这次不只是排版','不应只排版','无需只排版',
  '不要只移动组件','不仅仅排版，还要按主题分类展示，保留手写内容并调整位置','不要禁止新增','不是不新增',
  '不需要禁止添加','可新增组件','可以创建表格','重排，不要修改原文','不新增资料','不增加数据','不要添加标签',
  '不新增太多组件','按主题分类展示','不要改手动位置','保留手动位置，新增卡片','允许重排并新建分组',
  '“只排版”是什么意思','解释「不新增」和「只排版」','研究只排版的作用','对比只排版和整理两种策略',
  '请介绍如何只排版','> 只排版\n按主题分类','标题：不要新增','说明文本为“只排版”','讨论不要新增的含义',
  'not layout only','not only move cards','not just rearrange widgets',"don't just resize",'do not just move the cards',
  'do not add new records','Compare “layout only” to “new components”','no need to prohibit adding widgets',
  '不新增资料说明','不要新建个人组件','不要设计新组件','不新增自定义组件','不要添加新的个人组件',
  '新增表格，不要新建个人组件','no new personal widgets',"don't create a custom component",
  '只调整现有组件的资料绑定','只调整现有组件的标题',
]
const keep = [
  '不要调整任何现有组件的位置，添加表格',
  '保留手动位置','保留位置','保留手动调整的位置','请保持我的手动位置','保留现有组件的位置','保留组件原有位置',
  '保持布局','保持我手动摆放的位置','保持原有位置','保留原来的布局','保留原位置','位置不变','坐标不变',
  '布局保持不变','组件位置不要动','手动位置保持原样','不要移动','不要重排','不要排版','不需要移动组件',
  '不需要重排','不调整位置','不改手动位置','别动我手动摆放的位置','别改变原有布局','不必调整已有组件的位置',
  '请勿移动已有组件','禁止重排','无须排版','不要调整画板布局','保留手动位置，按主题增加展示','请保持手动坐标',
  '保留画板原有布局','保留位置，不再重排','已有布局不变','请不要挪动组件','要求：“保留手动位置”',
  'keep positions','keep the current positions','preserve the manual positions','preserve my layout','Keep existing positions',
  'Do not move the cards',"don't rearrange",'without moving widgets','do not change the current layout','preserve the original layout',
]
const canMove = [
  '不要保留手动位置，全部重排','不用保留手动位置，按主题排','不要保持原位置','不必保留手动位置','不用保留位置',
  '不需要保留位置','无需保持现有布局','不想保留原位置','不要保留已有组件的位置','别保持布局','不希望保留位置',
  '请别再保留手动位置','没必要保留原有位置','不允许保留原布局','不是要保留手动位置','取消保留手动位置',
  '不用保持位置不变','不要保持原有布局','不必保持坐标不变','不要固定位置','不要只排版','不要仅仅重排',
  '不需要只移动组件','重排全部','我希望移动现有组件','不要改正文，移动卡片','只保留手写内容，重排卡片',
  '不要新增，重排已有组件','保持内容不变，重排位置','不要禁止移动','不是不要重排','保留原件且移动卡片',
  '比较保留手动位置与重排','说明“保留位置”','研究如何保持布局','引用：不要重排','标题：保留手动位置',
  'do not keep manual positions',"don't preserve the current layout",'no need to preserve positions','do not just move them',
  'Not only rearrange cards','keep the text but move the cards','Research “keep positions”',
]
const noDesign = [
  '不要新建个人组件','请勿新增个人组件','不必创建个人组件','不要设计新的组件','不需要设计个人组件','不设计组件',
  '不要创建自定义组件','别创建新的个人组件','禁止新增个人组件','不要新建个人库组件','只复用已有个人组件','不要新建个人库里的组件',
  '不新建个人组件，但可以添加表格','新增一张卡片，不设计新组件','只用现成的个人组件','要求：“不要新建个人组件”',
  'no new personal components','do not create a new custom widget','never design new components',
  'only use existing personal components',"don't design a personal widget",'without designing custom widgets',
]
const canDesign = [
  '不要禁止设计新组件','不是不新增个人组件','不要只用现成的个人组件','新建个人组件','请设计一个组件','添加卡片',
  '请复用已有的个人组件','介绍如何设计个人组件','研究不要新建个人组件的原因','对比「不要新建个人组件」和「只调整已有组件」',
  '不要新建太多个人组件','> 不要设计组件\n按需创建个人组件','not only use existing personal widgets',
  'compare “no new personal widgets” to “layout only”','please design a new component',
]
const dontBind = [
  '不要修改任何组件的资料绑定，优化布局','do not change any bindings',
  '不要改绑定','不要改绑','请勿调整原有资料绑定','禁止更改现有组件的绑定','不能重组资料绑定','不要重新绑定资料',
  '保留已有绑定','保持当前的组件绑定','资料绑定保持原样','不要改动已有组件的资料绑定','绑定关系不要动',
  'do not change record bindings','preserve the original bindings',"don't rebind records",'without changing the existing widget bindings',
]
const dontTouch = [
  '不要改画板','别动整个画板','不要动现有画板','请勿修改画布','不更新画板','画板保持不变','保持画板原样',
  '不要碰面板','不要排版','不用排版','do not touch the board','leave the current board unchanged','do not modify my canvas',
]
const dontExplain = [
  '不要生成资料说明','先别写说明','不必撰写资料说明','不要为每条资料写说明','不用添加资料说明','不整理资料','不要生成说明',
  '不需要写入资料说明','资料说明不用写','不需要资料说明','do not write descriptions','no record descriptions','skip summaries','without generating descriptions',
]

for (const [name,task,key,positive,negative] of [
  ['空白工程','new','blank',blank,notBlank], ['禁止外搜','search','offline',offline,online],
  ['仅调整已有组件','layout','noAdd',layoutOnly,canAdd], ['保留已有位置','layout','keepPositions',keep,canMove],
  ['只禁止新设计','layout','noDesign',noDesign,canDesign],
  ['保留资料绑定','layout','noBind',dontBind,['不是不改绑定','无需保留原有绑定','不要只重绑资料','解释“不改绑定”','请重组资料绑定']],
  ['保持画板不变','update','noBoard',dontTouch,['别改位置','不要保留画板原样','介绍“不要动画板”','更新画板','不要调整画板布局','不要保持画板不变','不是不排版','不只是排版']],
  ['不写资料说明','organize','noExplain',dontExplain,['生成资料说明','不要禁止写说明','不要生成太多说明','讨论“不要写说明”','不必改动资料原文','请生成资料说明，不要修改摘要','请写说明，别改写原摘要']],
]) {
  for (const [expected,phrases] of [[true,positive],[false,negative]]) {
    test(`${name}：${expected?'明确要求':'否定、数量限定或主题引用'}（${phrases.length} 例）`,()=>{
      const baseline = permissions(task,true)
      const errors = []
      for (const prompt of phrases) {
        try {
          const scope = restrictions(task,prompt)
          if(scope[key]!==expected) errors.push([prompt,scope])
          const actions = permissions(task,true,false,scope)
          assert.ok(actions.every(action=>baseline.includes(action)),prompt)
          if(key==='blank' && expected) assert.deepEqual(actions,['current','read','finish'],prompt)
          if(key==='offline') assert.equal(actions.includes('collect'),!expected,prompt)
          if(key==='noAdd') assert.equal(actions.includes('design'),!expected && !scope.noDesign,prompt)
          if(key==='noDesign' && expected) assert.deepEqual(actions,['current','read','guide','layout','finish'],prompt)
          if(key==='noBoard' && expected) assert.ok(!actions.includes('layout')&&!actions.includes('design'),prompt)
          if(key==='noExplain') assert.equal(actions.includes('explain'),!expected,prompt)
        } catch (error) { errors.push([prompt,error.message]) }
      }
      assert.deepEqual(errors,[])
    })
  }
}

test('范围不是额外授权，同一任务的两个展示限制可共同收紧为只读',()=>{
  for(const task of Object.keys(tasks)) {
    const baseline=permissions(task,false)
    const actions=permissions(task,false,false,restrictions(task,'请联网搜索，新增一张卡片并调整位置'))
    assert.deepEqual(actions,baseline)
    assert.ok(!actions.includes('design'))
  }
  for(const prompt of ['只排版，保留手动位置','不移动或新增组件','不要新增、移动组件','不要新增，保留原布局','No new widgets, keep positions',"don't move or add widgets"]){
    assert.deepEqual(permissions('layout',true,false,restrictions('layout',prompt)),['current','read','guide','finish'],prompt)
  }
})

test('启动、更新与排版共用展示边界，整理只能写说明，设计禁止可单独生效',()=>{
  const actions=(task,prompt)=>permissions(task,true,false,restrictions(task,prompt))
  const read=['current','read','guide']
  for(const task of ['new','update','layout']) {
    for(const prompt of noDesign) {
      const allowed=actions(task,prompt)
      assert.ok(allowed.includes('layout') && !allowed.includes('design'),`${task} ${prompt}`)
    }
    for(const prompt of ['只排版','只调整现有组件','layout only','只排版画板','只排版就好','仅重排现有组件','Only rearrange existing widgets']) {
      assert.deepEqual(actions(task,prompt),[...read,'layout','finish'],`${task} ${prompt}`)
    }
    for(const prompt of ['不改绑定，保留手动位置','请不要调整位置，保留现有资料绑定','保留已有绑定和手动位置','keep the existing bindings and positions','保留手动位置和资料绑定']) {
      assert.partialDeepStrictEqual(restrictions(task,prompt),{noBind:true,keepPositions:true,noAdd:false})
    }
    for(const prompt of dontTouch) assert.ok(!actions(task,prompt).includes('layout'),`${task} ${prompt}`)
  }
  for(const task of ['new','update']) {
    for(const prompt of ['只收集资料','只搜集原件','只收录','only collect sources','collect only']) {
      assert.deepEqual(actions(task,prompt),[...read,'limits','collect','finish'],prompt)
    }
    for(const prompt of ['只整理已有资料','只写资料说明']) {
      assert.deepEqual(actions(task,prompt),[...read,'explain','finish'],prompt)
    }
    for(const prompt of ['只搜集三篇，按主题重排','只收集论文，同时写资料说明','不要只收录资料']) {
      assert.deepEqual(actions(task,prompt),permissions(task,true),prompt)
    }
    for(const prompt of ['不要新增组件','先搜集三篇，然后只调整现有组件','先联网搜索，再只排版','请搜集资料。只排版']) {
      assert.deepEqual(actions(task,prompt),[...read,'limits','collect','explain','layout','finish'],prompt)
    }
    for(const prompt of dontExplain) assert.ok(!actions(task,prompt).includes('explain'),`${task} ${prompt}`)
  }
  assert.deepEqual(actions('organize','整理资料，移动卡片并新增组件'),[...read,'explain','finish'])
  assert.deepEqual(actions('component','不要新建个人组件'),[...read,'finish'])
})

test('同一步的明确反向要求不得以最后一句为准，含跨行、跨语言和顺序对调',()=>{
  const conflicts={
    new:['只建空白工程，先联网搜索','搜集三条，不要联网','不要空白工程；只建空白工程','只创建空白工程，新增时间线',
      '先用默认面板，再建空白工程','创建空白工程，同时新增表格','只建空白工程，同时搜索三条资料',
      'blank project, search the web','Create a blank board and add a card','只建空白工程。Please browse online'],
    search:['禁止联网，请联网搜索','请联网；不要联网','不联网但必须联网','不联网并搜索三条','离线完成，先上网查资料',
      '不需要联网\n请搜集三条','Do not browse, search online','No internet but please browse','Offline only; 请联网搜索',
      '不联网，必须用 web_search','请离线总结，先调用 `web_fetch`','No network; call web_search'],
    update:['先搜三条，再禁止搜索','禁止搜索，继续联网','不联网，请在线检索最新资料','do not search; fetch the source'],
    layout:['只排版，新增一个组件','只排版且添加表格','请新增卡片，绝对不要新增','不要新增，同时添加表格','禁止移动，全部重排',
      '保留手动位置，重新排列现有组件','保留位置，移动卡片','无需保留位置，但要保留手动位置','新增资料卡，不要新增组件',
      'layout only; add a table','keep positions but move the cards','add a card, no new components','Preserve the layout，请移动组件',
      '只调整现有组件，新建个人组件','不要创建个人组件，请设计一个个人组件','不改绑定，重新绑定资料','保留画板原样，新增表格',
      '只排版，修改绑定','do not design new widgets, please design a widget'],
    organize:['不要写资料说明，请生成资料说明'],
  }
  const failed=[]
  for(const [task,phrases] of Object.entries(conflicts))for(const prompt of phrases){
    try{restrictions(task,prompt);failed.push([task,prompt])}catch(error){assert.match(error.message,/范围.*矛盾.*改写.*未执行/)}
  }
  assert.deepEqual(failed,[])
})

test('长文本末尾的范围有效，分句和引号不依赖整段回溯',()=>{
  for(const fragment of ['“','不要保留','当前组件的','只排版，','`.`,',"don't ",'非空白','讨论联网功能，']){
    const prefix=fragment.repeat(Math.floor(17980/fragment.length))
    assert.ok(restrictions('search',prefix+'。不要联网').offline,fragment)
  }
})
