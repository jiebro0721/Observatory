import { imageRef } from './attachment-ref.js'
import { attachmentDigest, readFile, readImage } from './materials.js'

export const attachmentSchema = `
  CREATE TABLE attachments (digest TEXT PRIMARY KEY, bytes BLOB NOT NULL) STRICT;
  CREATE TABLE project_attachments (
    project TEXT NOT NULL REFERENCES projects(id) DEFERRABLE INITIALLY DEFERRED,
    digest TEXT NOT NULL REFERENCES attachments(digest),
    PRIMARY KEY (project, digest)
  ) STRICT;
  CREATE INDEX by_attachment ON project_attachments(digest);`

const damaged = '本地附件缺失或损坏，请先恢复备份'
const valid = digest => typeof digest === 'string' && /^[a-f0-9]{64}$/.test(digest)

function* versions(project) {
  for (const list of [project.records, project.trash]) {
    for (const record of list ?? []) {
      yield record
      yield* record.history ?? []
    }
  }
}

// Operate only on a private copy of a project, never arbitrary keys inside
// user JSON, field values, layouts, etc. A digest is not a read capability.
function collect(project, store, previous) {
  const refs = new Set()
  for (const record of versions(project)) {
    if (record.file != null) {
      if (store && Object.hasOwn(record.file, 'data')) {
        const { name, mime, data } = readFile(record.file)
        record.file = { name, mime, blob: store(data) }
      } else if (previous && !previous.has(record.file.blob)) throw new Error(damaged)
      if (!valid(record.file.blob) || Object.hasOwn(record.file, 'data')) throw new Error(damaged)
      refs.add(record.file.blob)
    }
    if (typeof record.image !== 'string') continue
    const upload = store && record.image.startsWith('data:')
    if (upload) {
      const [prefix, data] = readImage(record.image).split(',')
      const type = prefix.slice('data:image/'.length, -';base64'.length)
      record.image = `ob-image:${type}:${store(data)}`
    }
    if (record.image.startsWith('ob-image:') || record.image.startsWith('data:')) {
      const ref = imageRef(record.image)
      if (!ref || (previous && !upload && !previous.has(ref.blob))) throw new Error(damaged)
      refs.add(ref.blob)
    }
  }
  return refs
}

function linked(db, project) {
  return new Set(db.prepare('SELECT digest FROM project_attachments WHERE project=?').all(project).map(row => row.digest))
}

// Called inside the same writer transaction as the project row. Deleted
// records and retained historical versions are still owners of their bytes.
export function storeAttachments(db, project) {
  const previous = linked(db, project.id), added = new Set()
  const refs = collect(project, data => {
    const bytes = Buffer.from(data, 'base64'), digest = attachmentDigest(bytes)
    if (!added.has(digest)) {
      const result = db.prepare('INSERT INTO attachments VALUES (?,?) ON CONFLICT DO NOTHING').run(digest, bytes)
      if (!result.changes && !bytes.equals(db.prepare('SELECT bytes FROM attachments WHERE digest=?').get(digest).bytes)) throw new Error(damaged)
      added.add(digest)
    }
    return digest
  }, previous)
  for (const digest of refs) {
    if (previous.delete(digest)) continue
    db.prepare('INSERT INTO project_attachments VALUES (?,?)').run(project.id, digest)
  }
  for (const digest of previous) {
    db.prepare('DELETE FROM project_attachments WHERE project=? AND digest=?').run(project.id, digest)
    db.prepare(`DELETE FROM attachments WHERE digest=? AND NOT EXISTS
      (SELECT 1 FROM project_attachments WHERE digest=?)`).run(digest, digest)
  }
  return added.size > 0 // The JSON changed only if inline bytes were replaced.
}

export function checkAttachments(db, project) {
  const refs = collect(project), index = linked(db, project.id)
  if (refs.size !== index.size || [...refs].some(key => !index.has(key))) throw new Error(damaged)
}

export function verifyOriginals(db) {
  for (const {digest,bytes} of db.prepare('SELECT digest, bytes FROM attachments').iterate()) {
    if (attachmentDigest(bytes) !== digest) throw new Error(damaged)
  }
}

export function readAttachment(db, project, digest) {
  if (!valid(digest)) throw new Error(damaged)
  const row = db.prepare(`SELECT bytes FROM project_attachments JOIN attachments USING (digest)
    WHERE project=? AND digest=?`).get(project, digest)
  if (!row || attachmentDigest(row.bytes) !== digest) throw new Error(damaged)
  return Buffer.from(row.bytes).toString('base64')
}

// Resolve only the selected source or quoted field, after live authorization.
export function sourceValue(catalog, project, value, field) {
  if (field === 'file' && value?.blob) {
    return { name:value.name, mime:value.mime, data:catalog.attachment(project, value.blob) }
  }
  if (field === 'image') {
    const ref = imageRef(value)
    if (ref) return `data:${ref.mime};base64,${catalog.attachment(project, ref.blob)}`
  }
  if (field == null) {
    const result = { ...value }
    for (const key of ['file', 'image']) if (Object.hasOwn(result, key)) result[key] = sourceValue(catalog, project, value[key], key)
    return result
  }
  return value
}
