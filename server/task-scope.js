// Natural language can only narrow the selected task. Keep the original prompt
// for the run; these clauses are used for admission and permissions only.
const quotes = /“[^“”]*”|‘[^‘’]*’|「[^「」]*」|『[^『』]*』|《[^《》]*》|"[^"\n]*"|(?<![a-z])'[^'\n]*'(?![a-z])|`[^`]*`/g
const topic = /(?:研究|调研|讨论|对比|比较|分析|介绍|解释|查找|搜(?:索|集)?|收集|查询|检索|搜一下|关于|有关|围绕|标题|主题|关键词|名为|叫做|引用|例如|示例|举例|原文|文中|教程|如何|怎样|什么叫|支持|了解|\b(?:about|on the topic of|research|study|discuss|compare|explain|search(?: for)?|find|look up|called|titled|topic|keyword|example|quote|works|runs|that (?:work|run)))[: ]*$/
const directive = /(?:要求(?:是|为)?|限制|指令|注意|执行|遵守|确保|请|务必|必须|禁止|不要|别|只|仅|建|使用|\b(?:instructions?|requirements?|please|must|never|only|do not|create|use|ensure))[: ]*$/

function* clauses(prompt) {
  let fence
  for (let line of prompt.normalize('NFKC').toLowerCase().split(/[\r\n]+/)) {
    line = line.trim().replace(/(?<=[a-z])’(?=[a-z])/g, "'").replace(/\s+/g, ' ')
    const marker = /^(?:`{3,}|~{3,})/.exec(line)?.[0]
    if (fence) {
      if (marker?.startsWith(fence) && marker === line) fence = undefined
      continue
    }
    if (marker) { fence = marker; continue }
    if (!line || line.startsWith('>')) continue
    // A quoted topic or example isn't an instruction. Keep a quoted directive
    // on its own or following an explicit instruction such as 要求：“不联网”.
    line = line.replace(quotes, (value, index) => {
      const before = line.slice(Math.max(0,index-64),index).trimEnd()
      const after = line.slice(index+value.length,index+value.length+48).trimStart()
      const standalone = (!before || /[,;。.!?]$/.test(before)) && (!after || /^[,;。.!?]/.test(after))
      if (value[0] !== '《' && (directive.test(before) || standalone || /^`web_(?:search|fetch)`$/.test(value))) return value.slice(1,-1)
      return '▩'
    })
    for (const fragment of line.split(/[,;。.!?]+|但是|但(?=要|请|必须|别|不要)|\b(?:but|however|yet)\b/)) {
      const clause = fragment.trim().replace(/(?<=\p{Script=Han}) (?=\p{Script=Han})/gu, '')
      if (clause) yield clause
    }
  }
}

// Match only the immediate governing words, never a negation elsewhere in
// the sentence. All context checks below run on bounded windows.
const chineseDenial = /(?:不(?:是要?|一定要|要求|用|必|需要|需|想要?|希望|要|准|许|允许|可以?|得|能够?|应该?|打算|愿意)?|没(?:有)?(?:必要|要求|让|打算|叫|说)?|别|勿|莫|无需|无须|禁止|禁用|严禁|拒绝|避免|取消|跳过|免去|杜绝|切忌|非)(?:你|再|去|先|从|做|只是|留|把它|把工程|让你|让模型|进行|任何|额外|重新|继续|主动|自动|直接|擅自|给我|帮我|对外|随意|通过网络|到网上|在网上|使用|用|访问|打开|启用|执行|调用|允许|一个|一张|一个新的){0,4}$/
const englishDenial = /\b(?:not|no(?: need)?|never|without|avoid|skip|forbid|stop|don'?t|can'?t|shouldn'?t|mustn'?t|won'?t)(?: (?:to|for|with|any|an?|the|ever|please|go|use|using|call|calling|invoke|do|run|perform|allow|make|it|create|creating|start|build|open|turn on|stay|work|access|accessing|connect to|also|want|need|have|initial)){0,5}$/
const denial = text => chineseDenial.exec(text) || englishDenial.exec(text)

const quantity = /^(?:得?太(?:多|久|频繁|广|深|长)|过(?:多|久|量|于频繁)|那么多|这么多|很多|大量|一大堆|超过|多于|大于|[\d一二三四五六七八九十百]+(?:个|次|篇|条)?以上|(?:the (?:web|internet) )?(?:for )?(?:too (?:many|much|often|long)|so (?:many|much)|more than|over \d|a lot|excessively)\b)/
const asTopic = /^(?:(?:模式|也能用|就能用|也可使用)?的(?:应用|软件|工具|方法|案例|示例|教程|功能|产品|设备|游戏|模型|程序|原因|问题|文章|项目|方案|技术|设计|词典)|相关(?:资料|问题|教程)|教程|示例|案例|是什么|这个词|这句话|一词)/

// A rule records either a restriction or its explicit opposite. Never let a
// later clause override an earlier one: disagreement needs a new user request.
const alternatives = (...parts) => new RegExp(parts.map(part=>part.source).join('|'),'g')
const blank = alternatives(
  /(?:(?:创建|新建|建成|建立|做成|弄成|生成|选用|选择|采用|使用|建|(?<!叫)做)(?:一?[个张份块])?)?(?:空白的?|空)(?:工程|项目|画板|画布|面板)/,
  /(?:只|仅)(?:需|要)?(?:创|新)?建(?:一?个)?空白/,
  /\b(?:(?:just|only) (?:an? )?)?(?:empty|blank) (?:project|board|canvas)\b/,
)
const offline = alternatives(
  /(?:只|仅仅?)(?:需|要|限|根据|基于|在|从)?(?:使用|用|看|读取|整理|分析|参考|处理|查询|搜索|检索|查|依靠|靠|利用)?(?:工程内|已有|现有|当前工程|本地|离线|我提供的)的?(?:资料|内容|记录|文件|数据|材料|文档|信息)/,
  /离线|\boffline\b/,
  /\b(?:only (?:use|read|review)|use only|stick to) (?:the )?(?:existing|local|provided|current) (?:data|files?|materials?|records?|sources?|documents?)\b/,
)
const network = alternatives(
  /(?:连接互联网|网络|互联网|联网|上网|在线|网上|到网上|在网上|网页|外部|通过网络)(?:进行|去|做)?(?:搜索|搜集|搜|检索|查询|查找|查|收集|抓取|初搜)/,
  /访问网络|连接网络|连接互联网|网络访问|网络连接|外部网站|查外网|查询网络|外网|互联网|网络|联网|上网|在线|网上|搜索|搜集|搜寻|检索|网搜|初搜|收集|搜|收(?=\s*[\d一二三四五六七八九十几]+\s*[篇条份个])/,
  /\b(?:(?:web|online|internet|network) )?(?:search(?:es|ing)?|brows(?:e|ing)|fetch(?:ing)?|look(?:ing)? up|collect(?:ing)?)\b/,
  /\b(?:go online|internet|network|web|online|external (?:websites?|sites?)|web_search|web_fetch)\b/,
)
const onlyLayout = alternatives(
  /(?:只|仅仅?)(?:需(?:要)?|要|做|进行|想|允许|对(?:已有|现有)组件)?(?:排版|重排|重新排(?:列|版)|布局调整|移动|对齐|重新布局)/,
  /(?:只|仅仅?)(?:需(?:要)?|要|做|进行|想|允许)?调整(?:已有|现有|原有|当前)?(?:组件|卡片|画板)?的?(?:布局|排版|位置|大小|尺寸|坐标|层级|分组)/,
  /(?:只|仅仅?)(?:需(?:要)?|要|想|允许)?(?:调(?:整)?|修改|改动|改)(?:已有|现有|原有|当前)的?(?:组件|卡片|展示)(?!的?(?:(?:资料|记录)?绑定|内容|标题))/,
  /(?:只|仅)(?:使用|用)(?:已有|现有|当前)的?组件/,
  /\b(?:layout[ -]only|(?:only|just) (?:(?:do|adjust|change) (?:the )?(?:layout|positions?)|layout|rearrange|reorder|move|resize|reposition|align))\b/,
  /\b(?:only|just) (?:adjust|modify|change|use) (?:the )?(?:existing|current) (?:widgets?|components?|cards?)\b/,
)
// Creating a library definition is distinct from placing a permitted instance.
const addition = /新增|添加|增加|新建|创建|增删|加上|新加|加入|追加|设计|定制|\b(?:add(?:ing|itions?)?|creat(?:e|ing)|design(?:ing)?|new(?= (?:personal|custom|widgets?|components?|cards?)\b))\b/g
const personal = /^(?:[一两几\d]+[个张种]?)?(?:额外的?|任何|新的?){0,2}(?:个人(?:(?:组件)?库[中里]?)?|自定义|定制|私有)的?(?:新的?)?(?:组件|卡片)|^(?:(?:an?|any|new|more|\d+) ){0,3}(?:personal|custom) (?:widgets?|components?|cards?)\b/
const display = /^(?:[\d几一二两三四五六七八九十]+[个张份]?)?(?:任何|额外的?)?(?:新的?|现成的?|已有的?|现有的?)?(?:组件|展示|表格|对照表|卡片|资料卡|面板|时间线|路径图|笔记|便签|(?:an? |any |new |\d+ )*(?:widgets?|components?|cards?|tables?|timelines?)\b)/
const reuse = /(?:只|仅仅?)(?:需|要)?(?:复用|使用|用)(?:已有|现有|现成)的?(?:个人|自定义)组件|\b(?:only|just) (?:reuse|use) (?:the )?existing (?:personal|custom) (?:components?|widgets?)\b/g
const binding = alternatives(
  /(?:变更|更改|修改|改动?|调整|替换|重组|重置|改变|动|换)(?:(?:任何|所有|已有|现有|原有|当前|原来|原|组件|资料|记录)的?){0,4}绑定|(?:改|重(?:新)?)绑(?:定)?/,
  /\b(?:re-?bind(?:ing)?|(?:chang(?:e|ing)|edit(?:ing)?|modify(?:ing)?|touch(?:ing)?|reset(?:ting)?) (?:(?:any|all|the|original|existing|current|widgets?|components?|records?) ){0,4}bindings?)\b/,
)
const keepBindings = alternatives(
  /(?:保留|保持|维持|沿用)(?:(?:已有|现有|原有|当前|原来|原|组件|资料|记录)的?){0,4}绑定|绑定(?:关系)?(?:保持|维持)?(?:不变|不动|别动|不要动|不要改|保持原样)/,
  /\b(?:keep|preserve|retain|leave) (?:(?:the|original|existing|current|widget|component|record) ){0,4}bindings?\b/,
)
const board = alternatives(
  /(?:更改|修改|改动?|调整|更新|改变|变动|动|碰|重做|重建)(?:整个|当前|现有|原有)?(?:画板|画布|面板)(?!的?(?:组件|布局|位置|尺寸|坐标|排版|分组|层级))/,
  /\b(?:change|modify|touch|update|edit) (?:the |my )?(?:entire |existing |current )?(?:board|canvas)\b/,
)
const keepBoard = alternatives(
  /(?:画板|画布|面板)(?:保持|维持)?(?:不变|不动|原样|别动|不要动|不要改)/,
  /(?:保持|保留|维持)(?:当前|现有|原有)?(?:画板|画布|面板)(?:不变|不动|原样)/,
  /\b(?:keep|leave) (?:the |my )?(?:current |existing )?(?:board|canvas) (?:as is|unchanged|untouched)\b/,
)
const explain = alternatives(
  /(?:(?:为|给)(?:每条|所有)?资料)?(?:写入?|生成|撰写|添加|新增|补充|更新|修改|改写|做|创建)(?:新的?|任何)?(?:资料|记录)?说明|整理(?:已有|现有|新增)?资料/,
  /(?:写入?|生成|撰写|添加|新增|创建)(?:新的?|任何)?(?:资料|记录)?摘要/,
  /\b(?:(?:write|writing|generate|generating|add|adding|update|updating) )?(?:(?:new|record|material|source) ){0,2}(?:descriptions?|summar(?:y|ies))\b/,
)
const collectOnly = /(?:只|仅仅?)(?:需(?:要)?|要|做|进行|想|允许)?(?:搜集|收集|收录|采集|初搜)|\b(?:(?:only|just) collect|collect(?:ion)?(?: (?:records|sources|materials))? only)\b/g
const organizeOnly = /(?:只|仅仅?)(?:需(?:要)?|要|做|进行|想)?(?:整理(?:已有|现有|当前)?资料|(?:生成|撰写|写入?)(?:资料|记录)说明)/g
const position = alternatives(
  /(?:保留|保持|维持|沿用|固定|锁定)(?:我(?:的)?)?(?:(?:已有|现有|当前|原来|原有|原先|原|手动(?:摆放|设置|调整|放置|排好)?|组件|卡片|画板|所有)的?){0,4}(?:位置|坐标|布局|排版|原位)/,
  /(?:位置|坐标|布局|排版)(?:保持|维持)?(?:不变|不动|别动|不要动|不要变|保持原样)/,
  /\b(?:keep|preserve|retain|leave) (?:(?:the|my|all|existing|original|current|manual|manually set|widget|component|card) ){0,5}(?:positions?|layout|coordinates?)\b/,
)
const movement = alternatives(
  /移动|挪动|重排|重新排(?:版|列)|重新布局|排版|把(?:现有|已有)?(?:组件|卡片|表格)移到/,
  /(?:更改|修改|改[动变]?|动|调整|变更|影响)(?:我(?:的)?)?(?:(?:任何|所有|当前|原来|原有|原|已有|现有|手动(?:摆放|设置|调整)?|组件|卡片|画板)的?){0,4}(?:位置|坐标|布局)/,
  /\b(?:mov(?:e|ing)|rearrang(?:e|ing)|reposition(?:ing)?|(?:change|adjust|modify|touch) (?:the )?(?:manual |current |existing |original )?(?:positions?|layout|coordinates?))\b/,
)
const conjunct = /(?:新增|添加|增加|新建|创建|设计|移动|重排|排版|联网|上网|搜索|检索|\b(?:add|create|design|move|rearrange|web_search|web_fetch|browse|search|fetch))\s*(?:或|和|、|以及|或者|\bor|\band)$/
const request = /(?:请|要|允许|可以|必须|再|另|同时|并|且|帮我|务必|直接|全部|然后|先|需要|希望|\b(?:please|also|and|then|must|do|can|allow|should))$/
const layoutObject = /^(?:(?:(?:现有|已有|当前|原有|所有)的?)?(?:画板|画布|组件|卡片|表格|时间线|路径图)?(?:就好|即可|就行|吧)?|(?:(?:the|existing|current|all|my) )*(?:widgets?|components?|cards?|board|canvas)(?: please)?)$/

export function restrictions(task, prompt, fallback = false) {
  const creating = task === 'new' || (fallback && (task === 'search' || task === 'update'))
  const layout = ['new','update','layout'].includes(task)
  const explaining = ['new','update','organize'].includes(task)
  const searchable = creating || task === 'search' || task === 'update'
  const facts = new Set()
  let solelyLayout = false
  for (const clause of clauses(prompt)) {
    function scan(pattern, yes, no, accept) {
      for (const {0:term,index} of clause.matchAll(pattern)) {
        const before = clause.slice(Math.max(0,index-72),index).trimEnd()
        const after = clause.slice(index+term.length,index+term.length+72).trimStart()
        const governor = before.replace(conjunct,'').trimEnd()
        const match = denial(governor)
        const head = match ? before.slice(0,match.index).trimEnd() : before
        const negative = match ? !denial(head) : /^(?:不需要|不要|不用|is not (?:needed|required|wanted))$/.test(after)
        if (topic.test(head) || asTopic.test(after) || (negative && quantity.test(after))) continue
        if (accept && !accept(term,before,after,negative)) continue
        facts.add(negative ? no : yes)
      }
    }
    if (creating) {
      scan(blank,'blank','nonBlank')
      scan(/默认面板|\bdefault (?:board|layout|panel)\b/g,'nonBlank','notDefault')
    }
    if (searchable) {
      scan(offline,'offline','online',(term,before,after) => {
        if (term === '离线') return !after || /^(?:模式|执行|操作|处理|完成|进行|工作|整理|总结|汇总|归纳|梳理|比较|对比|生成|回答|运行|分析|阅读|使用|即可|就好|吧|优先|状态|并|且|但|再|不要|不再)/.test(after)
        if (term === 'offline') return !after || /^(?:only|mode|please|and|or|for|to|without|while|this time)\b/.test(after)
        return true
      })
      scan(network,'online','offline',(term,before,after,negative) => {
        if (negative) return true
        // Searching existing records is compatible with an offline request;
        // a noun in an explanation is not an explicit request to go online.
        if (/^(?:已有|现有|本地|工程内|当前工程|手头|我提供|(?:the )?(?:existing|local|provided|current)\b)/.test(after)) return false
        if (/^(?:互联网|网络|外网|在线|网上|外部网站|internet|network|web|online)$/.test(term) && !/(?:使用|访问|连接|允许|启用|use|access|connect to|go|allow|enable)(?: the)?$/.test(before)) return false
        return !before || /(?:请|去|再|先|要|允许|必须|可以|务必|需要|帮我|然后|要求|立刻|同时|直接|继续|并|且|调用|使用|用|\b(?:please|then|must|also|do|allow|enable|can|should|need to|go|use|use the|call|invoke|and))$/.test(before)
      })
    }
    if (explaining) {
      scan(explain,'explain','noExplain',(term,before,after,negative) => negative || !before || request.test(before))
      scan(/(?:资料|记录)?说明$/g,'explain','noExplain',(_term,_before,_after,negative) => negative)
      scan(/(?:资料|记录)说明(?:不要|不用|不必|别)(?:生成|写|更新)/g,'noExplain','explain')
      // “只收集三条” and “只收集论文” limit quantity or source type.
      scan(collectOnly,'collectOnly','notCollectOnly',(_term,_before,after) =>
        /^(?:资料|记录|原件|原文|材料|信息|来源|数据|sources?|records?|materials?|data)?(?:即可|就好|就行|吧)?$/.test(after))
      scan(organizeOnly,'organizeOnly','notOrganizeOnly')
    }
    if (layout || task === 'component' || creating) {
      scan(reuse,'noDesign','notReuse')
      scan(addition,'add','noAdd',(term,before,after,negative) => {
        if (!negative && before && !(term==='new' ? /(?:want|need|with|allow)(?: a)?$/ : request).test(before)) return false
        const designing = /^(?:设计|定制|design)/.test(term)
        if (personal.test(after) || (designing || task==='component') && display.test(after)) {
          facts.add(negative ? 'noDesign' : 'design')
          return false
        }
        if (designing || task==='component') return false
        if (display.test(after)) return true
        if (task!=='layout' && after) return false
        return !/^(?:任何|新的?|new |any )?(?:资料(?!卡)|说明|摘要|内容|记录|信息|来源|数据|字段|标签|链接|工程|项目|分组|(?:sources?|data|records?|materials?|projects?|descriptions?|summaries)\b)/.test(after)
      })
    }
    if (layout) {
      scan(onlyLayout,'noAdd','notOnly',(term,before,after,negative) => {
        // A request confined to layout also rules out other writes. A later
        // layout step in a combined request only limits that step.
        if (!negative && /^(?:这次|本次|请|帮我|please\b)*$/.test(before) && layoutObject.test(after)) solelyLayout = true
        return true
      })
      scan(binding,'bind','noBind',(_term,before,_after,negative) => negative || !before || request.test(before) || /(?:只|仅|按(?:主题|来源|日期|时间|类别))$/.test(before))
      scan(keepBindings,'noBind','bind',(_term,_before,after,negative)=>{
        if (/^(?:(?:和|及|、)(?:手动|现有|原有)?(?:位置|坐标|布局)|and (?:the )?(?:manual )?(?:positions?|layout)\b)/.test(after)) facts.add(negative?'move':'keep')
        return true
      })
      scan(board,'board','noBoard',(term,before,after,negative) => negative || !before || request.test(before))
      scan(keepBoard,'noBoard','board')
      scan(position,'keep','move',(_term,_before,after,negative)=>{
        if (/^(?:(?:和|及|、)(?:原有|已有|现有)?(?:资料)?绑定|and (?:the )?(?:existing )?bindings?\b)/.test(after)) facts.add(negative?'bind':'noBind')
        return true
      })
      scan(movement,'move','keep',(term,before,after,negative) => {
        if (before.endsWith('只是')) return false
        if (term==='排版' && negative) facts.add('noBoard')
        return negative || term !== '排版' && (!before || /(?:请|要|允许|重新|全部|必须|可以|务必|直接|再|并|\b(?:please|then|must|also|do|allow|can|and))$/.test(before))
      })
    }
  }
  const justLayout = solelyLayout && !facts.has('online') && !facts.has('explain') && !facts.has('collectOnly') && !facts.has('organizeOnly')
  const isBlank = facts.has('blank'), isOffline = isBlank || facts.has('offline') || searchable && (justLayout || facts.has('organizeOnly') && !facts.has('online'))
  const noAdd = facts.has('noAdd'), keepPositions = facts.has('keep'), noDesign = facts.has('noDesign')
  const noBoard = facts.has('noBoard') || facts.has('collectOnly') || facts.has('organizeOnly'), noBind = facts.has('noBind')
  const noExplain = facts.has('noExplain') || facts.has('collectOnly') || justLayout
  if (isBlank && (facts.has('nonBlank') || facts.has('explain')) || isOffline && facts.has('online') ||
      (isBlank || noBoard || noAdd) && (facts.has('add') || facts.has('design') || facts.has('bind')) ||
      (noBoard || keepPositions) && facts.has('move') || noBoard && facts.has('board') ||
      noDesign && facts.has('design') || noBind && facts.has('bind') || noExplain && facts.has('explain')) {
    throw new Error('本次任务的范围要求相互矛盾，请改写后重新提交。本次均未执行。')
  }
  return { blank:isBlank, offline:isOffline, ...(layout && {noAdd,keepPositions,noBind,noBoard}),
    ...(layout && keepPositions && facts.has('bind') && {bindInPlace:true}),
    ...((layout || task==='component') && {noDesign}), ...(explaining && {noExplain}) }
}
