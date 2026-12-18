import { imageRef } from '../server/attachment-ref.js'
import { call } from './transport.js'

// Share only while mounted. A large catalog must not turn into a second,
// session-long copy in JS. Never use a digest as a navigable/download URL.
const active = new Map()

function acquire(key, project, blob) {
  let entry = active.get(key)
  if (!entry) {
    const request = call({action:'attachment',project,blob}).then(data=>{
      if (typeof data!=='string' || !data) throw new Error('本地附件缺失或损坏，请先恢复备份')
      return data
    })
    entry = { users:0, request }
    active.set(key,entry)
    entry.request.catch(()=>{ if (active.get(key)===entry) active.delete(key) })
  }
  entry.users++
  return { request:entry.request, release() {
    if (--entry.users===0 && active.get(key)===entry) active.delete(key)
  } }
}

// Only fetch local images near the viewport. Documents are mounted only in
// the detail panel, including when inspecting an older version or the trash.
export function Attachment({ project, image, file, t, children, reading, ...attrs }) {
  const ref = file || imageRef(image)
  const key = `${project}:${ref.blob}`
  const placeholder = React.useRef(null)
  const retryFocus = React.useRef(false)
  const [result,setResult] = React.useState(null)
  const [attempt,retry] = React.useState(0)
  React.useEffect(()=>{
    let disposed = false, lease, observer
    function load() {
      if (disposed || lease) return
      observer?.disconnect()
      lease = acquire(key,project,ref.blob)
      lease.request.then(data=>{ if (!disposed) setResult({key,data}) },
        error=>{ if (!disposed) setResult({key,error:error.message}) })
    }
    if (image && placeholder.current && typeof IntersectionObserver==='function') {
      observer = new IntersectionObserver(entries=>{ if (entries.some(e=>e.isIntersecting)) load() }, {rootMargin:'160px'})
      observer.observe(placeholder.current)
    } else load()
    return ()=>{ disposed=true; observer?.disconnect(); lease?.release() }
  },[key,attempt])
  React.useEffect(()=>{
    if (retryFocus.current && result?.key===key && result.data) {
      retryFocus.current=false
      placeholder.current?.focus({preventScroll:true})
    }
  },[key,result])
  const h = React.createElement
  if (result?.key!==key) return h('div',{ref:placeholder,className:`ob-meta om-loading ${attrs.className||''}`,
    'aria-busy':true,'aria-label':t('读取中')}, attrs.className==='om-thumb'?'…':file?`${t('读取中')} · ${file.name}`:t('读取中'))
  if (result.error && reading) return h('div',{className:'ob-meta'},t('无法显示本地图片'))
  if (result.error) {
    const reason = t(result.error,{error:true})
    const button = h('button',{type:'button',className:'ob-btn ob-quiet om-show-image',title:reason,
      'aria-label':`${t('附件加载失败，重试')} · ${file?.name||attrs.alt||''} · ${reason}`,'aria-busy':!!result.loading,
      onBlur:()=>{retryFocus.current=false},onClick:e=>{
        e.stopPropagation()
        if (result.loading) return
        retryFocus.current=true
        setResult({...result,loading:true})
        retry(attempt+1)
      }},t(result.loading?'读取中':'附件加载失败，重试'))
    return file ? h('div',{className:'ob-stack'},h('span',{role:'status'},`${file.name} · ${reason}`),button) : button
  }
  if (file) return h('a',{...attrs,ref:placeholder,download:file.name,href:`data:application/octet-stream;base64,${result.data}`},children)
  return h('img',{...attrs,ref:placeholder,tabIndex:-1,draggable:false,referrerPolicy:'no-referrer',src:`data:${ref.mime};base64,${result.data}`,
    onError:()=>setResult({key,error:'图片加载失败，重试'})})
}
