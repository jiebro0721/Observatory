import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, readdirSync } from 'node:fs'
import { posix } from 'node:path'
import { tasks } from '../server/tasks.js'

// Run from npm so the same npm version assembles and inspects the archive.
const read = path => readFileSync(path, 'utf8')
const manifest = JSON.parse(read('package.json'))
const npm = process.env.npm_execpath
assert.ok(npm, 'Run npm run check:package from the repository root')
const [bundle] = JSON.parse(execFileSync(process.execPath, [npm, 'pack', '--ignore-scripts', '--dry-run', '--json'], { encoding: 'utf8' }))
assert.equal(bundle.name, manifest.name)
assert.equal(bundle.version, manifest.version)
const files = new Set(bundle.files.map(file => file.path))
const required = [
  'package.json', 'index.js', 'client.js', 'cordis.patch.yml', 'icon.svg', 'locale/zh.json', 'locale/en.json',
  'README.md', 'CONTRIBUTING.md', 'CHANGELOG.md', 'PROJECT.md', 'TASKS.md',
  'docs/COMPATIBILITY.md', 'docs/V0.3.0.md', 'docs/GUIDE.md', 'docs/TESTING.md', 'docs/assets/moon-journal.png',
  ...readdirSync('server').filter(name => name.endsWith('.js')).map(name => `server/${name}`),
  ...Object.keys(tasks).map(name => `skills/${name}/SKILL.md`),
]
assert.deepEqual([...files].sort(), required.sort(), 'Check package.json files and the package checklist')
for (const file of bundle.files) assert.ok(file.size > 0, `Empty file: ${file.path}`)
const readme = read('README.md')
assert.ok(readme.includes(`github:jiebro0721/Observatory#v${manifest.version}`), 'README install tag is stale')
assert.ok(readme.includes(`/archive/refs/tags/v${manifest.version}.zip`), 'README ZIP tag is stale')
for (const path of required.filter(path => path.endsWith('.md'))) {
  for (const [, target] of read(path).matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^(?:https?:|#)/i.test(target)) continue
    const local = posix.join(posix.dirname(path), target.split('#')[0])
    assert.ok(files.has(local), `Broken package link in ${path}: ${target}`)
  }
}
console.log(`${bundle.name}@${bundle.version} · ${files.size} files · ${Object.keys(tasks).length} task guides · package links checked`)
