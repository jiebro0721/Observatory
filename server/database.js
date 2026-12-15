import { DatabaseSync } from 'node:sqlite'
import { createHash } from 'node:crypto'
import { dirname } from 'node:path'
import { mkdirSync } from 'node:fs'

const schema = `
CREATE TABLE topics (
 id TEXT PRIMARY KEY, created INTEGER NOT NULL, config TEXT NOT NULL, due INTEGER,
 lastRun INTEGER, pending INTEGER DEFAULT 0, analysisError TEXT, lastAnalysis INTEGER,
 lease TEXT, leaseEnd INTEGER
) STRICT;
CREATE TABLE edits (
 id INTEGER PRIMARY KEY, tid TEXT NOT NULL REFERENCES topics ON DELETE CASCADE, config TEXT NOT NULL
) STRICT;
CREATE TABLE sources (
 id TEXT PRIMARY KEY, tid TEXT NOT NULL REFERENCES topics ON DELETE CASCADE, url TEXT NOT NULL, kind TEXT NOT NULL,
 title TEXT NOT NULL, priority INTEGER DEFAULT 1, disabled INTEGER DEFAULT 0, authorized INTEGER DEFAULT 0, discovered INTEGER DEFAULT 0,
 startAt INTEGER NOT NULL, since INTEGER, success INTEGER, checked INTEGER, retry INTEGER, failures INTEGER DEFAULT 0,
 etag TEXT, modified TEXT, status TEXT DEFAULT 'waiting', invalid TEXT, info TEXT, count INTEGER,
 UNIQUE (tid, url)
) STRICT;
CREATE TABLE events (
 id INTEGER PRIMARY KEY AUTOINCREMENT, tid TEXT NOT NULL REFERENCES topics ON DELETE CASCADE,
 identity TEXT NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL, stamp INTEGER NOT NULL,
 star INTEGER DEFAULT 0, later INTEGER DEFAULT 0, UNIQUE(tid,identity)
) STRICT;
CREATE TABLE versions (
 id INTEGER PRIMARY KEY AUTOINCREMENT, eid INTEGER NOT NULL REFERENCES events ON DELETE CASCADE,
 sid TEXT NOT NULL REFERENCES sources ON DELETE CASCADE, itemKey TEXT NOT NULL,
 captured INTEGER NOT NULL, fingerprint TEXT NOT NULL, data TEXT NOT NULL, restricted INTEGER NOT NULL,
 current INTEGER NOT NULL DEFAULT 1, previous INTEGER, reason TEXT NOT NULL,
 unread INTEGER NOT NULL, alert INTEGER NOT NULL, rank INTEGER NOT NULL
) STRICT;
CREATE UNIQUE INDEX one_head ON versions(sid,itemKey) WHERE current=1;
CREATE INDEX revisions ON versions(eid,current,id DESC);
CREATE INDEX recent ON events(tid,last DESC);
CREATE INDEX by_time ON events(tid,stamp DESC);
CREATE INDEX unread ON versions(eid) WHERE unread=1;
CREATE INDEX alerts ON versions(eid) WHERE alert=1;
CREATE TABLE runs (
 id INTEGER PRIMARY KEY, tid TEXT NOT NULL REFERENCES topics ON DELETE CASCADE, started INTEGER NOT NULL,
 ended INTEGER, trigger TEXT NOT NULL, status TEXT DEFAULT 'running', report TEXT NOT NULL
) STRICT;
CREATE INDEX run_history ON runs(tid,id DESC);
CREATE TABLE summaries (
 id INTEGER PRIMARY KEY, tid TEXT NOT NULL REFERENCES topics ON DELETE CASCADE,
 created INTEGER NOT NULL, body TEXT NOT NULL
) STRICT;
CREATE INDEX summary_history ON summaries(tid,id DESC);
PRAGMA user_version=1;`

export const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')

export class Database {
  constructor(file) {
    if (file !== ':memory:') mkdirSync(dirname(file), {recursive:true, mode:0o700})
    this.db = new DatabaseSync(file)
    this.db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;')
    this.statements = new Map()
    this.transaction(() => {
      const version = this.get('PRAGMA user_version').user_version
      if (version > 1) throw new Error('数据由更新版本的观测站写入，请升级插件')
      if (!version) this.db.exec(schema)
    })
  }
  statement(sql) {
    if (!this.statements.has(sql)) {
      if (this.statements.size >= 160) this.statements.delete(this.statements.keys().next().value)
      this.statements.set(sql,this.db.prepare(sql))
    }
    return this.statements.get(sql)
  }
  get(sql,...args) { return this.statement(sql).get(...args) }
  all(sql,...args) { return this.statement(sql).all(...args) }
  run(sql,...args) { return this.statement(sql).run(...args) }
  transaction(fn) {
    this.db.exec('BEGIN IMMEDIATE')
    try {
      const value = fn()
      this.db.exec('COMMIT')
      return value
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }
  close() { this.db.close() }
}
