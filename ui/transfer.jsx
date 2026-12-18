import { Icon } from './icons.jsx'
import css from './transfer.css'

export const transferEnglish = {
  '组件与模板文件':'Widget and template file',
  '只含名称、布局、样式和组件定义。不会带上工程资料、笔记正文、对话或授权。':'Only names, layouts, styles and widget definitions are included. Project data, note contents, chats and permissions stay here.',
  '选择导出内容':'Choose what to export', '导出 JSON':'Export JSON', '选择文件导入':'Import from file',
  '模板会保留所用组件的快照。':'Templates keep snapshots of the widgets they use.',
  '浏览器已收到下载请求':'Download requested', '无法下载文件，请检查浏览器设置':'Could not download the file. Check your browser settings.',
  '导入预览':'Import preview', '类型':'Type', '模板':'Templates', '文件内':'In file', '待新增':'To add',
  '保留现有内容，跳过相同条目。同名副本依次加上 (2)、(3)…，长名称会缩短。':'Existing items stay in place. Identical items are skipped. Copies get (2), (3) and so on. Long names are shortened.',
  '同名副本':'Renamed copies', '没有需要导入的新条目。':'There are no new items to import.',
  '确认导入':'Confirm import', '导入完成':'Import complete', '重新预览':'Review again',
  '个人库已变化，请重新预览。':'Your library has changed. Review the file again.',
  '无法读取文件，请选择有效的 UTF-8 JSON 文件':'Choose a valid UTF-8 JSON file.',
  '不支持此文件格式或版本，请选择观测站导出的组件与模板文件':'Unsupported format or version. Choose a widget and template file exported by Observatory.',
  '组件与模板文件不能超过 1 MiB':'Widget and template files cannot exceed 1 MiB.',
  '每个文件最多包含 200 个组件和 200 个模板':'Each file can contain up to 200 widgets and 200 templates.',
  '组件或模板格式有误，请检查文件内容':'The file contains an invalid widget or template.',
  '请检查组件或模板的名称和长度':'Check widget and template names and their lengths.',
  '模板中的组件编号或版本与定义不一致':'A template contains an inconsistent widget ID or version.',
}

const groups = [['components','组件'], ['templates','模板']]

async function readBundle(file) {
  if (file.size > 1024 * 1024) throw new Error('组件与模板文件不能超过 1 MiB')
  let bundle
  try {
    bundle = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(await file.arrayBuffer()))
  } catch { throw new Error('无法读取文件，请选择有效的 UTF-8 JSON 文件') }
  if (bundle?.format !== 'observatory-library' || bundle.version !== 1)
    throw new Error('不支持此文件格式或版本，请选择观测站导出的组件与模板文件')
  return bundle
}

export function downloadJson(link, bundle) {
  if (!link) return
  try {
    const file = new Blob([JSON.stringify(bundle, null, 2)], {type:'application/json;charset=utf-8'})
    const url = URL.createObjectURL(file)
    try { link.href = url; link.click() }
    finally { setTimeout(() => URL.revokeObjectURL(url), 0) }
  } catch { throw new Error('无法下载文件，请检查浏览器设置') }
}

function Preview({report, t}) {
  const {conflicts} = report
  return <>
    <table><thead><tr>{['类型','文件内','待新增','跳过'].map(label => <th key={label}>{t(label)}</th>)}</tr></thead>
      <tbody>{groups.map(([key, label]) => {
        const {added, skipped} = report[key]
        return <tr key={key}><th scope="row">{t(label)}</th><td>{added+skipped}</td><td>{added}</td><td>{skipped}</td></tr>
      })}</tbody>
    </table>
    <p className="ob-meta">{t(report.added ? '保留现有内容，跳过相同条目。同名副本依次加上 (2)、(3)…，长名称会缩短。' : '没有需要导入的新条目。')}</p>
    {conflicts.length > 0 && <div>
      <strong>{t('同名副本')} · {conflicts.length}</strong>
      <ul tabIndex={0} aria-label={t('同名副本')}>{conflicts.map(({kind,from,to},i) => <li key={i}>
        <span className="ob-meta">{t(kind === 'component' ? '组件' : '模板')}</span> <bdi>{from}</bdi> → <bdi>{to}</bdi>
      </li>)}</ul>
    </div>}
  </>
}

export function Transfer({library, transfer, t}) {
  const input = React.useRef(null), link = React.useRef(null), heading = React.useId()
  const [include, setInclude] = React.useState({components:true, templates:true})
  const [preview, setPreview] = React.useState(null), [busy, wait] = React.useState(false)
  const [notice, show] = React.useState(null)
  const stale = preview && preview.revision !== library.revision
  const canExport = groups.some(([key]) => include[key] && library[key].length)

  async function run(action, file) {
    if (busy) return
    wait(true); show(null)
    try {
      if (action === 'export') {
        const bundle = await transfer('export', undefined, include)
        downloadJson(link.current, bundle)
        show({text:t('浏览器已收到下载请求')})
      } else if (action === 'review') {
        const bundle = file ? await readBundle(file) : preview.bundle
        const report = await transfer('review', bundle)
        setPreview({name:file?.name ?? preview.name, bundle, report, revision:library.revision})
      } else {
        const {added, skipped} = await transfer('import', preview.bundle)
        setPreview(null)
        show({text:`${t('导入完成')} · ${t('新增')} ${added} · ${t('跳过')} ${skipped}`})
      }
    } catch (e) { show({error:true, text:t(e.message || '操作失败，请重试。')}) }
    finally { wait(false) }
  }

  return <section className="ob-transfer" aria-labelledby={heading} aria-busy={busy}>
    <style>{css}</style>
    <h3 id={heading} className="ob-flex"><Icon name={preview ? 'eye' : 'stack'}/>{t(preview ? '导入预览' : '组件与模板文件')}</h3>
    {preview ? <>
      <bdi className="ob-meta">{preview.name}</bdi>
      {stale ? <p role="alert">{t('个人库已变化，请重新预览。')}</p> : <Preview report={preview.report} t={t}/>}
      <div className="ob-flex">
        <button type="button" className="ob-btn" disabled={busy} onClick={()=>{setPreview(null); show(null)}}>{t(preview.report.added || stale ? '取消' : '完成')}</button>
        {stale ? <button type="button" className="ob-btn ob-primary" disabled={busy} onClick={()=>run('review')}>{t('重新预览')}</button>
          : preview.report.added > 0 && <button type="button" className="ob-btn ob-primary" disabled={busy} onClick={()=>run('import')}><Icon name="check"/>{t('确认导入')}</button>}
      </div>
    </> : <>
      <p className="ob-meta">{t('只含名称、布局、样式和组件定义。不会带上工程资料、笔记正文、对话或授权。')}</p>
      <div className="ob-flex" role="group" aria-label={t('选择导出内容')}>
        {groups.map(([key, label]) => <label key={key}>
          <input type="checkbox" disabled={busy || !library[key].length} checked={include[key] && !!library[key].length}
            onChange={e=>setInclude({...include, [key]:e.target.checked})}/>{t(label)} · {library[key].length}
        </label>)}
      </div>
      {(!include.components || !library.components.length) && include.templates && library.templates.length > 0 &&
        <p className="ob-meta">{t('模板会保留所用组件的快照。')}</p>}
      <div className="ob-flex">
        <a hidden ref={link} download="observatory-library.json"/>
        <button type="button" className="ob-btn" disabled={busy || !canExport} onClick={()=>run('export')}><Icon name="backup"/>{t('导出 JSON')}</button>
        <input hidden ref={input} type="file" accept=".json,application/json" onChange={e=>{
          const file = e.target.files[0]
          e.target.value = ''
          if (file) run('review', file)
        }}/>
        <button type="button" className="ob-btn" disabled={busy} onClick={()=>input.current.click()}><Icon name="send"/>{t('选择文件导入')}</button>
      </div>
    </>}
    {busy && <progress aria-labelledby={heading}/>}
    {notice && <div role={notice.error ? 'alert' : 'status'}>{notice.text}</div>}
  </section>
}
