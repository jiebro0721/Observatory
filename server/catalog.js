import { randomUUID } from 'node:crypto'
import { lstatSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'
import { isAbsolute, join, parse, resolve, sep } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

// Format 1. The profile's catalog.sqlite is authoritative. Each document is
// complete JSON, including caller-managed timestamps and any component versions.
// A project code stays reserved even while archived. Bindings are profile local.
// project.json and library.json are recovery copies, rebuilt from the committed
// rows on open. No paths, installation defaults or legacy topics are imported.
const format = 1
const application = 0x4f425356 // OBSV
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
    if (Object.hasOwn(value, key) && value[key] !== format) throw new Error('未知文档格式版本，请升级观测站')
  }
}

function document(text, kind, row) {
  const value = JSON.parse(text)
  checkFormat(value)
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

// Publish a flushed copy under the same SQLite writer lock as the row update.
// A failed copy rolls back the row. If interrupted between rename and COMMIT,
// reopening replays the last committed JSON, never promoting an uncommitted copy.
function mirror(path, text, creating = false) {
  if (regularFile(path)) {
    if (creating) throw new Error('已有工程文件，请先恢复工程索引')
    const old = readFileSync(path, 'utf8')
    if (old === text) return
    checkFormat(JSON.parse(old))
  }
  const temp = `${path}.${randomUUID()}.tmp`
  writeFileSync(temp, text, { flag: 'wx', mode: 0o600, flush: true })
  try {
    renameSync(temp, path)
  } catch (error) {
    unlinkSync(temp)
    throw error
  }
}

export class Catalog {
  #db
  #root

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
      this.#transaction(() => {
        this.#mirrorLibrary(this.#library())
        for (const state of this.#list()) this.#mirrorProject(state)
      }, 'open')
    } catch (error) {
      this.close()
      throw error
    }
  }

  get root() { return this.#root }

  // BEGIN IMMEDIATE serializes the read/check/write sequence across processes.
  // Recheck the header even on long-lived handles after another process upgrades.
  #transaction(fn, mode = 'read') {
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
      } else if (version !== format || app !== application) {
        // v1 has no predecessor. Future migrations must snapshot the old
        // catalog under this lock before modifying any rows or schema.
        throw new Error('未知工程索引格式版本，请升级观测站或检查数据目录')
      }
      const result = fn(db)
      db.exec('COMMIT')
      return result
    } catch (error) {
      if (db.isTransaction) db.exec('ROLLBACK')
      throw error
    }
  }

  #libraryPath() {
    return join(directory(join(this.root, 'library')), 'library.json')
  }

  #mirrorLibrary(value) { mirror(this.#libraryPath(), JSON.stringify(value)) }

  #mirrorProject(value, creating) {
    const projects = directory(join(this.root, 'projects'))
    const path = directory(join(projects, projectId(value.id)))
    mirror(join(path, 'project.json'), JSON.stringify(value), creating)
  }

  #get(id) {
    const row = this.#db.prepare('SELECT * FROM projects WHERE id=?').get(projectId(id))
    return row ? document(row.document, 'project', row) : null
  }

  #list() {
    return this.#db.prepare('SELECT * FROM projects ORDER BY rowid').all().map(row => document(row.document, 'project', row))
  }

  get(id) { return this.#transaction(() => this.#get(id)) }
  list() { return this.#transaction(() => this.#list()) }

  create(state) {
    const text = JSON.stringify(state)
    const value = document(text, 'project')
    if (value.revision !== 1) throw new Error('新工程版本号必须为 1')
    return this.#transaction(db => {
      db.prepare('INSERT INTO projects VALUES (?, ?, ?)').run(value.id, value.code, text)
      this.#mirrorProject(value, true)
      return value
    }, 'write')
  }

  save(state, expectedRevision) {
    return this.#transaction(db => {
      const current = this.#get(state.id)
      if (!current) throw new Error('工程不存在')
      const revision = nextRevision(current, expectedRevision)
      const text = JSON.stringify({ ...state, revision })
      const value = document(text, 'project', current)
      db.prepare('UPDATE projects SET document=? WHERE id=?').run(text, value.id)
      if (value.archived) db.prepare('DELETE FROM bindings WHERE project=?').run(value.id)
      this.#mirrorProject(value)
      return value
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
    const row = this.#db.prepare('SELECT document FROM library WHERE id=1').get()
    if (!row) throw new Error('个人组件库缺失，请先恢复备份')
    return document(row.document, 'library')
  }

  library() { return this.#transaction(() => this.#library()) }

  saveLibrary(library, expectedRevision) {
    return this.#transaction(db => {
      const revision = nextRevision(this.#library(), expectedRevision)
      const text = JSON.stringify({ ...library, revision })
      const value = document(text, 'library')
      db.prepare('UPDATE library SET document=? WHERE id=1').run(text)
      this.#mirrorLibrary(value)
      return value
    }, 'write')
  }

  // Standalone SQLite snapshot of projects, personal library and bindings.
  // Restore by copying to a fresh profile as catalog.sqlite and opening it.
  // VACUUM INTO uses a consistent read on a second connection while we hold
  // the writer lock. Publish under a unique name only after it completes.
  backup() {
    return this.#transaction(() => {
      const dir = directory(join(this.root, 'backups'))
      const path = join(dir, `catalog-v${format}-${Date.now()}-${randomUUID()}.sqlite`)
      const reader = new DatabaseSync(join(this.root, 'catalog.sqlite'), { readOnly: true })
      try {
        reader.prepare('VACUUM INTO ?').run(`${path}.tmp`)
        renameSync(`${path}.tmp`, path)
        return path
      } finally {
        reader.close()
      }
    }, 'write')
  }

  close() { if (this.#db.isOpen) this.#db.close() }
}
