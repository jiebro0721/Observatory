import css from './forms.css'
import { Icon } from './icons.jsx'
import { budgetMax, budgetPresets } from '../server/budget.js'
import { budgetSummary, tierNames } from './budget.jsx'
import { SourceStatus } from './sources.jsx'

export const formEnglish = {
  '取消':'Cancel', '保存中…':'Saving…', '保存更改':'Save changes', '创建工程':'Create project',
  '工程名称':'Project name', '例如，勾股定理图解':'e.g. Visual proofs of the Pythagorean theorem',
  '工程目标':'Project goal', '选填':'Optional', '想收集哪些资料？':'What would you like to collect?',
  '面板模板':'Panel template', '默认面板 · 资料卡、概览与时间线':'Default panel · Cards, overview and timeline',
  '空白画布':'Blank canvas', '我的模板':'My templates',
  '直接进入面板编辑，不创建对话或调用 Agent。':'Start editing your panel without opening a chat or calling an Agent.',
  '标题':'Title', '摘要或笔记':'Summary or notes', '作者':'Author', '发布日期':'Publication date',
  '原件链接':'Source link', '图片链接':'Image link', '渠道':'Channel', '自动识别或手动填写':'Detect automatically or enter a name',
  '填写公开网址':'Enter a public URL', 'YYYY-MM-DD 或 ISO 时间':'YYYY-MM-DD or ISO timestamp',
  '标题、正文、原件或图片至少填一项。':'Add a title, text, source link or image link.',
  '保存资料':'Save record', '查看原件':'View source', '查看图片':'View image', '编辑资料':'Edit record',
  '收录于':'Added', '更新于':'Updated', '手动录入':'Manual entry', '手动编辑':'Manual edit',
  'Agent 收集':'Collected by Agent', '版本历史':'Version history', '初始版本':'Original version',
  '分组':'Group', '长期要求':'Standing instructions', '每轮都要遵守的整理要求':'How should the Agent organize each round?',
  '搜索预算':'Search budget', '续搜累计预算':'Cumulative search budget', '快速':'Quick', '标准':'Standard', '标准（默认）':'Standard (default)', '深度':'Deep', '自定义':'Custom',
  '查询':'Queries', '原文访问':'Page fetches', '搜索时长':'Search time', '搜索时长（分钟）':'Search time (min)', '分钟':'min',
  '已用尽':'Limit reached', '用时（分:秒）':'Time (min:sec)', '等待开始':'Queued',
  '适用于后续搜索和自动跟进。同批完全相同的查询只计一次，渠道新增上限另计。':'Applies to future searches and scheduled updates. Identical queries count once per batch. New records per channel are capped separately.',
  '每轮新增上限':'New records per round', '未设置上限的渠道不限量。重复、修订和手动录入不占名额。':'Channels without a limit are uncapped. Duplicates, revisions and manual entries do not count.',
  '添加渠道':'Add channel', '移除渠道':'Remove channel', '渠道名称':'Channel name', '上限':'Limit',
  '知乎':'Zhihu', 'B站':'Bilibili', '微信公众号':'WeChat Official Accounts', '我的笔记':'My notes',
  '请为每个渠道填写不同的名称。':'Enter a unique name for each channel.',
  '允许 Agent 使用':'Allow the Agent to use', '仅对本工程生效。取消勾选会保留已有组件和内容。':'Applies only to this project. Unchecked widgets and their contents stay in place.',
  '资料卡':'Cards', '时间线':'Timeline', '笔记':'Notes', '对照表':'Table', '保存设置':'Save settings',
  '频率':'Frequency', '单次执行':'Once', '每天':'Daily', '每周':'Weekly', '星期':'Day of week', '日期':'Date', '时间':'Time', '时区':'Time zone',
  '计划时间':'Scheduled for', '投递时间':'Delivered at',
  '请选择单次、每天或每周':'Choose once, daily or weekly.', '请填写有效日期（YYYY-MM-DD）':'Enter a valid date (YYYY-MM-DD).',
  '请在所选时区选择未来的日期和时间':'Choose a future date and time in the selected time zone.',
  '单次计划不支持立即运行，请修改计划时间':'One-time schedules cannot run on demand. Edit the scheduled time instead.',
  '单次计划已结束，如需再次跟进，请移除后新建计划':'This one-time schedule has ended. Remove it and create a new schedule for another follow-up.',
  '星期一':'Monday', '星期二':'Tuesday', '星期三':'Wednesday', '星期四':'Thursday',
  '星期五':'Friday', '星期六':'Saturday', '星期日':'Sunday', '自定义计划':'Custom schedule',
  '尚未设置计划':'No schedule yet', '下次运行':'Next run', '上次投递':'Last delivery',
  '已启用':'Active', '已暂停':'Paused', '已结束':'Ended', '执行中':'Running', '时间待定':'Time pending',
  '刷新状态':'Refresh status', '正在同步…':'Syncing…', '状态未同步，请刷新后重试。':'Could not sync the schedule. Refresh to try again.',
  '自动化对话已归档，请先在 DSH 恢复。':'Restore the archived automation chat in DSH first.',
  '创建计划':'Create schedule', '保存计划':'Save schedule', '修改时间':'Edit timing', '暂停':'Pause', '恢复':'Resume',
  '立即运行':'Run now', '移除计划':'Remove schedule', '确认移除':'Confirm removal',
  '移除 DSH 自动化任务？工程资料和对话会保留。':'Remove this DSH automation? Project records and chats will be kept.',
  '只在指定时间跟进一次，投递后计划自动结束。':'The Agent will follow up once at the scheduled time. The schedule ends after delivery.',
  '首次投递会新建专用对话，使用投递时的 DSH 默认模型。':'The first delivery opens a dedicated chat using the DSH default model at that time.',
  '单次计划已投递，Agent 仍在跟进。请稍后刷新状态。':'Delivered. The Agent is still working. Refresh the status shortly.',
  '调用 Agent 可能消耗模型额度。':'Calling the Agent may incur model charges.',
  '点击「立即运行」会调用 Agent，可能消耗模型额度。':'Run now calls the Agent immediately and may incur model charges.',
  '保存后仍会保持暂停。':'The schedule will stay paused after saving.',
  '已投递给 Agent，结果请查看运行记录。':'Sent to the Agent. Check the run history for results.',
  '处理中…':'Working…', '已移除计划':'Schedule removed', '已保存计划':'Schedule saved',
}

// The parent reports request errors. Keep the mounted controls and their drafts on failure.
function useRequest() {
  const pending = React.useRef(false)
  const mounted = React.useRef(true)
  const [busy, setBusy] = React.useState(false)
  React.useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])
  async function run(request, success, failure) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    try {
      const result = await request()
      if (mounted.current) success?.(result)
    } catch (error) {
      if (mounted.current) failure?.(error)
    } finally {
      pending.current = false
      if (mounted.current) setBusy(false)
    }
  }
  return {busy, run}
}

function Field({label, icon, optional, rows, children, ...props}) {
  const Control = rows ? 'textarea' : 'input'
  return <label className="obf-field">
    <span className="obf-label">{icon && <Icon name={icon} size={14}/>}{label}{optional && <small>{optional}</small>}</span>
    {children ?? <Control className="ob-field" rows={rows} {...props}/>}
  </label>
}

function SaveForm({t, close, submit, save, children}) {
  const {busy, run} = useRequest()
  return <form autoComplete="off" onKeyDown={event=>{
    if(event.key==='Enter'&&(event.nativeEvent.isComposing||event.nativeEvent.keyCode===229))event.preventDefault()
  }} onSubmit={event => {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    run(() => save(data, form), result => { if (result !== false) close?.() })
  }} aria-busy={busy}>
    <fieldset className="obf-stack" disabled={busy}>
      {children}
      <div className="obf-actions">
        {busy && <progress aria-label={t('保存中…')}/>}
        <button type="submit" className="ob-btn ob-primary">{busy ? t('保存中…') : submit}</button>
      </div>
    </fieldset>
  </form>
}

const read = (data, keys) => Object.fromEntries(keys.map(key => [key, data.get(key).trim()]))

function ProjectName({t, project}) {
  return <Field label={t('工程名称')} name="title" defaultValue={project?.title} maxLength={120} required
    pattern=".*\S.*" autoFocus placeholder={t('例如，勾股定理图解')}/>
}

function Manual({t, create, library, value, side, binding}) {
  const templates = library?.templates ?? []
  const goal = typeof value === 'string' ? value : ''
  const title = Array.from(goal.trim().split(/\r?\n/,1)[0]).slice(0,42).join('')
  return <SaveForm t={t} submit={t(side&&binding?'创建并切换工程':'创建工程')} save={data => create(read(data, ['title','goal','template']))}>
    <ProjectName t={t} project={{title}}/>
    <Field label={t('工程目标')} optional={t('选填')} name="goal" defaultValue={goal} rows={3} maxLength={16000} placeholder={t('想收集哪些资料？')}/>
    <Field label={t('面板模板')} icon="book">
      <select name="template" className="ob-field" defaultValue="default">
        <option value="default">{t('默认面板 · 资料卡、概览与时间线')}</option>
        <option value="blank">{t('空白画布')}</option>
        {!!templates.length && <optgroup label={t('我的模板')}>{templates.map(({id,title}) =>
          <option key={id} value={id}>{title}</option>)}</optgroup>}
      </select>
    </Field>
    <div className="obf-hint">{t(side?'创建后在本对话使用，直接进入面板编辑。不会调用 Agent。':'直接进入面板编辑，不创建对话或调用 Agent。')}</div>
    {side&&binding&&<p className="obf-hint">{t('本对话当前关联')} <strong>{binding.title}</strong> · {binding.code}。{t('切换后，原工程在本对话中的任务权限会撤销，草稿里的原工程引用也会失效。')}</p>}
  </SaveForm>
}

function RecordEditor({t, act, value, close}) {
  const [empty, setEmpty] = React.useState(false)
  const fields = ['title','text','url','image','author','channel','date']
  const field = name => ({name, defaultValue:value?.[name] ?? ''})
  const link = {type:'url', maxLength:8192, placeholder:t('填写公开网址'), spellCheck:false}
  return <SaveForm t={t} close={close} submit={value ? t('保存更改') : t('保存资料')} save={(data, form) => {
    const item = read(data, fields)
    if (!item.title && !item.text && !item.url && !item.image) {
      setEmpty(true)
      form.elements.namedItem('title').focus()
      return false
    }
    if (value) item.id = value.id
    return act({action:'record', item})
  }}>
    <div className="obf-stack" onInput={() => setEmpty(false)}>
      <Field label={t('标题')} {...field('title')} maxLength={240} autoFocus/>
      <Field label={t('摘要或笔记')} {...field('text')} rows={5} maxLength={12000}/>
      <Field label={t('原件链接')} icon="link" {...field('url')} {...link}/>
      <Field label={t('图片链接')} icon="image" {...field('image')} {...link}/>
      {empty && <div className="obf-error" role="alert">{t('标题、正文、原件或图片至少填一项。')}</div>}
    </div>
    <div className="obf-pair">
      <Field label={t('作者')} {...field('author')} maxLength={240}/>
      <Field label={t('渠道')} {...field('channel')} maxLength={256} placeholder={t('自动识别或手动填写')}/>
    </div>
    <Field label={t('发布日期')} {...field('date')} maxLength={64} placeholder={t('YYYY-MM-DD 或 ISO 时间')}/>
  </SaveForm>
}

function timestamp(value, timeZone) {
  if (value == null) return ''
  try {
    return new Intl.DateTimeFormat(undefined, {dateStyle:'medium', timeStyle:'short', timeZone:timeZone || undefined}).format(new Date(value))
  } catch { return String(value) }
}

function Source({url, label, icon}) {
  if (!/^https?:\/\//i.test(url)) return null
  return <a className="obf-link" href={url} target="_blank" rel="noopener noreferrer">
    <Icon name={icon} size={15}/>{label}<Icon name="external" size={12}/>
  </a>
}

function Entry({t, item}) {
  const {title, channel, author, date, text, image, url} = item
  return <article className="obf-entry">
    {title && <h3>{title}</h3>}
    {React.isValidElement(item.illustration)&&item.illustration}
    <div className="obf-meta">{[channel === '我的笔记' ? t('我的笔记') : channel, author, date].filter(Boolean).map((part,i) => <span key={i}>{part}</span>)}</div>
    {(url || image) && <div className="obf-row">
      <Source url={url} label={t('查看原件')} icon="link"/>
      <Source url={image} label={t('查看图片')} icon="image"/>
    </div>}
    {text && <div className="obf-copy">{text}</div>}
  </article>
}

function Detail({t, value, open, readOnly}) {
  const history = value.history ?? []
  const by = item => item.manual ? (item.created === item.updated ? t('手动录入') : t('手动编辑')) : t('Agent 收集')
  return <div className="obf-stack">
    <Entry t={t} item={value}/>
    <div className="obf-meta"><span>{by(value)}</span><span>{t('收录于')} {timestamp(value.created)}</span>
      {value.created !== value.updated && <span>{t('更新于')} {timestamp(value.updated)}</span>}
    </div>
    {!!history.length && <section className="obf-section">
      <strong>{t('版本历史')} <small>{history.length}</small></strong>
      {history.slice().reverse().map((item,i) => <details className="obf-history" key={i}>
        <summary>{timestamp(item.updated)} · {by(item)} {i === history.length-1 && <small>{t('初始版本')}</small>}</summary>
        <Entry item={item} t={t}/>
      </details>)}
    </section>}
    {!readOnly && <div className="obf-actions">
      <button type="button" className="ob-btn" onClick={() => open('record',value)}>{t('编辑资料')}</button>
    </div>}
  </div>
}

const budgetFields = {queries:'查询', fetches:'原文访问', minutes:'搜索时长（分钟）'}

function SearchBudget({t, budget}) {
  const [tier, setTier] = React.useState(budget?.tier ?? 'standard')
  const [custom, setCustom] = React.useState(budget?.tier === 'custom' ? budget : null)
  return <section className="obf-section">
    <Field label={t('搜索预算')} icon="clock">
      <select className="ob-field" name="budgetTier" value={tier} onChange={event => {
        const next = event.target.value
        if (next === 'custom' && !custom) setCustom(budgetPresets[tier])
        setTier(next)
      }}>
        {Object.entries(tierNames).map(([id,label]) => <option key={id} value={id}>{t(id === 'standard' ? '标准（默认）' : label)}</option>)}
      </select>
    </Field>
    {tier === 'custom' ? <div className="obf-budget">
      {Object.entries(budgetFields).map(([key,label]) => <Field key={key} label={t(label)} optional={`1–${budgetMax[key]}`}
        name={key} type="number" min={1} max={budgetMax[key]} step={1} required value={custom[key]}
        onChange={event => setCustom({...custom,[key]:event.target.value})}/>)}
    </div> : <strong>{budgetSummary(budgetPresets[tier], t)}</strong>}
    <div className="obf-hint">{t('适用于后续搜索和自动跟进。同批完全相同的查询只计一次，渠道新增上限另计。')}</div>
  </section>
}

function Limits({t, limits, duplicate, clearError}) {
  const [rows, setRows] = React.useState(() => Object.entries(limits ?? {}).map(([channel,limit],id) => ({channel,limit,id})))
  const serial = React.useRef(rows.length)
  const list = React.useId()
  return <section className="obf-section" onInput={clearError}>
    <strong>{t('每轮新增上限')}</strong>
    <div className="obf-hint">{t('未设置上限的渠道不限量。重复、修订和手动录入不占名额。')}</div>
    <datalist id={list}>
      <option value="知乎" label={t('知乎')}/><option value="B站" label={t('B站')}/>
      <option value="微信公众号" label={t('微信公众号')}/><option value="GitHub"/><option value="YouTube"/><option value="X"/>
    </datalist>
    {!!rows.length && <div className="obf-limit obf-hint" aria-hidden="true"><span>{t('渠道名称')}</span><span>{t('上限')}</span></div>}
    {rows.map(({channel,limit,id},i) => <div className="obf-limit" key={id}>
      <input className="ob-field" aria-label={`${t('渠道名称')} ${i+1}`} name="channel" defaultValue={channel} list={list}
        autoFocus={!channel} placeholder={t('知乎')} maxLength={256} required pattern=".*\S.*"/>
      <input className="ob-field" aria-label={`${t('上限')} ${i+1}`} name="limit" defaultValue={limit} type="number" min={1} max={1000} required/>
      <button type="button" className="ob-btn ob-quiet obf-delete" aria-label={`${t('移除渠道')} ${i+1}`} title={t('移除渠道')}
        onClick={() => { clearError(); setRows(rows.filter(row => row.id !== id)) }}><Icon name="trash" size={15}/></button>
    </div>)}
    {duplicate && <div className="obf-error" role="alert">{t('请为每个渠道填写不同的名称。')}</div>}
    <button type="button" className="ob-btn ob-quiet obf-add" onClick={() => setRows([...rows,{channel:'',limit:10,id:serial.current++}])}>
      <Icon name="plus" size={14}/>{t('添加渠道')}
    </button>
  </section>
}

function Permissions({t, project, library}) {
  const choices = new Map([['cards',t('资料卡')],['overview',t('资料概览')],['path',t('路径图')],['timeline',t('时间线')],['notes',t('便签')],['table',t('对照表')]])
  for (const component of library?.components ?? []) choices.set(component.id, component.title)
  for (const widget of project.layout?.widgets ?? []) {
    if (!choices.has(widget.type)) choices.set(widget.type, widget.component?.title || widget.title)
  }
  return <section className="obf-section">
    <strong>{t('允许 Agent 使用')}</strong>
    <div className="obf-hint">{t('仅对本工程生效。取消勾选会保留已有组件和内容。')}</div>
    <div className="obf-choices">
      {[...choices].map(([id,label]) => <label key={id} className="obf-choice">
        <input type="checkbox" name="allowed" value={id} defaultChecked={project.allowed?.includes(id)}/>
        <span>{label}</span>
      </label>)}
    </div>
    <label className="obf-choice"><input type="checkbox" name="allowAgentComponents" defaultChecked={project.allowAgentComponents===true}/>
      <strong>{t('允许 Agent 创建新组件')}</strong></label>
    <div className="obf-hint">{t('授权任务中可直接在本工程试用新设计，并存入个人库。组件交互无法访问网络或本地文件。')}</div>
  </section>
}

function Settings({t, act, project, library, close, open, value}) {
  const [duplicate, setDuplicate] = React.useState(false)
  return <SaveForm t={t} close={close} submit={t('保存设置')} save={(data,form) => {
    const counts = data.getAll('limit')
    const limits = new Map()
    for (const [i, channel] of data.getAll('channel').entries()) {
      const key = channel.normalize('NFKC').trim()
      if (limits.has(key)) {
        setDuplicate(true)
        form.querySelectorAll('[name=channel]')[i].focus()
        return false
      }
      limits.set(key, Number(counts[i]))
    }
    const budget = {tier:data.get('budgetTier')}
    if (budget.tier === 'custom') for (const key of Object.keys(budgetFields)) budget[key] = Number(data.get(key))
    return act({action:'settings', ...read(data,['title','goal','group','instructions']), budget,
      limits:Object.fromEntries(limits), allowed:data.getAll('allowed'),allowAgentComponents:data.has('allowAgentComponents')})
  }}>
    <div className="obf-pair">
      <ProjectName t={t} project={project}/>
      <Field label={t('分组')} name="group" defaultValue={project.group} maxLength={60}/>
    </div>
    <Field label={t('工程目标')} name="goal" defaultValue={project.goal} maxLength={16000} rows={3} required/>
    <Field label={t('长期要求')} name="instructions" defaultValue={project.instructions} maxLength={4000} rows={3} placeholder={t('每轮都要遵守的整理要求')}/>
    <SourceStatus {...{t, project, library}} onOpen={() => open('sources',value)}/>
    <SearchBudget t={t} budget={project.budget}/>
    <Limits t={t} limits={project.limits} duplicate={duplicate} clearError={() => setDuplicate(false)}/>
    <Permissions t={t} project={project} library={library}/>
  </SaveForm>
}

function weekdays(t) {
  return [t('星期一'),t('星期二'),t('星期三'),t('星期四'),t('星期五'),t('星期六'),t('星期日')]
}

const oneShot = frequency => frequency === 'at' || frequency === 'after'

function Timing({t, routine, busy, cancel, save}) {
  const [frequency, setFrequency] = React.useState(oneShot(routine?.frequency) ? 'at' : routine?.frequency === 'weekly' ? 'weekly' : 'daily')
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone
  const zone = routine?.timeZone || (localZone?.includes('/') ? localZone : 'UTC')
  const zones = React.useMemo(() => [...new Set([zone,'UTC',...(Intl.supportedValuesOf?.('timeZone') ?? [])])], [zone])
  const list = React.useId()
  return <form onSubmit={event => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    save({frequency, ...read(data, ['time','timeZone']), ...(frequency === 'at' ? read(data, ['date']) : {day:Number(data.get('day') || 1)})})
  }}>
    <fieldset className="obf-stack" disabled={busy}>
      <div className="obf-timing">
        <Field label={t('频率')}>
          <select className="ob-field" name="frequency" value={frequency} onChange={event => setFrequency(event.target.value)}>
            <option value="daily">{t('每天')}</option><option value="weekly">{t('每周')}</option>
            <option value="at">{t('单次执行')}</option>
          </select>
        </Field>
        {frequency === 'at' && <Field label={t('日期')} type="date" name="date" defaultValue={routine?.date} required/>}
        {frequency === 'weekly' && <Field label={t('星期')}>
          <select className="ob-field" name="day" defaultValue={routine?.day || 1}>
            {weekdays(t).map((label,i) => <option key={i} value={i+1}>{label}</option>)}
          </select>
        </Field>}
        <Field label={t('时间')} type="time" name="time" defaultValue={routine?.time?.slice(0,5) || '09:00'} required/>
      </div>
      <Field label={t('时区')} name="timeZone" list={list} defaultValue={zone} spellCheck={false} required/>
      <datalist id={list}>{zones.map(value => <option key={value} value={value}/>)}</datalist>
      <div className="obf-hint">
        {frequency === 'at' && <strong>{t('只在指定时间跟进一次，投递后计划自动结束。')}</strong>}
        <div>{!routine?.lastDelivery && t('首次投递会新建专用对话，使用投递时的 DSH 默认模型。')} {t('调用 Agent 可能消耗模型额度。')}</div>
        {routine?.status === 'paused' && <div>{t('保存后仍会保持暂停。')}</div>}
      </div>
      <div className="obf-actions">
        {routine && <button type="button" className="ob-btn ob-quiet" onClick={cancel}>{t('取消')}</button>}
        <button type="submit" className="ob-btn ob-primary">{routine ? t('保存计划') : t('创建计划')}</button>
      </div>
    </fieldset>
  </form>
}

function ScheduleStatus({t, routine, sync, busy, refresh}) {
  const {active,status,timeZone,frequency,day,weekdays:days,time,scheduledAt,lastDelivery,executionActive} = routine ?? {}
  const labels = weekdays(t)
  const weekly = (days?.length ? days : [day]).map(n => labels[n-1]).filter(Boolean).join(' / ')
  const once = oneShot(frequency)
  const repeat = once ? t('单次执行') : frequency === 'daily' ? t('每天') : frequency === 'weekly' ? weekly || t('每周') : t('自定义计划')
  const state = !routine ? t('尚未设置计划') : active ? t('已启用') : status === 'paused' ? t('已暂停') : t('已结束')
  return <section className="obf-status">
    <div className="obf-row">
      <strong className="obf-label"><Icon name="clock" size={16}/>{sync === 'loading' ? t('正在同步…') : state}</strong>
      {executionActive && <span className="obf-live">{t('执行中')}</span>}
      {(routine || sync === 'failed') && <button className="ob-btn ob-quiet obf-refresh" type="button" disabled={busy} onClick={refresh}>{t('刷新状态')}</button>}
    </div>
    {routine && <>
      <div className="obf-meta"><span>{repeat} {!once && time}</span>{timeZone && <span>{timeZone}</span>}</div>
      <dl className="obf-dates">
        {(active || once) && <div><dt>{t(once ? '计划时间' : '下次运行')}</dt><dd>{timestamp(scheduledAt,timeZone) || t('时间待定')}</dd></div>}
        {lastDelivery?.deliveredAt && <div><dt>{t(once ? '投递时间' : '上次投递')}</dt><dd>{timestamp(lastDelivery.deliveredAt,timeZone)}</dd></div>}
      </dl>
      {routine.targetArchived && <div className="obf-error">{t('自动化对话已归档，请先在 DSH 恢复。')}</div>}
    </>}
  </section>
}

function Routine({t, project, schedule}) {
  const [routine, setRoutine] = React.useState(project.routine ?? null)
  const once = oneShot(routine?.frequency)
  const ended = once && routine.status === 'ended'
  const [sync, setSync] = React.useState('loading')
  const [mode, setMode] = React.useState('')
  const [notice, setNotice] = React.useState('')
  const {busy, run} = useRequest()
  function request(operation, timing) {
    setNotice('')
    if (operation === 'view') setSync('loading')
    const expected = operation === 'view' ? {} : {
      expectedRoutineId: routine?.id ?? null, expectedUpdatedAt: routine?.updatedAt ?? null,
    }
    run(() => schedule({operation, ...timing, ...expected}), result => {
      setRoutine(result)
      setSync('ready')
      setMode('')
      if (operation === 'run') setNotice(t('已投递给 Agent，结果请查看运行记录。'))
      if (operation === 'remove') setNotice(t('已移除计划'))
      if (operation === 'create') setNotice(t('已保存计划'))
    }, error => {
      if (operation === 'view' || /^DSH 任务已(?:被修改|删除)/.test(error?.message)) {
        setMode('')
        setSync('failed')
      }
    })
  }
  // The parent refreshes project in the background. Only sync on mount or explicit refresh.
  React.useEffect(() => { request('view') }, [])
  return <div className="obf-stack" aria-busy={busy}>
    <ScheduleStatus t={t} routine={routine} sync={sync} busy={busy || !!mode} refresh={() => request('view')}/>
    {busy && <progress aria-label={t('处理中…')}/>}
    {sync === 'failed' && <div role="alert" className="obf-error">{t('状态未同步，请刷新后重试。')}</div>}
    {notice && <div role="status" className="obf-label"><Icon name="check" size={15}/>{notice}</div>}
    {sync === 'ready' && (!routine || mode === 'edit' ?
      <Timing t={t} routine={routine} busy={busy} cancel={() => setMode('')} save={timing => request('create',timing)}/>
      : mode === 'remove' ? <fieldset className="obf-stack" disabled={busy}>
        <strong>{t('移除 DSH 自动化任务？工程资料和对话会保留。')}</strong>
        <div className="obf-actions">
          <button type="button" autoFocus className="ob-btn ob-quiet" onClick={() => setMode('')}>{t('取消')}</button>
          <button type="button" className="ob-btn obf-danger" onClick={() => request('remove')}><Icon name="trash" size={14}/>{t('确认移除')}</button>
        </div>
      </fieldset> : <fieldset className="obf-stack" disabled={busy}>
        {!ended && <div className="obf-row">
          <button type="button" className="ob-btn" disabled={routine.targetArchived} onClick={() => { setNotice(''); setMode('edit') }}>{t('修改时间')}</button>
          {(routine.active || routine.status === 'paused') &&
            <button type="button" className="ob-btn" disabled={!routine.active && routine.targetArchived}
              onClick={() => request(routine.active ? 'pause' : 'resume')}>{routine.active ? t('暂停') : t('恢复')}</button>}
        </div>}
        <div className="obf-hint">{t(ended && routine.executionActive ? '单次计划已投递，Agent 仍在跟进。请稍后刷新状态。'
          : ended ? '单次计划已结束，如需再次跟进，请移除后新建计划'
          : once ? '只在指定时间跟进一次，投递后计划自动结束。' : '点击「立即运行」会调用 Agent，可能消耗模型额度。')}</div>
        <div className="obf-actions">
          <button type="button" className="ob-btn ob-quiet obf-danger" disabled={once && routine.executionActive} onClick={() => { setNotice(''); setMode('remove') }}>
            <Icon name="trash" size={14}/>{t('移除计划')}
          </button>
          {!once && <button type="button" className="ob-btn ob-primary" disabled={routine.targetArchived || routine.executionActive}
            onClick={() => request('run')}>{t('立即运行')}</button>}
        </div>
      </fieldset>)}
  </div>
}

const modes = {manual:Manual, record:RecordEditor, detail:Detail, settings:Settings, routine:Routine}

export function Forms({mode, value, t, project, library, act, create, schedule, close, open, readOnly, side, binding}) {
  const View = modes[mode]
  return <div className="obf-scope">
    <style>{css}</style>
    <View key={`${mode}/${project?.id}/${value?.id}`} {...{value,t,project,library,act,create,schedule,close,open,readOnly,side,binding}}/>
  </div>
}
