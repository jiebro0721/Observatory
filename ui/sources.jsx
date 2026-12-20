import { Icon } from './icons.jsx'
import { composing } from './board-math.js'
import { recordLink } from './record-view.js'
import { sourceAddress, sourceKey } from '../server/source-list.js'
import {
  editSource, modeName, replaceSource, sourceChanges, sourceOverview,
  sourcePayload, sourcePreview, sourceSnapshot, sourceText, toggleSources,
} from './source-model.js'

const labels={builtin:'内置',global:'全局',project:'本工程'}
const preferHint='选定信源仅供参考，不限制 web_search 和 web_fetch，AI 仍可查找、访问和收录其他公开来源。'
const counter=({enabled,eligible},t)=>`${t('已启用')} ${enabled.length}${enabled.length!==eligible?` · ${t('可收录')} ${eligible}`:''}`

export function SourceStatus({t,project,library,sources=sourceOverview(library,project),onOpen,disabled,showProblem=true}) {
  return <div className="obs-status">
    <button type="button" className="ob-btn" onClick={onOpen} disabled={disabled} aria-haspopup="dialog">
      <Icon name="link"/><strong>{t('工程信源')}</strong>
      <span className="ob-grow">{t(modeName(sources.mode))} · {counter(sources,t)} · {t(sources.inherit?'继承全局':'不继承全局')}</span>
      <Icon name="chevron" size={14}/>
    </button>
    {showProblem&&!!sources.problem&&<div className="ob-meta obs-warning">{t(sources.problem)}</div>}
  </div>
}

function SourceInfo({row,t,approved}) {
  const link=approved&&recordLink(row.url)
  const description=sourceText(row,'description',t)
  return <div className="obs-info">
    <div className="ob-flex"><strong>{sourceText(row,'name',t)||row.url}</strong>
      <span className="ob-meta">{t(labels[row.scope])}{row.base&&` · ${t('覆盖')} ${t(labels[row.base])}`}</span>
      {row.referenceOnly&&<span className="ob-badge">{t('仅供核验')}</span>}
    </div>
    {link&&!row.referenceOnly?<a href={link} target="_blank" rel="noopener noreferrer" dir="ltr">{row.url}</a>:<span dir="ltr">{sourceAddress(row.url)?.href}</span>}
    {description&&<div className="ob-meta obs-description">{description}</div>}
    {link&&row.referenceOnly&&<a href={link} target="_blank" rel="noopener noreferrer">{t('查看官方二维码')} <Icon name="external" size={12}/></a>}
  </div>
}

function SourceEditor({editor,update,problem,apply,cancel,disabled,t}) {
  const {original,item,fixed}=editor
  const address=!problem&&sourceAddress(item.url)
  const input=key=>({value:item[key],onChange:e=>update({...item,[key]:e.target.value})})
  return <form className="obs-editor" autoComplete="off" onKeyDown={e=>{if(e.key==='Enter'&&composing(e))e.preventDefault()}}
    onSubmit={e=>{e.preventDefault();if(!disabled&&!problem)apply()}}>
    <fieldset>
      <strong>{t(original?'编辑信源':'添加信源')}</strong>
      <label>{t('信源网址')}<input className="ob-field" type="url" required maxLength={2048} spellCheck={false} dir="ltr"
        readOnly={fixed||disabled} autoFocus={!fixed} placeholder="https://example.com/news/" {...input('url')}/></label>
      <div className="ob-meta">{t(fixed?'按网址覆盖上层设置。不同网址请单独添加。':'只需填写公开网址。请勿包含密钥、登录信息或私人链接。')}</div>
      {address&&address.href!==item.url.trim()&&<div className="ob-meta obs-info" role="status">
        {t('生效网址（已规范格式并移除跟踪参数）')}<span dir="ltr">{address.href}</span>
        {t(address.search||address.hash?'严格模式仅匹配此网址。':'严格模式包含同源同路径及其子路径。')}
      </div>}
      {!!problem&&!!item.url.trim()&&<div className="obs-warning" role="alert">{t(problem)}</div>}
      <label>{t('信源名称')} <small className="ob-meta">{t('选填')}</small><input className="ob-field" autoFocus={fixed} readOnly={disabled} maxLength={80}
        placeholder={t('留空使用域名')} {...input('name')}/></label>
      <label>{t('说明')} <small className="ob-meta">{t('选填')}</small><textarea className="ob-field" rows={2} readOnly={disabled} maxLength={300}
        placeholder={t('例如：在这里查版本公告和生效日期')} {...input('description')}/></label>
      <div className="ob-flex"><label className="ob-flex ob-grow"><input type="checkbox" checked={item.enabled} disabled={disabled}
        onChange={e=>update({...item,enabled:e.target.checked})}/>{t('启用此信源')}</label>
        <button type="button" className="ob-btn ob-quiet" disabled={disabled} onClick={cancel}>{t('取消')}</button>
        <button className="ob-btn" type="submit" disabled={disabled||!!problem}>{t('完成编辑')}</button>
      </div>
    </fieldset>
  </form>
}

function SourceRow({row,own,approved,locked,full,readOnly,t,change,edit}) {
  const [deleting,setDeleting]=React.useState(false)
  const name=sourceText(row,'name',t)||row.url
  const disabled=locked||(!own&&full)
  const restore=t(row.scope==='project'?'恢复继承':'恢复内置')
  return <div className="obs-row" data-enabled={row.enabled}>
    <SourceInfo {...{row,t,approved}}/>
    <div className="ob-flex obs-tools">
      {readOnly?<span className="ob-meta">{t(row.enabled?'已启用':'未启用')}</span>:
        deleting?<><span>{t('删除此信源？')}</span>
          <button type="button" className="ob-btn" autoFocus disabled={locked} onClick={()=>setDeleting(false)}>{t('取消')}</button>
          <button type="button" className="ob-btn" disabled={locked} onClick={()=>change(null)}>{t('确认删除')}</button></>:
        <><label className="ob-flex"><input type="checkbox" disabled={disabled} checked={row.enabled} aria-label={`${t('启用此信源')} · ${name}`}
          onChange={e=>change(e.target.checked)}/>{t(row.enabled?'已启用':'未启用')}</label>
          <button type="button" className="ob-btn ob-quiet" title={t('编辑信源')} aria-label={`${t('编辑信源')} · ${name}`} disabled={disabled} onClick={edit}><Icon name="edit" size={15}/></button>
          {own&&(row.base?<button type="button" className="ob-btn ob-quiet" disabled={locked} aria-label={`${restore} · ${name}`} onClick={()=>change(null)}>{restore}</button>:
            <button type="button" className="ob-btn ob-quiet" title={t('删除信源')} aria-label={`${t('删除信源')} · ${name}`} disabled={locked} onClick={()=>setDeleting(true)}><Icon name="trash" size={15}/></button>)}
        </>}
    </div>
  </div>
}

function Policy({layer,update,t,locked}) {
  return <div className="obs-policy">
    <div className="ob-flex">
      <label className="ob-flex ob-grow"><input type="checkbox" disabled={locked} checked={layer.inherit}
        onChange={e=>update({...layer,inherit:e.target.checked})}/><strong>{t('继承全局信源')}</strong></label>
      <select className="ob-field" disabled={locked} aria-label={t('收录方式')} value={layer.mode}
        onChange={e=>update({...layer,mode:e.target.value})}>
        <option value="prefer">{t(modeName('prefer'))}</option><option value="only">{t(modeName('only'))}</option>
      </select>
    </div>
    <div className="ob-meta">{t(layer.inherit?'可在本工程单独停用或编辑，恢复继承后跟随全局设置。':'未继承的信源保持关闭，仍可在本工程单独启用。')}</div>
    <div className="ob-meta">{t(layer.mode==='only'?'仅限制 AI 自动收录的原件，不限制联网、搜索或手动添加。只收同源、同路径及其子路径；移除跟踪参数后仍带查询或片段时仅匹配该网址。':preferHint)}</div>
  </div>
}

export function Sources({library,project,t,readOnly,busy,saveSources,close,leave,dismiss}) {
  const current=React.useMemo(()=>sourceSnapshot(library,project),[library,project])
  const [base,setBase]=React.useState(current)
  const [layer,setLayer]=React.useState(base.local??base.global)
  const [editor,setEditor]=React.useState(null)
  const [query,setQuery]=React.useState(''),[onlyActive,setOnlyActive]=React.useState(false)
  const scope=project?'project':'global'
  const approved=React.useMemo(()=>new Set(sourcePreview(base).rows.map(row=>row.url)),[base])
  const overview=React.useMemo(()=>sourcePreview(base,layer),[base,layer])
  const {stale,issue,next,preview,modified,blocked,canSave}=sourceChanges({base,current,layer,overview,editor,readOnly:readOnly||project?.archived,busy})
  const locked=blocked||!!editor
  const full=layer.entries.length>=40
  const needle=query.trim().toLowerCase()
  const shown=React.useMemo(()=>overview.rows.filter(row=>(!onlyActive||row.enabled)&&(!needle||
    [row.url,sourceText(row,'name',t),sourceText(row,'description',t)].join(' ').toLowerCase().includes(needle))),[overview,onlyActive,needle,t])
  const bulk=React.useMemo(()=>[toggleSources(base,layer,shown,true),toggleSources(base,layer,shown,false)],[base,layer,shown])
  const begin=row=>setEditor(editSource(base,layer,row))
  const update=value=>{if(!locked&&value){dismiss();setLayer(value)}}
  const done=()=>{dismiss();setLayer(next);setEditor(null);setQuery('');setOnlyActive(false)}
  const form=editor&&<SourceEditor {...{t,editor,problem:issue,apply:done,disabled:blocked}} cancel={()=>setEditor(null)}
    update={item=>{dismiss();setEditor({...editor,item})}}/>
  const commit=async()=>{
    if(!canSave)return
    const saved=await saveSources(sourcePayload(library,project,next))
    if(saved)close(saved)
  }
  const reset=()=>leave(()=>{
    dismiss();setBase(current);setLayer(current.local??current.global);setEditor(null);setQuery('');setOnlyActive(false)
  })
  const latest=stale&&sourceOverview(library,project)
  return <section className="ob-stack obs-sources" data-modified={modified} aria-busy={busy}>
    {stale&&<div className="ob-log ob-conflict ob-stack" role="alert">
      <strong>{t('信源已在其他窗口更改。下方草稿未保存，请先对照新版。')}</strong>
      <details><summary>{t('查看新版')} · {project&&`${t(modeName(latest.mode))} · ${t(latest.inherit?'继承全局':'不继承全局')} · `}{counter(latest,t)}</summary>
        {latest.rows.map(row=><div key={row.url} className="obs-row"><SourceInfo {...{row,t}} approved/><span>{t(row.enabled?'已启用':'未启用')}</span></div>)}
      </details>
      <button className="ob-btn" type="button" disabled={busy} onClick={reset}>{t('载入新版')}</button>
    </div>}
    {project?<><strong>{project.title}</strong><Policy {...{layer,update,t,locked}}/></>:
      <div className="obs-policy"><div>{t('内置信源默认关闭。启用后，继承全局设置的工程会采用这些信源，工程内可单独调整。')}</div>
        <div className="ob-meta"><strong>{t('默认模式（优先参考）：')}</strong>{t(preferHint)}</div>
      </div>}
    {(readOnly||project?.archived)&&<div role="status" className="ob-meta">{t(project?.archived?'已归档':'只读预览')}</div>}
    <div className="ob-flex obs-filter">
      <input className="ob-field ob-grow" type="search" disabled={!!editor} aria-label={t('搜索信源')} placeholder={t('搜索名称、网址或说明')}
        value={query} onChange={e=>setQuery(e.target.value)}/>
      <button type="button" className="ob-btn ob-quiet" disabled={!!editor} aria-pressed={onlyActive} onClick={()=>setOnlyActive(!onlyActive)}>{t('只看已启用')}</button>
      {!readOnly&&<button type="button" className="ob-btn" disabled={locked||full} onClick={()=>begin()}><Icon name="plus" size={14}/>{t('添加信源')}</button>}
    </div>
    {!readOnly&&shown.length>1&&<div className="ob-flex obs-bulk">
      <span className="ob-meta ob-grow">{t('显示信源')} {shown.length} / {overview.rows.length}</span>
      {bulk.map((change,index)=><button key={index} type="button" className="ob-btn ob-quiet" disabled={locked||!change||change===layer}
        onClick={()=>update(change)}>{t(index?'停用所示':'启用所示')}</button>)}
    </div>}
    {!readOnly&&!full&&bulk.includes(null)&&<div className="ob-meta">{t('批量更改将超出 40 条上限，请缩小筛选范围。')}</div>}
    {full&&!readOnly&&<div className="ob-meta">{t('本层已达 40 条。删除自定义信源或恢复上层设置后可继续添加。')}</div>}
    {editor&&!editor.original&&form}
    <div className="obs-list">
      {shown.map(row=><React.Fragment key={sourceKey(row.url)}>
        {editor?.original?.url===row.url?form:<SourceRow {...{row,t,readOnly,locked,full}} own={row.scope===scope} approved={approved.has(row.url)}
          edit={()=>begin(row)} change={enabled=>update(enabled===null?replaceSource(layer,row,null):toggleSources(base,layer,[row],enabled))}/>}
      </React.Fragment>)}
      {!shown.length&&<div className="ob-meta">{t(needle?'没有匹配的信源':'还没有启用信源')}</div>}
    </div>
    <div className="ob-flex obs-save">
      {preview.problem&&<div className="obs-warning" role="alert">{t(preview.problem)}</div>}
      <span className="ob-meta ob-grow" role="status">{modified&&`${t('未保存')} · `}{counter(preview,t)}</span>
      {busy&&<progress aria-label={t('保存中…')}/>}
      {!readOnly&&<button type="button" className="ob-btn ob-primary" disabled={!canSave} onClick={commit}>{t(busy?'保存中…':'保存信源')}</button>}
    </div>
  </section>
}
