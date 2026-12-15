// React comes from the DSH client factory. Both editors live inside the workbench modal.
function useOperation(t) {
  const lock = React.useRef(false)
  const [job, setJob] = React.useState({})

  async function run(name, work) {
    if (lock.current) return
    lock.current = true
    setJob({ name, busy: true })
    try {
      await work()
      setJob({})
    } catch (error) {
      // A credential service error must never echo the submitted token.
      const message = name === 'grant'
        ? t('授权失败，请检查令牌、仓库权限和 DSH 凭据服务。')
        : error?.message || t('操作失败，请重试。')
      setJob({ name, message })
    } finally {
      lock.current = false
    }
  }

  function feedback(...names) {
    if (!names.includes(job.name)) return null
    return job.busy
      ? <div className="row small muted" role="status"><progress aria-label={t('处理中…')} />{t('处理中…')}</div>
      : <div className="error small" role="alert">{job.message}</div>
  }

  return { run, feedback, busy: !!job.busy, clear: () => setJob({}) }
}

function useFields(initial, busy) {
  const [values, setValues] = React.useState(initial)
  const change = patch => setValues(previous => ({ ...previous, ...patch }))
  const field = name => ({
    name, disabled: busy, value: values[name] ?? '',
    onChange: event => change({ [name]: event.target.value }),
  })
  return { values, change, field }
}

function topicFields(plan) {
  return {
    title: plan.title ?? '', goal: plan.goal ?? '', mode: plan.mode ?? 'watch',
    interval: plan.interval ?? 1440, days: plan.days ?? 30,
    exclude: plan.exclude ?? '', notify: plan.notify ?? '',
    group: plan.group ?? '', instructions: plan.instructions ?? '',
  }
}

function topicDefaults(topic, initial) {
  if (!topic) return { goal: initial ?? '', auto: true, discoverOnRun: true, resident: false }
  return {
    ...topicFields(topic), auto: topic.auto === true,
    route:topic.route??null,
    discoverOnRun: topic.auto === true && topic.discoverOnRun === true,
    resident: topic.resident === true && Number(topic.interval) > 0,
  }
}

function topicRequest(topic, values, choices, manual) {
  const fields = topicFields(values)
  for (const key of ['title', 'goal', 'exclude', 'notify', 'instructions', 'group']) {
    fields[key] = fields[key].trim()
  }
  fields.days = Number(fields.days)
  fields.interval = Number(fields.interval)
  fields.auto = values.auto === true
  fields.route=values.route??null
  fields.discoverOnRun = fields.auto && values.discoverOnRun === true
  fields.resident = fields.interval > 0 && values.resident === true
  if (topic) return { action: 'update', topic: topic.id, ...fields }

  const sources = new Map()
  for (const { selected, url, kind, title } of choices) {
    if (selected) sources.set(url, { url, ...(kind && { kind }), ...(title && { title }) })
  }
  for (const line of manual.split(/\r?\n/)) {
    const url = line.trim()
    if (url && !sources.has(url)) sources.set(url, { url })
  }
  return { action: 'create', ...fields, sources: [...sources.values()] }
}

function Interval({ values, field, change, busy, t }) {
  const choices = [
    [0, t('手动检查')], [60, t('每小时')], [360, t('每 6 小时')],
    [720, t('每 12 小时')], [1440, t('每天')], [10080, t('每周')], [43200, t('每 30 天')],
  ]
  const [custom, setCustom] = React.useState(() => !choices.some(([n]) => n === Number(values.interval)))
  return <>
    <label className="grow">{t('检查频率')}
      <select disabled={busy} value={custom ? 'custom' : values.interval} onChange={event => {
        const value = event.target.value
        setCustom(value === 'custom')
        change({ interval: value === 'custom' ? '' : Number(value), ...(value === '0' && { resident: false }) })
      }}>
        {choices.map(([n, label]) => <option key={n} value={n}>{label}</option>)}
        <option value="custom">{t('自定义')}</option>
      </select>
    </label>
    {custom && <label className="grow">{t('间隔（分钟）')}
      <input {...field('interval')} type="number" required min="15" max="525600" step="1" />
    </label>}
  </>
}

export function ModelPicker({model,route,onChange,call,t}) {
  const [catalog,set]=React.useState(null), [error,fail]=React.useState(''), [tries,retry]=React.useState(0)
  React.useEffect(()=>{
    let active=true
    fail('')
    call({action:'models'}).then(result=>{if(active)set(result)},e=>{if(active)fail(e.message)})
    return ()=>{active=false}
  },[tries,call])
  const groups=catalog?.groups||[]
  const option=groups.find(g=>g.id===route?.provider)?.models.find(m=>m.id===route?.model)
  const identity=[model?.provider,model?.model,model?.effort].filter(Boolean).join(' · ')
  const key=route?JSON.stringify([route.provider,route.model]):''
  return <div className="stack picker">
    <div className="row"><label className="grow">{t('专题模型')}
      <select aria-label={t('专题模型')} value={key} onChange={e=>{
        if(!e.target.value) return onChange(null)
        const [provider,model]=JSON.parse(e.target.value)
        onChange({provider,model})
      }}>
        <option value="">{t('跟随 DSH 默认')} · {identity||t('未配置')}</option>
        {route&&!option&&<option value={key}>{route.provider} · {route.model}</option>}
        {groups.map(g=><optgroup key={g.id} label={g.name||g.id}>{g.models.map(m=><option key={m.id} value={JSON.stringify([g.id,m.id])}>{g.name||g.id} · {m.name||m.id}</option>)}</optgroup>)}
      </select></label>
      {option?.efforts?.length>0&&<label>{t('推理强度')}<select value={route?.effort||''} onChange={e=>onChange({provider:route.provider,model:route.model,...(e.target.value?{effort:e.target.value}:{})})}>
        <option value="">{t('模型默认')} {option.defaultEffort}</option>{option.efforts.map(e=><option key={e.id} value={e.id}>{e.name||e.id}</option>)}
      </select></label>}
    </div>
    {!catalog&&!error&&<progress aria-label={t('读取模型列表')}/>}
    {(error||catalog?.failures>0||catalog&&!groups.length||route&&catalog&&!option)&&<div className="row small warn">{error||(route&&!option?'之前选择的模型当前不可用。':'部分服务商没有返回可选模型。')}<button type="button" onClick={()=>retry(tries+1)}>{t('重试')}</button></div>}
    <div className="muted small">{t('用于检索规划、整理和追问。仅对本专题生效，不会改动 DSH 默认模型。')}</div>
  </div>
}

function ModelConsent({ model, values, change, busy, t }) {
  return <div className="box">
    <label className="row">
      <input type="checkbox" checked={values.auto} disabled={busy} onChange={event => {
        const auto = event.target.checked
        change({ auto, discoverOnRun: auto && values.discoverOnRun })
      }} />
      {t('用所选模型自动整理新证据')}
    </label>
    <label className="row">
      <input type="checkbox" checked={values.discoverOnRun} disabled={busy || !values.auto}
        onChange={event => change({ discoverOnRun: event.target.checked })} />
      {t('每轮联网找源')}
      <span className="small muted">{values.discoverOnRun
        ? t('模型拟定检索词，最多再读前 3 个公开信源。') : t('仅检查指定信源。')}</span>
    </label>
    {values.auto && <>
      <div className="small muted">{t('专题问题、整理指令和公开正文摘录会发送给所选模型。不继承会话设置、上下文或工具权限。')}</div>
      <div className="small warn">{values.discoverOnRun
        ? t('检索词会发送给搜索服务商。每轮最多调用模型 2 次、检索 1 次，可能收费。')
        : t('每轮最多调用模型 1 次，可能收费。')}</div>
      {!model?.available && !values.route && <div className="small warn">{t('默认模型当前不可用。')}</div>}
      {values.discoverOnRun && !model?.search && <div className="small warn">{t('DSH 检索当前不可用。')}</div>}
    </>}
  </div>
}

function Candidates({ choices, setChoices, manual, setManual, busy, t }) {
  return <div className="stack">
    {choices.length > 0 && <details className="box" open>
      <summary>{t('候选信源')} · {t('已选')} {choices.filter(item => item.selected).length} / {choices.length}</summary>
      <div className="stack">
        {choices.map(item => <label key={item.url} className="row">
          <input type="checkbox" disabled={busy} checked={!!item.selected} onChange={event => {
            const selected = event.target.checked
            setChoices(list => list.map(entry => entry.url === item.url ? { ...entry, selected } : entry))
          }} />
          <span className="grow">
            <bdi>{item.title || item.url}</bdi>
            {item.title && <><br /><bdi dir="ltr" className="small muted">{item.url}</bdi></>}
            {item.reason && <><br /><bdi className="small muted">{item.reason}</bdi></>}
          </span>
        </label>)}
      </div>
    </details>}
    <label>{t('手动添加信源')}
      <textarea disabled={busy} rows={2} dir="ltr" spellCheck={false} value={manual}
        placeholder={t('每行一个网址，自动识别类型')} onChange={event => setManual(event.target.value)} />
    </label>
  </div>
}

export function TopicForm({ topic, initial, model, call, done, t }) {
  const { run, feedback, busy } = useOperation(t)
  const { values, change, field } = useFields(() => topicDefaults(topic, initial), busy)
  const [choices, setChoices] = React.useState(null)
  const [manual, setManual] = React.useState('')
  const [searchNote, setSearchNote] = React.useState('')
  const ready = !!topic || choices !== null
  const question = values.goal.trim()
  const scheduled = Number(values.interval) > 0

  function plan(discover) {
    if (!question || (discover && !model?.search)) return
    run('plan', async () => {
      setSearchNote('')
      const result = await call({ action: 'plan', question, ...(discover && { discover: true,route:values.route??null }) })
      // A later search only appends choices. Keep edits and explicit opt-outs intact.
      const next = new Map((choices || []).map(item => [item.url, item]))
      const previous = next.size
      for (const item of result.sources) if (!next.has(item.url)) next.set(item.url, item)
      if (!ready) change(topicFields(result))
      setChoices([...next.values()])
      if (discover) setSearchNote(next.size === previous ? t('没有新的候选信源') : `${t('新增候选信源')} ${next.size - previous}`)
    })
  }

  function submit(event) {
    event.preventDefault()
    if (!ready) return plan(false)
    run('save', async () => {
      const request = topicRequest(topic, values, choices, manual)
      if (!request.goal || !request.title) throw new Error(t('请填写专题名称和关注问题。'))
      if (!topic && !request.discoverOnRun && !request.sources.length) {
        throw new Error(t('请指定至少一个信源，或开启每轮联网找源。'))
      }
      await done(await call(request))
    })
  }

  return <form className="stack" onSubmit={submit} aria-busy={busy}>
    {ready && <label>{t('专题名称')}<input {...field('title')} required maxLength={200} /></label>}
    <label>{t('关注问题')}
      <textarea {...field('goal')} rows={ready ? 2 : 4} required maxLength={4000}
        placeholder={t('例如，跟踪这个仓库的 Windows 离线支持，每天检查一次')} />
    </label>
    {ready && <>
      <ModelPicker model={model} route={values.route} onChange={route=>change({route})} call={call} t={t}/>
      <div className="row">
        <label className="grow">{t('专题模式')}
          <select {...field('mode')}>
            <option value="watch">{t('跟踪进展')}</option>
            <option value="study">{t('深入学习')}</option>
          </select>
        </label>
        <Interval {...{ values, field, change, busy, t }} />
        <label className="grow">{t('回看天数')}<input {...field('days')} type="number" min="1" max="3650" step="1" required /></label>
      </div>
      <div>
        <label className="row">
          <input type="checkbox" disabled={busy || !scheduled} checked={scheduled && values.resident}
            onChange={event => change({ resident: event.target.checked })} />
          {t('DSH 在线期间也按频率运行')}
        </label>
        <div className="small muted">{values.interval === '' ? t('请填写 15 到 525600 分钟的间隔。')
          : !scheduled ? (topic ? t('仅手动运行。') : t('首次运行后仅手动运行。')) : values.resident
          ? t('打开或重连时检查到期专题，在线期间继续按期运行。')
          : t('仅在打开或重连 DSH 时运行到期专题，也可随时手动运行。')}</div>
      </div>
      <ModelConsent {...{ model, values, change, busy, t }} />
    </>}
    {!topic && <>
      <div className="row">
        {!ready && <button className="primary" type="submit" disabled={busy || !question}>{t('生成计划（免费）')}</button>}
        <button type="button" disabled={busy || !question || !model?.search} onClick={() => plan(true)}>{t('DSH 联网找源（本次）')}</button>
        {searchNote && <span role="status" className="muted small">{searchNote}</span>}
      </div>
      <div className="muted small">{model?.search
        ? t('本次找源会将问题发送给 DSH 配置的检索服务，可能计费。')
        : t('DSH 检索不可用，可手动添加信源。')}</div>
      {feedback('plan')}
      {ready && <Candidates {...{ choices, setChoices, manual, setManual, busy, t }} />}
    </>}
    {ready && <>
      <div className="row">
        <label className="grow">{t('排除关键词')}<input {...field('exclude')} maxLength={500} /></label>
        <label className="grow">{t('站内提醒关键词')}<input {...field('notify')} maxLength={500} /></label>
      </div>
      <div className="small muted">{t('逗号分隔，命中任一词即生效，留空关闭。提醒只匹配文字，不核实事实。')}</div>
      <details>
        <summary>{t('高级选项 · 分组与整理指令')}</summary>
        <div className="stack">
          <label>{t('分组')}<input {...field('group')} maxLength={80} /></label>
          <label>{t('专题整理指令')}<textarea {...field('instructions')} rows={3} maxLength={4000}
            placeholder={t('例如，将官方声明和实际测试分开列出')} /></label>
        </div>
      </details>
      {feedback('save')}
      <div className="row submit-strip"><span className="grow small muted">{values.auto?(values.discoverOnRun?'模型与检索 · 可能计费':'模型整理 · 可能计费'):'只在本机比对'}</span><button type="submit" className="primary" disabled={busy}>{topic ? t('保存修改') : t('创建并立即运行')}</button></div>
    </>}
  </form>
}

const maxBytes = 1024 * 1024

function checkText(content, t) {
  if (content.length > maxBytes || new TextEncoder().encode(content).byteLength > maxBytes) {
    throw new Error(t('文本超过 1 MiB，请分批导入。'))
  }
  if (!content.trim()) throw new Error(t('请先粘贴或选择文本。'))
  if (/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(content)) throw new Error(t('只支持 UTF-8 字幕或纯文本文件。'))
}

function detectText(content) {
  if (/^\s*WEBVTT(?:\s|$)/.test(content)) return 'vtt'
  if (/^\s*(?:\d+[ \t]*\r?\n)?\d{2,3}:\d\d:\d\d[,.]\d{3}\s+-->/.test(content)) return 'srt'
  return 'text'
}

async function readTextFile(file, previousFormat, t) {
  const ext = file.name.split('.').pop().toLowerCase()
  if (!['srt', 'vtt', 'txt'].includes(ext) && file.type !== 'text/plain') {
    throw new Error(t('只支持 UTF-8 字幕或纯文本文件。'))
  }
  if (file.size > maxBytes) throw new Error(t('文本超过 1 MiB，请分批导入。'))
  let content
  try {
    content = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
  } catch {
    throw new Error(t('只支持 UTF-8 字幕或纯文本文件。'))
  }
  checkText(content, t)
  const format = ext === 'vtt' || ext === 'srt' ? ext
    : previousFormat === 'pdf' || previousFormat === 'frame' ? previousFormat : detectText(content)
  return { content, format }
}

function sourceRequest(topic, source, importing, values, t) {
  const url = source?.url ?? values.url.trim()
  const title = values.title.trim()
  const base = { topic: topic.id, url, ...(title && { title }) }
  if (!importing) return {
    action: 'source', ...base, priority: Number(values.priority), ...(values.kind && { kind: values.kind }),
  }

  const { content, format } = values
  checkText(content, t)
  const author = values.author.trim()
  const input = {
    action: 'import', ...base, ...(source && { source: source.id }),
    content, format: format === 'pdf' ? 'text' : format, ...(author && { author }),
  }
  // Only send positions for the current medium, even if the user switched formats.
  const positions = format === 'pdf' ? ['page']
    : format === 'srt' || format === 'vtt' ? ['part'] : ['part', 'start', 'end']
  for (const name of positions) {
    if (values[name] != null && values[name] !== '') input[name] = Number(values[name])
  }
  if (input.end != null && (input.start == null || input.end <= input.start)) {
    throw new Error(t('请填写起始秒数，结束时间应晚于起始时间。'))
  }
  return input
}

function ImportFields({ values, field, change, operation, t }) {
  const { run, busy, feedback } = operation
  const { format, content } = values
  const subtitle = format === 'srt' || format === 'vtt'

  function selectFile(event) {
    const input = event.target
    const file = input.files?.[0]
    if (!file) return
    run('read', async () => {
      try {
        change(await readTextFile(file, format, t))
      } catch (error) {
        input.value = ''
        throw error
      }
    })
  }

  return <>
    <div className="row">
      <label className="grow">{t('资料类型')}
        <select {...field('format')}>
          <option value="text">{t('纯文本摘录')}</option>
          <option value="pdf">{t('PDF 摘录')}</option>
          <option value="srt">{t('SRT 字幕')}</option>
          <option value="vtt">{t('VTT 字幕')}</option>
          <option value="frame">{t('人工画面记录')}</option>
        </select>
      </label>
      <label className="grow">{t('选择文本文件（选填）')}
        <input type="file" accept=".txt,.srt,.vtt,text/plain,text/vtt" disabled={busy} onChange={selectFile} />
      </label>
    </div>
    {feedback('read')}
    <label>{t('内容')}
      <textarea rows={6} value={content} disabled={busy} required placeholder={format === 'frame'
        ? t('写下你在这段画面中直接看到的内容') : t('粘贴文本，或选择 SRT、VTT、TXT 文件填入')}
        onChange={event => {
          const text = event.target.value
          change({ content: text, ...(!content && format === 'text' && { format: detectText(text) }) })
        }} />
      <span className="small muted">{subtitle
        ? t('最多 1 MiB、5000 段。沿用字幕时间码。')
        : t('仅导入文本，单条摘录或画面记录最多 8000 字。')} {t('导入正文不发给模型。')}</span>
    </label>
    <div className="row">
      {format === 'pdf' ? <label className="grow">{t('PDF 文件页序（从 1 开始）')}
        <input {...field('page')} type="number" required min="1" max="1000000" step="1" />
      </label> : <>
        <label className="grow">{t('分集 / 分 P（选填）')}
          <input {...field('part')} type="number" min="1" max="1000000" step="1" />
        </label>
        {!subtitle && <>
          <label className="grow">{format === 'frame' ? t('起始秒数（必填）') : t('起始秒数（选填）')}
            <input {...field('start')} type="number" min="0" step="any" required={format === 'frame' || !!values.end} />
          </label>
          <label className="grow">{t('结束秒数（选填）')}
            <input {...field('end')} type="number" min="0" step="any" />
          </label>
        </>}
      </>}
    </div>
  </>
}

function GitHubAccess({ topic, source, call, done, operation, t }) {
  const input = React.useRef(null)
  const { run, busy, feedback } = operation
  const action = source.authorized ? 'revoke' : 'grant'

  function submit(event) {
    event.preventDefault()
    run(action, async () => {
      const request = { action, topic: topic.id, source: source.id }
      if (action === 'grant') {
        request.token = input.current.value.trim()
        input.current.value = ''
        if (!request.token) throw new Error()
      }
      await done(await call(request))
    })
  }

  return <details className="box" open={!!source.authorized} onToggle={event => {
    if (!event.currentTarget.open && input.current) input.current.value = ''
  }}>
    <summary>{t('GitHub 只读授权')} · {source.authorized ? t('已连接') : t('未连接')}</summary>
    <form className="stack" autoComplete="off" onSubmit={submit}>
      <div className="small muted">
        <bdi>{topic.title}</bdi> · <bdi dir="ltr">{source.url}</bdi><br />
        {t('仅本专题可读取该仓库的发布说明。授权内容不发给模型。令牌由 DSH 凭据服务保管。')}
      </div>
      {source.authorized ? <div className="warn small">
        {t('已授权的仓库不能补录资料。')}{' '}
        {t('撤销后停止授权读取。此前通过授权读取的历史保留在本地，标记为受限。')}
      </div> : <>
        <div className="small">{t('请在 GitHub 自行创建 fine-grained PAT，仅选此仓库，权限设为 Contents: read。不要发到聊天中。')}</div>
        <label>{t('GitHub 个人访问令牌')}
          <input ref={input} type="password" required autoComplete="off" spellCheck={false} disabled={busy} />
        </label>
      </>}
      {feedback('grant', 'revoke')}
      <div className="row"><button type="submit" disabled={busy}>{source.authorized ? t('撤销本专题授权') : t('连接仓库')}</button></div>
    </form>
  </details>
}

export function SourceForm({ topic, source, call, done, t }) {
  const operation = useOperation(t)
  const { busy, run, feedback, clear } = operation
  const [importing, setImporting] = React.useState(!!source)
  const { values, field, change } = useFields({
    url: source?.url ?? '', title: '', kind: '', priority: 1, author: '', content: '', format: 'text',
  }, busy)

  function submit(event) {
    event.preventDefault()
    run('save', async () => {
      const request = sourceRequest(topic, source, importing, values, t)
      await done(await call(request))
    })
  }

  return <div className="stack" aria-busy={busy}>
    {!source && <div className="row" role="group" aria-label={t('添加方式')}>
      {[false, true].map(mode => <button key={String(mode)} type="button" disabled={busy}
        aria-pressed={mode === importing} className={mode === importing ? '' : 'quiet'}
        onClick={() => { clear(); setImporting(mode) }}>
        {mode ? t('导入字幕或摘录') : t('添加网址')}
      </button>)}
    </div>}
    {source?.kind === 'github' && <GitHubAccess key={`${topic.id}:${source.id}`} {...{ topic, source, call, done, operation, t }} />}
    {!source?.authorized && <form className="stack" onSubmit={submit}>
      <label>{t('原件网址')}
        <input {...field('url')} type="url" dir="ltr" required readOnly={!!source} spellCheck={false} placeholder="https://" />
      </label>
      <div className="row">
        <label className="grow">{t('标题（选填）')}
          <input {...field('title')} maxLength={500} placeholder={source?.title} />
        </label>
        {importing && <label className="grow">{t('作者（选填）')}<input {...field('author')} maxLength={200} /></label>}
      </div>
      {importing ? <ImportFields {...{ values, field, change, operation, t }} /> : <div className="row">
        <label className="grow">{t('信源类型')}
          <select {...field('kind')}>
            <option value="">{t('自动识别')}</option>
            <option value="web">{t('网页')}</option>
            <option value="feed">{t('RSS / Atom 订阅')}</option>
            <option value="github">{t('GitHub 版本发布')}</option>
            <option value="link">{t('仅保存链接')}</option>
          </select>
        </label>
        <label className="grow">{t('优先级')}
          <select {...field('priority')}>
            <option value="2">{t('高')}</option>
            <option value="1">{t('普通')}</option>
            <option value="0">{t('低')}</option>
          </select>
        </label>
      </div>}
      {feedback('save')}
      <div className="row"><button type="submit" className="primary" disabled={busy}>
        {importing ? t('导入资料') : t('添加信源')}
      </button></div>
    </form>}
  </div>
}

export const english = {
  '专题模型':'Topic model','跟随 DSH 默认':'Follow DSH default','模型默认':'Model default','推理强度':'Reasoning effort',
  '未配置':'Not configured','读取模型列表':'Loading models','用所选模型自动整理新证据':'Use this model to analyze new evidence',
  '用于检索规划、整理和追问。仅对本专题生效，不会改动 DSH 默认模型。':'Used for planning searches, analysis and follow-ups. Only affects this topic.',
  '专题问题、整理指令和公开正文摘录会发送给所选模型。不继承会话设置、上下文或工具权限。':'The selected model receives your question, instructions and public excerpts. Session settings, context and tools are excluded.',
  '授权失败，请检查令牌、仓库权限和 DSH 凭据服务。': 'Could not connect. Check the token, repository permissions and DSH credential service.',
  '操作失败，请重试。': 'Something went wrong. Please try again.',
  '处理中…': 'Working…',
  '手动检查': 'Manual',
  '每小时': 'Hourly',
  '每 6 小时': 'Every 6 hours',
  '每 12 小时': 'Every 12 hours',
  '每天': 'Daily',
  '每周': 'Weekly',
  '每 30 天': 'Every 30 days',
  '检查频率': 'Check frequency',
  '自定义': 'Custom',
  '间隔（分钟）': 'Interval (min)',
  'DSH 在线期间也按频率运行': 'Also run on schedule while DSH is online',
  '请填写 15 到 525600 分钟的间隔。': 'Enter an interval of 15 to 525,600 minutes.',
  '仅手动运行。': 'Run manually only.',
  '首次运行后仅手动运行。': 'Run manually after the initial check.',
  '打开或重连时检查到期专题，在线期间继续按期运行。': 'Check due topics when DSH opens or reconnects and continue on schedule while online.',
  '仅在打开或重连 DSH 时运行到期专题，也可随时手动运行。': 'Due topics run when you open or reconnect to DSH. You can also run them manually at any time.',
  '每轮用 DSH 默认模型整理': 'Summarize each run with the default DSH model',
  '每轮联网找源': 'Search for sources on every run',
  '模型拟定检索词，最多再读前 3 个公开信源。': 'The model selects search terms. Up to three top public results are read.',
  '仅检查指定信源。': 'Check specified sources only.',
  '专题问题、整理指令和公开正文摘录会发送给默认模型。不继承会话设置、上下文或工具权限。': 'The default model receives your question, instructions and excerpts of public content. Session settings, context and tool permissions do not carry over.',
  '检索词会发送给搜索服务商。每轮最多调用模型 2 次、检索 1 次，可能收费。': 'The search provider receives search terms. Up to two model calls and one search per run may incur charges.',
  '每轮最多调用模型 1 次，可能收费。': 'Up to one model call per run. Charges may apply.',
  '默认模型当前不可用。': 'The default model is currently unavailable.',
  'DSH 检索当前不可用。': 'DSH search is currently unavailable.',
  '候选信源': 'Suggested sources',
  '已选': 'Selected',
  '手动添加信源': 'Add sources manually',
  '每行一个网址，自动识别类型': 'One URL per line. Source types are detected automatically.',
  '没有新的候选信源': 'No new suggestions',
  '新增候选信源': 'New suggestions',
  '请填写专题名称和关注问题。': 'Enter a topic name and a question.',
  '请指定至少一个信源，或开启每轮联网找源。': 'Specify at least one source or turn on search for each run.',
  '专题名称': 'Topic name',
  '关注问题': 'Question to follow',
  '例如，跟踪这个仓库的 Windows 离线支持，每天检查一次': 'For example, check this repository daily for offline support on Windows.',
  '生成计划（免费）': 'Create plan (free)',
  'DSH 联网找源（本次）': 'Search online once with DSH',
  '本次找源会将问题发送给 DSH 配置的检索服务，可能计费。': 'This search sends your question to the service configured in DSH. Charges may apply.',
  'DSH 检索不可用，可手动添加信源。': 'DSH search is unavailable. You can add sources manually.',
  '专题模式': 'Topic mode',
  '跟踪进展': 'Track updates',
  '深入学习': 'Study in depth',
  '回看天数': 'Lookback (days)',
  '排除关键词': 'Keywords to exclude',
  '站内提醒关键词': 'In-app alert keywords',
  '逗号分隔，命中任一词即生效，留空关闭。提醒只匹配文字，不核实事实。': 'Separate keywords with commas. Any match counts. Leave blank to disable. Alerts match text without verifying claims.',
  '高级选项 · 分组与整理指令': 'Advanced · Group and instructions',
  '分组': 'Group',
  '专题整理指令': 'Topic instructions',
  '例如，将官方声明和实际测试分开列出': 'For example, list official statements and test results separately.',
  '保存修改': 'Save changes',
  '创建并立即运行': 'Create and run now',
  '文本超过 1 MiB，请分批导入。': 'Text exceeds 1 MiB. Split it into smaller batches.',
  '请先粘贴或选择文本。': 'Paste text or choose a text file first.',
  '只支持 UTF-8 字幕或纯文本文件。': 'Use UTF-8 subtitles or plain text files only.',
  '请填写起始秒数，结束时间应晚于起始时间。': 'Enter a start time and make sure the end time is later.',
  '资料类型': 'Material type',
  '纯文本摘录': 'Plain text excerpt',
  'PDF 摘录': 'PDF excerpt',
  'SRT 字幕': 'SRT subtitles',
  'VTT 字幕': 'VTT subtitles',
  '人工画面记录': 'Manual visual observation',
  '选择文本文件（选填）': 'Text file (optional)',
  '内容': 'Content',
  '写下你在这段画面中直接看到的内容': 'Describe what you saw in this part of the video.',
  '粘贴文本，或选择 SRT、VTT、TXT 文件填入': 'Paste text or choose an SRT, VTT or TXT file.',
  '最多 1 MiB、5000 段。沿用字幕时间码。': 'Up to 1 MiB and 5,000 cues. Original timestamps are preserved.',
  '仅导入文本，单条摘录或画面记录最多 8000 字。': 'Text only. Up to 8,000 characters per excerpt or observation.',
  '导入正文不发给模型。': 'Imported text stays out of model requests.',
  'PDF 文件页序（从 1 开始）': 'Page in the PDF (starting at 1)',
  '分集 / 分 P（选填）': 'Episode or part (optional)',
  '起始秒数（必填）': 'Start in seconds (required)',
  '起始秒数（选填）': 'Start in seconds (optional)',
  '结束秒数（选填）': 'End in seconds (optional)',
  'GitHub 只读授权': 'Read-only GitHub access',
  '已连接': 'Connected',
  '未连接': 'Disconnected',
  '仅本专题可读取该仓库的发布说明。授权内容不发给模型。令牌由 DSH 凭据服务保管。': 'Only this topic may read release notes from this repository. Authorized content stays out of model requests. The DSH credential service stores the token.',
  '已授权的仓库不能补录资料。': 'Manual imports are disabled while this repository is connected.',
  '撤销后停止授权读取。此前通过授权读取的历史保留在本地，标记为受限。': 'Revoking access stops further authorized reads. Previously retrieved history stays local and is marked restricted.',
  '请在 GitHub 自行创建 fine-grained PAT，仅选此仓库，权限设为 Contents: read。不要发到聊天中。': 'Create a fine-grained PAT on GitHub. Select only this repository and grant read-only access to Contents. Never share the token in chat.',
  'GitHub 个人访问令牌': 'GitHub personal access token',
  '撤销本专题授权': 'Revoke access for this topic',
  '连接仓库': 'Connect repository',
  '添加方式': 'Add a source by',
  '导入字幕或摘录': 'Import subtitles or excerpts',
  '添加网址': 'Add URL',
  '原件网址': 'Original URL',
  '标题（选填）': 'Title (optional)',
  '作者（选填）': 'Author (optional)',
  '信源类型': 'Source type',
  '自动识别': 'Detect automatically',
  '网页': 'Web page',
  'RSS / Atom 订阅': 'RSS / Atom feed',
  'GitHub 版本发布': 'GitHub releases',
  '仅保存链接': 'Save link only',
  '优先级': 'Priority',
  '高': 'High',
  '普通': 'Normal',
  '低': 'Low',
  '导入资料': 'Import material',
  '添加信源': 'Add source',
}
