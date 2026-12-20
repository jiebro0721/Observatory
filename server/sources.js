import { createHash } from 'node:crypto'
import { cleanUrl } from './links.js'
import { isSourceReference, sourceKey, sourceRows } from './source-list.js'

function fields(value,allowed){
  if(!value||typeof value!=='object'||![null,Object.prototype].includes(Object.getPrototypeOf(value))||
    Reflect.ownKeys(value).some(key=>!allowed.includes(key)))throw new Error('信源设置包含无效字段')
}

function label(value='',max){
  if(typeof value!=='string'||value.length>max||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(value))throw new Error('信源名称或说明无效')
  return value.trim()
}

export function normalizeSources(entries){
  if(!Array.isArray(entries)||entries.length>40)throw new Error('每层最多设置 40 条信源')
  const seen=new Set(),result=[]
  let length=0
  for(const entry of entries){
    fields(entry,['url','name','description','enabled'])
    const url=cleanUrl(entry.url),key=sourceKey(url)
    if(url.length>2048||entry.url.length>2048)throw new Error('信源网址不能超过 2048 个字符')
    if(seen.has(key))throw new Error('信源网址重复，请编辑已有信源')
    seen.add(key)
    const name=label(entry.name,80),description=label(entry.description,300),{enabled=true}=entry
    const normalized=name.normalize('NFKC').trim()
    if(typeof enabled!=='boolean'||/[\t\r\n]/.test(name)||normalized.length>256||normalized==='prototype'||Object.hasOwn(Object.prototype,normalized))throw new Error('信源设置包含无效字段')
    length+=url.length+name.length+description.length
    if(length>16000)throw new Error('每层信源内容合计不能超过 16000 个字符')
    result.push({url,name,description,enabled})
  }
  return result
}

export function normalizeSourcePolicy(input,library){
  fields(input,['inherit','mode','entries'])
  const {inherit=true,mode='prefer',entries=[]}=input
  if(typeof inherit!=='boolean'||!['prefer','only'].includes(mode))throw new Error('信源设置包含无效字段')
  const policy={inherit,mode,entries:normalizeSources(entries)}
  effectiveSourcePolicy(library,{sourcePolicy:policy})
  return policy
}

export const sourcesChanged='信源已变化，请重新提交搜集任务。'

export function effectiveSourcePolicy(library,project,priorRun){
  const mode=project.sourcePolicy?.mode??'prefer'
  const entries=sourceRows(library,project).filter(row=>row.enabled)
    .map(({url,name,description,referenceOnly})=>({url,name,description,...(referenceOnly&&{referenceOnly})}))
    .sort((a,b)=>Number(!!b.referenceOnly)-Number(!!a.referenceOnly))
  const invalid=mode==='only'&&!entries.some(row=>!row.referenceOnly)
  const policy=entries.length?{mode,entries}:undefined
  if(priorRun){
    // Queued runs still have their full snapshot; finished runs retain only its digest.
    const saved=priorRun.sourcePolicy
    if(invalid||(saved?.digest??sourceDigest(saved))!==sourceDigest(policy))throw new Error(sourcesChanged)
  }
  if(invalid)throw new Error('只收指定信源时，请至少启用一个可收录网址；公众号二维码仅供核验。')
  return policy
}

// Match cleaned original URLs, not a platform alias, display name or redirect.
export function matchingSource(href,policy){
  if(!href||!policy?.entries||isSourceReference(href))return
  const url=new URL(href)
  let match
  for(const entry of policy.entries){
    if(entry.referenceOnly)continue
    const root=new URL(entry.url)
    if(root.origin!==url.origin)continue
    if(root.search||root.hash){if(root.href===href)return entry;continue}
    const path=root.pathname.replace(/\/$/,'')
    if((url.pathname===path||url.pathname.startsWith(path+'/'))&&(!match||entry.url.length>match.url.length))match=entry
  }
  return match
}

// Keep the full set only while a round is active. A continuation verifies that
// it would use the exact same effective sources, even after global edits.
export const sourceDigest=policy=>policy&&createHash('sha256').update(JSON.stringify(policy)).digest('hex')
export function sealSources(run){
  const policy=run.sourcePolicy
  if(policy?.entries)run.sourcePolicy={mode:policy.mode,count:policy.entries.length,digest:sourceDigest(policy)}
}
