import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import test from 'node:test'
import { Workbench } from '../server/workbench.js'

test('个人库迁移只在确认新增时写入，跨窗口修订与视图缓存保持同步', t => {
  const parent = resolve(tmpdir()), dir = mkdtempSync(join(parent, 'observatory-transfer-'))
  const handles = []
  function open(name) {
    const desk = new Workbench(join(dir, name))
    handles.push(desk)
    return desk
  }
  t.after(() => {
    for (const desk of handles) desk.close()
    assert.equal(dirname(dir), parent)
    assert.match(basename(dir), /^observatory-transfer-[a-zA-Z0-9]+$/)
    rmSync(dir, {recursive:true, maxRetries:3})
  })
  function unchanged(desk, token) {
    assert.deepEqual(desk.readView({token}), {token, unchanged:true})
  }

  const source = open('来源库')
  const lib = source.action({action:'component.save', libraryRevision:source.readView({}).library.revision,
    component:{title:'图文卡', kind:'cards', fields:['image','title','url'], density:'compact', accent:true, limit:5}})
  const blank = source.create({title:'仅存在于来源库的工程', template:'blank'})
  const panel = source.action({action:'widget.add', project:blank.id, revision:blank.revision, type:lib.components[0].id})
  source.action({action:'template.save', title:'展板', project:panel.id, revision:panel.revision, libraryRevision:lib.revision})
  const beforeExport = source.readView({})
  const bundle = source.action({action:'library.transfer', operation:'export'})
  assert.equal(bundle.components[0].title, '图文卡')
  assert.equal(bundle.templates[0].layout.widgets[0].type, bundle.components[0].id)
  assert.ok(!JSON.stringify(bundle).includes(panel.title))
  const part=include=>source.action({action:'library.transfer', operation:'export', include})
  const components=part({templates:false, components:true}),templates=part({templates:true, components:false})
  assert.deepEqual(components.components, bundle.components)
  assert.deepEqual(components.templates, [])
  assert.deepEqual(templates.components, [])
  assert.deepEqual(templates.templates, bundle.templates)
  assert.throws(()=>part({templates:false,components:false}),/请选择导出内容/)
  unchanged(source, beforeExport.token)

  const desk = open('接收库'), other = open('接收库')
  const transfer = (operation, library) => desk.action({action:'library.transfer', operation, bundle, libraryRevision:library.revision})
  const initial = desk.action({action:'view'})
  assert.equal(transfer('review', initial.library).added, 2)
  unchanged(desk, initial.token)
  assert.deepEqual(other.readView({}).library, initial.library)

  const edited = other.action({action:'preferences', view:'list', libraryRevision:initial.library.revision})
  const changed = desk.readView({token:initial.token})
  assert.notEqual(changed.token, initial.token)
  assert.deepEqual(changed.library, edited)
  for (const operation of ['review','import']) {
    assert.throws(() => transfer(operation, initial.library), /个人库已更新/)
  }
  assert.throws(() => transfer('replace', edited), /不支持的个人库操作/)
  const preview = transfer('review', edited)
  unchanged(desk, changed.token)
  const otherBefore = other.readView({})
  assert.deepEqual(otherBefore.library, edited)

  const {library, report} = transfer('import', edited)
  assert.deepEqual(report, preview)
  assert.equal(library.revision, edited.revision + 1)
  assert.deepEqual(library.preferences, edited.preferences)
  assert.notEqual(library.components[0].id, lib.components[0].id)
  assert.equal(library.templates[0].layout.widgets[0].type, library.components[0].id)
  const saved = desk.readView({token:changed.token})
  const mirrored = other.readView({token:otherBefore.token})
  assert.notEqual(saved.token, changed.token)
  assert.deepEqual(saved.library, library)
  assert.deepEqual(mirrored.library, library)
  assert.deepEqual(saved.projects, [])

  const repeated = transfer('import', library)
  assert.deepEqual([repeated.report.added, repeated.report.skipped], [0,2])
  assert.deepEqual(repeated.library, library)
  unchanged(desk, saved.token)
  unchanged(other, mirrored.token)
})
