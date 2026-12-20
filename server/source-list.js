import { stripTracking } from './link-query.js'

// Shared by the editor preview and Host. Only Host-validated rows are saved.
export const builtinSources = [
  {name:'DeepSeek 官方微信公众号',url:'https://www.deepseek.com/images/qr-wechat.png',referenceOnly:true,
    description:'官网公众号二维码。优先核对「DeepSeek」原文；打不开时标注「待微信核对」。只收指定信源时需另加文章直链。'},
  {name:'DeepSeek 研究与动态',url:'https://www.deepseek.com/zh/news/',description:'查模型发布、研究成果与原始公告。'},
  {name:'DeepSeek API 文档',url:'https://api-docs.deepseek.com/zh-cn/',description:'核对接口、价格、生效时间和模型更新日志。'},
  {name:'DeepSeek Harness',url:'https://www.deepseek.com/zh/harness/',description:'查阅产品说明、使用方式与发布信息。'},
  {name:'DeepSeek 开源项目',url:'https://github.com/deepseek-ai/',description:'查官方仓库、版本、权重链接和许可证。'},
  {name:'arXiv',url:'https://arxiv.org/',description:'核对论文、作者与版本日期。预印本不等于同行评审结论。'},
  {name:'GitHub',url:'https://github.com/',description:'追踪开源仓库、发布记录与问题讨论，注意核对维护者。'},
  {name:'中国政府网',url:'https://www.gov.cn/',description:'查政策原文、发布日期与适用范围。'},
  {name:'科普中国',url:'https://www.kepuchina.cn/',description:'查科普解读和辟谣材料，回溯原始研究。'},
  {name:'知乎',url:'https://www.zhihu.com/',description:'查问题和回答，区分个人观点与可验证事实。'},
  {name:'哔哩哔哩',url:'https://www.bilibili.com/',description:'查公开视频和教程，记录作者并回看原片。'},
].map(row=>({...row,enabled:false}))

export function sourceAddress(value) {
  if(typeof value!=='string'||!URL.canParse(value))return
  const url=new URL(value)
  if(['http:','https:'].includes(url.protocol))return stripTracking(url)
}

export function sourceKey(value) {
  const url=sourceAddress(value)
  if(!url)return ''
  return url.search||url.hash?url.href:url.href.replace(/\/$/,'')
}

export function isSourceReference(url) {
  return url.split(/[?#]/,1)[0].replace(/\/$/,'')===builtinSources[0].url
}

export function sourceRows(library,project) {
  const policy=project?.sourcePolicy,rows=new Map()
  for(const [scope,entries] of [['project',policy?.entries],['global',library?.sources],['builtin',builtinSources]]){
    for(const entry of entries??[]){
      const {url,description=''}=entry,key=sourceKey(url)
      if(!key)continue
      const existing=rows.get(key)
      if(existing){existing.base??=scope;continue}
      rows.set(key,{url,name:entry.name||new URL(url).hostname,description,scope,
        enabled:entry.enabled!==false&&(scope==='project'||policy?.inherit!==false),
        ...(isSourceReference(key)&&{referenceOnly:true})})
    }
  }
  return [...rows.values()]
}
