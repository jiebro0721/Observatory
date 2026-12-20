import { cleanDesign } from '../server/design.js'
import { Icon } from './icons.jsx'
import { useInspector } from './inspector.js'
import { inputLimit, isInline } from './material-model.js'
import { imageRef } from '../server/attachment-ref.js'
import { Attachment } from './attachments.js'
import { canEditField, canInteract, chooseActions, editValue, fieldValue, performActions } from './design-interaction.js'
import { actionLabels, fieldLabels, nodeName } from './design-model.js'
import { hasExplanation, recordLink } from './record-view.js'

const stop=event=>event.stopPropagation()
const paint=name=>name==='none' ? 'transparent' : `var(--ob-${name==='base'?'bg':name})`
const directions={horizontal:[0,50,100,50],vertical:[50,0,50,100],rising:[0,100,100,0],falling:[0,0,100,100]}
const handles=['nw','n','ne','e','se','s','sw','w']
const fieldName=(t,fields,key)=>fields?.find(f=>`values.${f.id}`===key)?.name || (fieldLabels[key] ? t(fieldLabels[key]) : key.slice(7))

function Picture({t,src,fit,sample,reading,projectId}) {
  const [state,setState]=React.useState('closed')
  const embedded=isInline(src)
  const url=!embedded && recordLink(src) ? new URL(src) : null
  if (sample==='preview') return <svg viewBox="0 0 100 100" aria-label={t('示例资料')} role="img"
    preserveAspectRatio={fit==='contain'?'xMidYMid meet':'xMidYMid slice'} className="od-sketch">
    <path d="M0 10H100M0 30H100M0 50H100M0 70H100M0 90H100M10 0V100M30 0V100M50 0V100M70 0V100M90 0V100"
      fill="none" stroke="currentColor" opacity=".14"/>
    <path d="M15 15H85V85H15Z" fill="var(--ob-card)" stroke="currentColor" strokeWidth="2"/>
    <path d="M15 35 65 15 85 65 35 85Z" fill="var(--ob-tint)" stroke="currentColor" strokeWidth="2"/>
    <path d="M15 22H22V15M78 15V22H85M85 78H78V85M22 85V78H15" fill="none" stroke="currentColor"/>
  </svg>
  if (sample || (!url && !embedded) || (embedded && state==='failed')) {
    return <div className="od-picture"><Icon name="image" size={24}/><span>{t('图片')}</span></div>
  }
  if (imageRef(src)) return <Attachment image={src} project={projectId} reading={reading} t={t} alt={t('图片')} style={{objectFit:fit}}/>
  // A design cannot supply a URL. As on a built-in card, only the reader can
  // opt in to loading the current record's remote picture, never an action.
  if (reading && url && state!==src) return <div className="od-picture"><Icon name="image"/><span>{url.hostname}</span></div>
  if (url && state!==src) return <button className="ob-btn od-picture" type="button" onPointerDown={stop}
    title={`${t('显示图片')} · ${url.hostname}`} onClick={e=>{stop(e);setState(src)}}>
    <Icon name="image"/><span>{t(state==='failed'?'图片加载失败，重试':'显示图片')} · {url.hostname}</span>
  </button>
  return <img draggable={false} alt={t('图片')} referrerPolicy="no-referrer" src={url?.href||src}
    style={{objectFit:fit}} onError={()=>setState('failed')}/>
}

function FieldTools({t,name,field,quote,edit}) {
  if (!edit&&!quote) return null
  const tool=(label,icon,doIt)=><button className="ob-btn" type="button" title={`${t(label)} · ${name}`}
    aria-label={`${t(label)} · ${name}`} onPointerDown={stop} onClick={e=>{stop(e);doIt(e.currentTarget)}}><Icon name={icon} size={13}/></button>
  return <span className="od-field-tools">
    {edit && tool('编辑字段','edit',trigger=>edit(field,trigger))}
    {quote && tool('选中字段','check',()=>quote({field}))}
  </span>
}

export function Explanation({t,record,table,collapsed,slot}) {
  if (!hasExplanation(record)) return table ? <span className="ob-meta">—</span> : null
  const label=<span className="ow-explanation-label">{!table && `${t('资料说明')} · `}{t('Agent 整理')}
    {record.explanationStale===true && <strong> · {t('待更新')}</strong>}</span>
  if (slot) return <div className="od-slot" data-field="explanation">
    <span className="od-copy">{label} {record.explanation}</span>
  </div>
  const content=<span className="ow-value">{record.explanation}</span>
  if (collapsed) return <details className="ow-explanation">
    <summary onPointerDown={stop} onClick={stop} onKeyDown={e=>{if(e.key===' ')stop(e)}}>{label}</summary>{content}
  </details>
  return <div className="ow-cell ow-explanation">{label}{content}</div>
}

function Slot({t,node,live,fields}) {
  const name=fieldName(t,fields,node.field)
  if (!live) return <span className="od-copy od-bound"><Icon name="link" size={13}/>{name}</span>
  if (node.field==='explanation') return <Explanation t={t} record={live.record} slot/>
  const value=fieldValue(live.record,node.field)
  const type=fields?.find(f=>`values.${f.id}`===node.field)?.type
  const link=live.reading && (node.field==='url'||type==='url') && recordLink(value)
  // Keep the editable preview a prefix so selection offsets match the source.
  // In reading mode the slot scrolls in place and must contain the whole field.
  const local=node.field==='image' && isInline(value)
  const display=local ? t('内嵌图片')
    : type==='boolean' && value ? t(value==='true'?'是':'否') : live.reading ? value : value.slice(0,4096).replace(/[\uD800-\uDBFF]$/,'')
  const edit=event=>{ stop(event); if (!event.target.closest('button')) live.edit(node.field,event.currentTarget) }
  function selectText(e) {
    if (!live.quote || node.field!=='text' || !value || e.detail>1) return
    const selection=window.getSelection()
    if (!selection?.rangeCount || selection.isCollapsed) return
    const range=selection.getRangeAt(0)
    if (range.startContainer===range.endContainer && range.startContainer===e.currentTarget.firstChild) {
      live.quote({field:'text',start:range.startOffset,end:range.endOffset})
    }
  }
  return <div className="od-slot" title={live.reading?undefined:display.slice(0,500)} data-field={node.field}
    onDoubleClick={live.edit&&!local?edit:undefined}>
    {link ? <a className="od-copy" href={link} target="_blank" rel="noopener noreferrer">{value}</a> :
      <span className="od-copy" data-empty={!display} onMouseUp={live.quote?selectText:undefined}>{display||name}</span>}
    <FieldTools {...{t,name}} field={node.field} edit={!local&&live.edit} quote={value&&live.quote}/>
  </div>
}

function Control({node,t,live}) {
  const rule=node.interaction
  const simple=!rule.when.length && rule.then.length===1 ? rule.then[0] : ''
  const toggle=node.type==='switch'
  const checked=live ? live.checked(node) : false
  const read=simple==='read' && live?.record.unread===false
  const label=read ? t('已读') : node.text || t(actionLabels[simple] || (toggle?'开关':'按钮'))
  const contents=<>{toggle && <i className="od-switch" data-on={checked}/>}
    <span className="od-copy">{label}</span></>
  if (!live) return <span className="od-control">{contents}</span>
  const help=[...new Set([...rule.then,...rule.else].map(a=>t(actionLabels[a.split(':')[0]])))].join(' · ')
  return <button type="button" className="ob-btn od-control" onPointerDown={stop}
    role={toggle?'switch':undefined} aria-checked={toggle?checked:undefined} title={help}
    disabled={live.locked || live.busy || read || (!toggle&&!help)} onClick={e=>{stop(e);live.run(node)}}>
    {contents}
  </button>
}

function Content({node,t,live,fields}) {
  switch (node.type) {
    case 'field': return <Slot {...{node,t,live,fields}}/>
    case 'text': return <span className="od-copy">{node.text}</span>
    case 'image': return <><Picture key={live?.record.image?.startsWith('data:')?'embedded':live?.record.image}
      src={live?.record.image} projectId={live?.projectId} t={t} fit={node.fit} sample={live?.sample?'preview':!live} reading={live?.reading}/>
      {live?.record.image && <FieldTools t={t} name={t('图片')} field="image" quote={live.quote}/>}</>
    case 'button': case 'switch': return <Control {...{node,t,live}}/>
    case 'line': {
      const [x1,y1,x2,y2]=directions[node.direction]
      return <svg width="100%" height="100%" aria-hidden="true"><line x1={`${x1}%`} x2={`${x2}%`}
        y1={`${y1}%`} y2={`${y2}%`} stroke="currentColor" strokeWidth={node.thickness}/></svg>
    }
    default: return null
  }
}

// Both surfaces use the same DOM and scale, including all nested containers.
// The editor adds hit targets; the live card gets no pointer-drag handlers.
export function DesignSurface({design,t,fields,edit,live}) {
  const unit=n=>`${n*100/design.width}cqw`
  const groups=new Map()
  for (const n of design.nodes) {
    if (live?.hidden.has(n.id)) continue
    if (live?.reading && (n.type==='button' || n.type==='switch')) continue
    if (!groups.has(n.parent)) groups.set(n.parent,[])
    groups.get(n.parent).push(n)
  }
  function children(parent) {
    return <div className="od-children" data-layout={parent.layout}
      style={{inset:unit(parent.padding),gap:unit(parent.gap)}}
      onDragOver={edit?.dragOver} onDrop={edit ? e=>edit.drop(e,parent) : undefined}>
      {groups.get(parent.id)?.map(n=>{
        const selected=edit?.selected===n.id
        const inline=edit?.typing===n.id
        const free=parent.layout==='free'
        const style={width:unit(n.w),height:unit(n.h),
          ...(free && {position:'absolute',left:unit(n.x),top:unit(n.y)}),
          ...(n.color && {color:paint(n.color)}),
          ...(n.size && {fontSize:unit(n.size),fontWeight:n.bold?650:400,textAlign:n.align}),
          '--od-fill':paint(n.background),'--od-round':unit(n.radius),
        }
        return <div key={n.id} style={style} className="od-node" data-node={n.id}
          data-selected={selected} data-hidden={edit && !!n.hidden} data-kind={n.type}
          {...(edit && {role:'group',tabIndex:0,'aria-label':nodeName(n,t),
            onFocus:e=>{if (e.target===e.currentTarget) edit.select(n.id)} ,
            onPointerDown:e=>edit.start(e,n,parent),onPointerMove:edit.move,onPointerUp:edit.end,
            onPointerCancel:edit.cancel,onLostPointerCapture:edit.cancel,
            onDoubleClick:e=>{stop(e);edit.activate(n)},onKeyDown:e=>edit.key(e,n,parent)})}>
          <div className="od-face" data-shape={n.shape}>
            {n.type==='container' ? children(n) : <Content node={n} {...{t,fields,live}}/>}
          </div>
          {selected && !inline && handles.map(edge=><span key={edge} className="od-grip" data-edge={edge}
            onPointerDown={e=>edit.start(e,n,parent,edge)}/>)}
          {inline && <textarea className="od-inline" autoFocus aria-label={t('编辑文字')} maxLength={500}
            defaultValue={n.text} onFocus={e=>e.target.select()}
            onPointerDown={stop} onDoubleClick={stop} onBlur={e=>edit.finishText(n,e.target.value)} onKeyDown={e=>{
              stop(e)
              if (e.nativeEvent.isComposing) return
              if (e.key==='Escape') { e.preventDefault(); e.target.value=n.text; e.target.blur() }
              if (e.key==='Enter' && !e.shiftKey) { e.preventDefault(); e.target.blur() }
            }}/>}
        </div>
      })}
    </div>
  }
  return <div className="od-viewport" data-editing={!!edit}>
    <div className="od-plane" data-grid={!!edit?.grid} tabIndex={edit?-1:undefined} onPointerDown={edit ? ()=>edit.select('') : undefined}
      style={{aspectRatio:`${design.width}/${design.height}`,backgroundColor:paint(design.background),
        borderRadius:unit(design.radius),'--od-grid':unit(8)}}>
      {children(design)}
      {edit && !design.nodes.length && <span className="od-empty">{t('点击或拖入上方元素')}</span>}
    </div>
  </div>
}

export function EditValue({t,record,fields,field,onEdit,close,sample,trigger}) {
  const definition=fields?.find(f=>`values.${f.id}`===field)
  const type=definition?.type
  const [initial]=React.useState(()=>fieldValue(record,field))
  const [value,setValue]=React.useState(initial)
  const [saving,setSaving]=React.useState(false)
  const [error,setError]=React.useState('')
  const changed=initial!==fieldValue(record,field)
  const multiline=field==='text' || type==='text'
  const modified=!sample && initial!==value
  const control=React.useRef(null), panel=React.useRef(null), editorRef=React.useRef(null)
  useInspector(panel,!sample,modified||saving?null:close,{width:320,trigger})
  React.useLayoutEffect(()=>{ control.current?.focus({preventScroll:true}) },[])
  const input={ref:control,className:'ob-field',value,disabled:saving,onChange:e=>setValue(e.target.value)}
  const inputType=['number','date','url'].includes(type)?type:['url','image'].includes(field)?'url':'text'
  async function save() {
    if (saving || changed || !control.current.reportValidity()) return
    if (value===initial) return close()
    try {
      setSaving(true)
      if (await onEdit(field,editValue(type,value),editorRef.current)!==false) close()
      else setError(t('保存失败，请检查字段值。'))
    } catch { setError(t('保存失败，请检查字段值。')) }
    finally { setSaving(false) }
  }
  const editor=<div className="od-value" ref={editorRef} data-modified={modified} aria-busy={saving} onPointerDown={stop} onClick={stop} onDoubleClick={stop} onKeyDown={e=>{
    stop(e)
    if (e.nativeEvent.isComposing) return
    if (e.key==='Escape' && !saving && !modified) {e.preventDefault();close()}
    if (e.key==='Enter' && e.target===control.current && (!multiline || e.ctrlKey || e.metaKey)) {e.preventDefault();void save()}
  }}>
    <label>{fieldName(t,fields,field)}
      {type==='boolean' ? <select {...input}><option value="">{t('留空')}</option>
        <option value="true">{t('是')}</option><option value="false">{t('否')}</option></select>
        : multiline ? <textarea rows={4} maxLength={inputLimit(field,type)} {...input}/>
        : <input {...input} type={inputType} maxLength={inputLimit(field,type)} step={inputType==='number'?'any':undefined}/>}
    </label>
    <button type="button" className="ob-btn ob-primary" disabled={saving||changed} onClick={save}>{t('保存')}</button>
    <button type="button" className="ob-btn" disabled={saving} onClick={close}>{t('取消')}</button>
    {(changed||error) && <span className="od-warning" role="alert">{changed?t('字段已更新，请重新打开编辑。'):error}</span>}
  </div>
  return sample ? editor : <div className="ow-inspector" role="dialog" aria-label={`${t('编辑字段')} · ${fieldName(t,fields,field)}`}
    popover="manual" ref={panel}>{editor}</div>
}

function Card({t,design,record,projectId,fields,readOnly,reading,disabled,onEdit,onAction,open,sample,quote,mayLeaveField}) {
  const [hidden,setHidden]=React.useState(()=>new Set(design.nodes.filter(n=>n.hidden).map(n=>n.id)))
  const [switches,setSwitches]=React.useState({})
  const [editing,setEditing]=React.useState('')
  const [busy,setBusy]=React.useState(false)
  const [error,setError]=React.useState('')
  const pending=React.useRef(null), trigger=React.useRef(null)
  const locked=reading || !canInteract(record,readOnly,disabled,sample)
  React.useLayoutEffect(()=>()=>pending.current?.abort(),[locked,record.version])
  React.useLayoutEffect(()=>{ if (locked) { setEditing(''); setError('') } },[locked])
  function checked(node) {
    const rule=node.interaction
    if (!rule.when.length && rule.then.length===1) {
      if (rule.then[0]==='star') return !!record.star
      if (rule.then[0]==='read') return record.unread===false
    }
    return !!switches[node.id]
  }
  async function run(node) {
    if (locked || pending.current || mayLeaveField && !mayLeaveField()) return
    const controller=new AbortController()
    pending.current=controller
    const {signal}=controller
    setBusy(true)
    setError('')
    try {
      const next=node.type==='switch' && !checked(node)
      const actions=await chooseActions(node.interaction,record,next,signal)
      if (signal.aborted) return
      const done=await performActions(actions,{signal,onAction,detail:()=>open?.('detail',record),visibility:(op,id)=>setHidden(old=>{
        const updated=new Set(old)
        if (op==='hide'||(op==='toggle'&&!old.has(id))) updated.add(id)
        else updated.delete(id)
        return updated
      })})
      if (done && !signal.aborted && node.type==='switch') setSwitches(prev=>({...prev,[node.id]:next}))
    } catch { if (!signal.aborted) setError(t('交互暂不可用，请检查条件或稍后重试。')) }
    finally {
      pending.current=null
      setBusy(false)
    }
  }
  const edit=!locked && onEdit ? (field,button)=>{
    if (!canEditField(field) || mayLeaveField && !mayLeaveField()) return
    trigger.current=button
    setEditing(field)
  } : null
  const live={record,projectId,hidden,checked,locked,busy,run,edit,sample,reading,quote:!reading && !readOnly && quote}
  return <div className="od-card" aria-busy={busy}>
    <DesignSurface {...{design,t,fields,live}}/>
    {hasExplanation(record) && !design.nodes.some(n=>n.field==='explanation') && <Explanation {...{t,record}} collapsed/>}
    {edit && editing && <EditValue key={editing} {...{t,record,fields,onEdit,sample,trigger}} field={editing} close={()=>setEditing('')}/>}
    {!reading && error && <span className="od-warning" role="alert">{error}</span>}
  </div>
}

export function DesignedCard({design,record,t,...props}) {
  const clean=React.useMemo(()=>{
    try { return cleanDesign(design) } catch { return null }
  },[design])
  if (!clean || !record) return <span className="od-warning">{t('无法显示组件设计')}</span>
  // Reset local visibility and cancel in-flight decisions across instance
  // changes, design revisions and record navigation, even when React reuses a row.
  // Entering reading mode does not remount an already permitted remote picture.
  return <Card key={JSON.stringify([record.id,clean,!!props.disabled])} {...{...props,record,t}} design={clean}/>
}
