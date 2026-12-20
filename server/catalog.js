import { Buffer, isUtf8 } from 'node:buffer'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { isAbsolute, join, parse, resolve, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { attachmentSchema, checkAttachments, readAttachment, storeAttachments, verifyOriginals } from './attachments.js'
import { recordHistory } from './record-history.js'

// The SQLite catalog is authoritative. Its version is independent of the
// project/library document version. Binary originals live only in SQLite.
// A project code stays reserved even while archived. Bindings are profile local.
// project.json and library.json are recovery copies, rebuilt from the committed
// rows on open. No paths, installation defaults or legacy topics are imported.
const format = 2
const documentVersion = 1
const application = 0x4f425356 // OBSV
const projectRows = 'SELECT id, code, CAST(document AS BLOB) AS bytes FROM projects'
const schema = `
  CREATE TABLE projects (
    id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, document TEXT NOT NULL
  ) STRICT;
  CREATE TABLE bindings (
    session TEXT PRIMARY KEY, project TEXT NOT NULL REFERENCES projects(id)
  ) STRICT;
  CREATE INDEX by_project ON bindings(project);
  CREATE TABLE library (
    id INTEGER PRIMARY KEY CHECK (id = 1), document TEXT NOT NULL
  ) STRICT;
  INSERT INTO library VALUES (1, '{"revision":0,"components":[],"templates":[],"preferences":{}}');
  ${attachmentSchema}
  PRAGMA application_id = ${application};
  PRAGMA user_version = ${format};`

function directory(path) {
  mkdirSync(path, { recursive: true, mode: 0o700 })
  if (!lstatSync(path).isDirectory()) throw new Error('数据目录不能是符号链接或重定向目录')
  return path
}

function regularFile(path) {
  const stat = lstatSync(path, { throwIfNoEntry: false })
  if (stat && (!stat.isFile() || stat.nlink !== 1)) throw new Error('数据文件不能是链接或特殊文件')
  return !!stat
}

function projectId(id) {
  if (typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id)) throw new Error('工程 ID 无效')
  return id
}

function sessionId(id) {
  if (typeof id !== 'string' || !id.trim() || id.includes('\0')) throw new Error('会话 ID 无效')
  return id
}

function checkFormat(value) {
  for (const key of ['schema', 'schemaVersion']) {
    if (Object.hasOwn(value, key) && value[key] !== documentVersion) throw new Error('未知文档格式版本，请升级观测站')
  }
}

function document(text, kind, row) {
  const value = JSON.parse(text)
  checkFormat(value)
  return validateDocument(value, kind, row)
}

function validateDocument(value, kind, row) {
  if (!Number.isSafeInteger(value.revision) || value.revision < 0) throw new Error('文档版本号无效')
  if (kind === 'project') {
    projectId(value.id)
    if (!value.revision || typeof value.code !== 'string' || !/^[A-Z0-9]{6}$/.test(value.code)
      || typeof value.title !== 'string' || typeof value.goal !== 'string'
      || !Number.isFinite(value.created) || !Number.isFinite(value.updated)) throw new Error('工程数据无效')
    if (row && (value.id !== row.id || value.code !== row.code)) throw new Error('工程与索引不一致')
  } else if (!Array.isArray(value.components) || !Array.isArray(value.templates)
    || !value.preferences || typeof value.preferences !== 'object' || Array.isArray(value.preferences)) {
    throw new Error('个人组件库格式无效')
  }
  return value
}

function nextRevision(current, expected) {
  if (expected !== current.revision) {
    throw Object.assign(new Error('版本冲突，数据已更新，请重新读取后再保存'), {
      code: 'REVISION_CONFLICT', expectedRevision: expected, actualRevision: current.revision,
    })
  }
  return expected + 1
}

// Unknown formats must stop recovery, even when the rest of the file is invalid.
function mirrorIssue(bytes, kind, target, restoring) {
  let old
  try {
    // A UTF-8 BOM from a text editor must not hide a newer schema.
    old = JSON.parse(bytes.toString('utf8').replace(/^\uFEFF/, ''))
  } catch (error) {
    if (error instanceof SyntaxError) return 'damaged'
    throw error
  }
  if (!old || typeof old !== 'object') return 'damaged'
  checkFormat(old)
  if (!isUtf8(bytes)) return 'damaged'
  try {
    validateDocument(old, kind, target)
  } catch {
    return 'damaged'
  }
  // A save targets the next revision. A copy already at that revision may
  // belong to an interrupted commit and must be reconciled on open first.
  if (old.revision > target.revision || (!restoring && old.revision === target.revision)) return 'newer'
}

function prepareMirror(path, kind, value, mode = 'save', text = JSON.stringify(value)) {
  const bytes = Buffer.from(text)
  if (!regularFile(path)) return { path, bytes, creating: mode === 'create' }
  if (mode === 'create') throw new Error('已有工程文件，请先恢复工程索引')
  const original = readFileSync(path)
  if (original.equals(bytes)) return
  const issue = mirrorIssue(original, kind, value, mode === 'open')
  if (issue && mode !== 'open') throw new Error('副本损坏或版本超前，请重新打开观测站恢复副本')
  return { path, bytes, original, issue }
}

const fingerprint = bytes => bytes && createHash('sha256').update(bytes).digest('hex')

function prepareProject(db, state, current) {
  let text = JSON.stringify(recordHistory(state, true))
  const value = document(text, 'project', current)
  if (storeAttachments(db, value)) text = JSON.stringify(value)
  return {value, text}
}

// Stage the replacement and flush any retained bytes before changing the live
// path. Read errors, failed writes and unknown formats leave the original there.
function publishMirror(change) {
  if (!change) return
  const { path, bytes, original, issue, creating } = change
  const temp = `${path}.${randomUUID()}.tmp`
  const options = { flag: 'wx', mode: 0o600, flush: true }
  writeFileSync(temp, bytes, options)
  let identity
  try {
    if (issue) {
      const retained = `${path}.${issue}-${randomUUID()}`
      writeFileSync(retained, original, options)
      if (!readFileSync(retained).equals(original)) throw new Error('副本留存校验失败，已保留原文件')
    }
    if (regularFile(path) !== !!original || (original && !readFileSync(path).equals(original))) {
      throw new Error('副本已被其他程序修改，请重新打开观测站')
    }
    if (creating) identity = lstatSync(temp, { bigint: true })
    renameSync(temp, path)
  } catch (error) {
    unlinkSync(temp)
    throw error
  }
  // Only the creator may set aside its own failed publication, while it still
  // holds the writer lock. Existing files and later edits are left in place.
  if (creating) return () => {
    if (!regularFile(path)) return
    const current = lstatSync(path, { bigint: true })
    if (current.dev === identity.dev && current.ino === identity.ino && readFileSync(path).equals(bytes)) {
      renameSync(path, `${path}.uncommitted-${randomUUID()}`)
    }
  }
}

export class Catalog {
  #db
  #decoder
  #root
  #instance = randomBytes(12).toString('base64url')
  #commits = 0
  #previews

  constructor(rootDir) {
    if (typeof rootDir !== 'string' || !isAbsolute(rootDir) || rootDir.includes('\0')
      || rootDir.split(/[\\/]/).includes('..') || resolve(rootDir) === parse(resolve(rootDir)).root
      || (sep === '\\' && (parse(rootDir).root.length === 1 || rootDir.slice(2).includes(':')))) {
      throw new Error('请指定有效的配置目录绝对路径')
    }
    this.#root = directory(resolve(rootDir))
    const file = join(this.root, 'catalog.sqlite')
    for (const suffix of ['', '-journal', '-wal', '-shm']) regularFile(file + suffix)
    this.#db = new DatabaseSync(file)
    try {
      this.#db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL;')
      const { encoding } = this.#db.prepare('PRAGMA encoding').get()
      this.#decoder = new TextDecoder(encoding, { fatal: true, ignoreBOM: true })
      const upgraded = this.#transaction(db => this.#restoreMirrors(db), 'open')
      // Do not publish references until the upgrade has actually committed.
      if (upgraded) this.#transaction(db => this.#restoreMirrors(db), 'repair')
    } catch (error) {
      this.close()
      throw error
    }
  }

  get root() { return this.#root }

  // SQLite's data_version tracks other connections and is local to this handle.
  // Include our own commits and a fresh instance ID so reopening invalidates caches.
  syncToken() {
    return this.#transaction(db => {
      const external = db.prepare('PRAGMA data_version').get().data_version
      return `${this.#instance}.${this.#commits}.${external}`
    })
  }

  // BEGIN IMMEDIATE serializes the read/check/write sequence across processes.
  // Recheck the header even on long-lived handles after another process upgrades.
  #transaction(fn, mode = 'read', onRollback) {
    const db = this.#db
    db.exec(mode === 'read' ? 'BEGIN' : 'BEGIN IMMEDIATE')
    try {
      const version = db.prepare('PRAGMA user_version').get().user_version
      const app = db.prepare('PRAGMA application_id').get().application_id
      if (mode === 'open' && version === 0 && app === 0 && !db.prepare('SELECT 1 FROM sqlite_schema LIMIT 1').get()) {
        const projects = directory(join(this.root, 'projects'))
        if (readdirSync(projects).length || regularFile(this.#libraryPath())) throw new Error('已有资料缺少工程索引，请先恢复备份')
        db.exec(schema)
        // A new profile has no user documents to mirror. Commit the schema
        // first so an interrupted bootstrap cannot leave an orphan library.
        db.exec('COMMIT')
        return
      } else if (mode === 'open' && version === 1 && app === application) {
        this.#restoreMirrors(db, true)
        this.#snapshot(1, 'before-upgrade-')
        db.exec(attachmentSchema)
        const update = db.prepare('UPDATE projects SET document=? WHERE id=?')
        for (const { id } of db.prepare('SELECT id FROM projects').all()) {
          const value = recordHistory(this.#get(id), true)
          storeAttachments(db, value)
          update.run(JSON.stringify(value), id)
        }
        db.exec(`PRAGMA user_version=${format}; COMMIT`)
        return true
      } else if (version !== format || app !== application) {
        throw new Error('未知工程索引格式版本，请升级观测站或检查数据目录')
      }
      const result = fn(db)
      db.exec('COMMIT')
      if (mode === 'write') {
        this.#commits++
        // All project writers return the committed document. A rollback must
        // never publish a preview or clear another connection's invalidation.
        if (result?.id) this.#previews?.changed.add(result.id)
      }
      return result
    } catch (error) {
      if (db.isTransaction) {
        try { onRollback?.() } finally { db.exec('ROLLBACK') }
      }
      throw error
    }
  }

  #libraryPath() {
    return join(directory(join(this.root, 'library')), 'library.json')
  }

  #projectPath(id) {
    const projects = directory(join(this.root, 'projects'))
    return join(directory(join(projects, projectId(id))), 'project.json')
  }

  #restoreMirrors(db, beforeUpgrade = false) {
    // Validate every committed document and inspect all existing copies before
    // publishing even the first repair. Never import data from a recovery copy.
    const pending = []
    const inspect = (path, kind, value) => {
      const change = prepareMirror(path, kind, value, 'open')
      // Old mirrors may still contain every embedded original and version.
      // Keep fingerprints rather than the contents of all projects in RAM.
      if (change && !beforeUpgrade) pending.push({kind, id:value.id, original:fingerprint(change.original)})
    }
    inspect(this.#libraryPath(), 'library', this.#library())
    for (const value of this.#projects()) {
      if (!beforeUpgrade) {
        recordHistory(value, false) // Validate before repairing any mirrors.
        checkAttachments(db, value)
      }
      inspect(this.#projectPath(value.id), 'project', value)
    }
    if (!pending.length && !beforeUpgrade) {
      if (db.prepare('PRAGMA foreign_key_check(project_attachments)').get()) throw new Error('本地附件缺失或损坏，请先恢复备份')
      return
    }
    if (db.prepare('PRAGMA integrity_check(1)').get().integrity_check !== 'ok'
      || db.prepare('PRAGMA foreign_key_check').get()) throw new Error('工程索引完整性检查失败，请先恢复备份')
    for (const {kind,id,original} of pending) {
      const path = kind === 'project' ? this.#projectPath(id) : this.#libraryPath()
      const value = kind === 'project' ? this.#get(id) : this.#library()
      const change = prepareMirror(path, kind, value, 'open')
      if (change && fingerprint(change.original) !== original) throw new Error('副本已被其他程序修改，请重新打开观测站')
      publishMirror(change)
    }
  }

  // SQLite TEXT reads silently substitute U+FFFD for malformed input. Verify
  // the stored bytes before using a document to reconstruct or update a copy.
  #readDocument(row, kind) {
    let text
    try {
      text = this.#decoder.decode(row.bytes)
    } catch (error) {
      throw new Error('工程索引文档编码损坏，请先恢复备份', { cause: error })
    }
    return document(text, kind, row)
  }

  #get(id) {
    const row = this.#db.prepare(`${projectRows} WHERE id=?`).get(projectId(id))
    return row ? this.#readDocument(row, 'project') : null
  }

  *#projects(db = this.#db) {
    const rows = db.prepare(`${projectRows} ORDER BY rowid`).iterate()
    for (const row of rows) yield this.#readDocument(row, 'project')
  }

  get(id) {
    return this.#transaction(() => {
      const value = this.#get(id)
      return value && recordHistory(value, false)
    })
  }
  list() { return this.#transaction(() => Array.from(this.#projects(), value => recordHistory(value, false))) }
  // Keep only small projections, not decoded documents or originals. Own writes
  // refresh the affected rows; another handle's commit invalidates the index.
  previews(projectPreview) {
    return this.#transaction(db => {
      const version = db.prepare('PRAGMA data_version').get().data_version
      if (this.#previews?.version !== version || this.#previews?.projectPreview !== projectPreview) {
        const rows = new Map()
        for (const project of this.#projects()) rows.set(project.id, projectPreview(project))
        this.#previews = {version, projectPreview, rows, changed:new Set()}
      }
      const {rows,changed} = this.#previews
      for (const id of changed) rows.set(id, projectPreview(this.#get(id)))
      changed.clear()
      return structuredClone([...rows.values()])
    })
  }
  codes() { return this.#transaction(db => db.prepare('SELECT code FROM projects').all().map(row => row.code)) }
  attachment(id, digest) { return this.#transaction(db => readAttachment(db, projectId(id), digest)) }
  runningProjects() {
    return this.#transaction(db => {
      const rows = db.prepare(`${projectRows} WHERE EXISTS (
        SELECT 1 FROM json_each(projects.document, '$.runs') AS run
        WHERE run.type='object' AND json_extract(run.value, '$.status') = 'running')`).iterate()
      return Array.from(rows, row => recordHistory(this.#readDocument(row, 'project'), false))
    })
  }

  create(state) {
    let rollbackMirror
    return this.#transaction(db => {
      const {value,text} = prepareProject(db, state)
      if (value.revision !== 1) throw new Error('新工程版本号必须为 1')
      db.prepare('INSERT INTO projects VALUES (?, ?, ?)').run(value.id, value.code, text)
      rollbackMirror = publishMirror(prepareMirror(this.#projectPath(value.id), 'project', value, 'create', text))
      return recordHistory(value, false)
    }, 'write', () => rollbackMirror?.())
  }

  save(state, expectedRevision, expectedLibraryRevision) {
    return this.#transaction(db => {
      if (expectedLibraryRevision !== undefined && this.#library().revision !== expectedLibraryRevision) {
        throw new Error('个人库已更新，请刷新再保存')
      }
      const current = this.#get(state.id)
      if (!current) throw new Error('工程不存在')
      const revision = nextRevision(current, expectedRevision)
      const {value,text} = prepareProject(db, { ...state, revision }, current)
      db.prepare('UPDATE projects SET document=? WHERE id=?').run(text, value.id)
      if (value.archived) db.prepare('DELETE FROM bindings WHERE project=?').run(value.id)
      publishMirror(prepareMirror(this.#projectPath(value.id), 'project', value, 'save', text))
      return recordHistory(value, false)
    }, 'write')
  }

  bind(session, id) {
    this.#transaction(db => {
      // Another window may have archived the project since the workbench checked it.
      if (id !== null && this.#get(id)?.archived) throw new Error('请先恢复归档工程')
      if (id === null) db.prepare('DELETE FROM bindings WHERE session=?').run(sessionId(session))
      else db.prepare(`INSERT INTO bindings VALUES (?, ?)
        ON CONFLICT(session) DO UPDATE SET project=excluded.project`).run(sessionId(session), projectId(id))
    }, 'write')
  }

  bound(session) {
    return this.#transaction(db => db.prepare('SELECT project FROM bindings WHERE session=?').get(sessionId(session))?.project ?? null)
  }

  sessions(id) {
    return this.#transaction(db => db.prepare('SELECT session FROM bindings WHERE project=? ORDER BY session')
      .all(projectId(id)).map(row => row.session))
  }

  unbindProject(id) {
    this.#transaction(db => db.prepare('DELETE FROM bindings WHERE project=?').run(projectId(id)), 'write')
  }

  #library() {
    const row = this.#db.prepare('SELECT CAST(document AS BLOB) AS bytes FROM library WHERE id=1').get()
    if (!row) throw new Error('个人组件库缺失，请先恢复备份')
    return this.#readDocument(row, 'library')
  }

  library() { return this.#transaction(() => this.#library()) }

  saveLibrary(library, expectedRevision) {
    return this.#transaction(db => {
      const revision = nextRevision(this.#library(), expectedRevision)
      const text = JSON.stringify({ ...library, revision })
      const value = document(text, 'library')
      db.prepare('UPDATE library SET document=? WHERE id=1').run(text)
      publishMirror(prepareMirror(this.#libraryPath(), 'library', value, 'save', text))
      return value
    }, 'write')
  }

  // A proposed design and its first instance become visible together. Validate
  // both optimistic versions and both recovery files before replacing either.
  saveDesign(state, library) {
    const published=[]
    return this.#transaction(db=>{
      const current=this.#get(state.id)
      if(!current || current.archived || current.allowAgentComponents!==true)throw new Error('工程未允许 Agent 创建新组件')
      const {value:project,text:projectText}=prepareProject(db,{...state,revision:nextRevision(current,state.revision)},current)
      const libraryText=JSON.stringify({...library,revision:nextRevision(this.#library(),library.revision)})
      const next=document(libraryText,'library')
      const changes=[prepareMirror(this.#projectPath(project.id),'project',project,'save',projectText),
        prepareMirror(this.#libraryPath(),'library',next,'save',libraryText)]
      db.prepare('UPDATE projects SET document=? WHERE id=?').run(projectText,project.id)
      db.prepare('UPDATE library SET document=? WHERE id=1').run(libraryText)
      for(const change of changes){publishMirror(change);if(change)published.push(change)}
      return recordHistory(project,false)
    },'write',()=>{
      for(const {path,original,bytes} of published.reverse()){
        if(original && regularFile(path) && readFileSync(path).equals(bytes))publishMirror({path,bytes:original,original:bytes})
      }
    })
  }

  // Standalone SQLite snapshot of projects, personal library and bindings.
  // Restore by copying to a fresh profile as catalog.sqlite and opening it.
  // VACUUM INTO uses a consistent read on a second connection while we hold
  // the writer lock. This leaves the catalog unchanged. Publish under a unique
  // name only after it completes.
  backup() {
    return this.#transaction(() => this.#snapshot(format), 'backup')
  }

  #snapshot(version, reason = '') {
    const dir = directory(join(this.root, 'backups'))
    const path = join(dir, `catalog-v${version}-${reason}${Date.now()}-${randomUUID()}.sqlite`)
    const temp = `${path}.tmp`
    const reader = new DatabaseSync(join(this.root, 'catalog.sqlite'), { readOnly: true })
    let staged
    try {
      reader.prepare('VACUUM INTO ?').run(temp)
      staged = lstatSync(temp,{bigint:true})
      const copy = new DatabaseSync(temp, { readOnly: true })
      try {
        if (copy.prepare('PRAGMA application_id').get().application_id !== application
          || copy.prepare('PRAGMA user_version').get().user_version !== version
          || copy.prepare('PRAGMA integrity_check(1)').get().integrity_check !== 'ok'
          || copy.prepare('PRAGMA foreign_key_check').get()) throw new Error('备份校验失败，请检查工程库')
        if (version === format) {
          for (const project of this.#projects(copy)) {
            recordHistory(project, false)
            checkAttachments(copy, project)
          }
          verifyOriginals(copy)
        }
      } finally { copy.close() }
      renameSync(temp, path)
      return path
    } catch (error) {
      if (staged && regularFile(temp)) {
        const current = lstatSync(temp,{bigint:true})
        if (current.dev === staged.dev && current.ino === staged.ino) unlinkSync(temp)
      }
      throw error
    } finally { reader.close() }
  }

  close() { if (this.#db.isOpen) this.#db.close() }
}
