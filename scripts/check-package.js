import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { posix } from 'node:path'
import { controls, guideTopics, tasks } from '../server/tasks.js'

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
  'LICENSE', 'README.md', 'CONTRIBUTING.md', 'CHANGELOG.md',
  'docs/README.md', 'docs/COMPATIBILITY.md', 'docs/REFERENCES.md', 'docs/GUIDE.md', 'docs/QUICKSTART.md', 'docs/TESTING.md',
  'docs/assets/observatory.svg', 'docs/assets/watch-before.png', 'docs/assets/watch-after.png',
  'docs/assets/watch-board.png', 'docs/assets/watch-sources.png', 'docs/assets/watch-runs.png',
  ...readdirSync('server').filter(name => name.endsWith('.js')).map(name => `server/${name}`),
  ...Object.keys(tasks).map(name => `skills/${name}/SKILL.md`),
  ...Object.keys(guideTopics).map(name => `skills/shared/${name}.md`),
]
assert.deepEqual([...files].sort(), required.sort(), 'Check package.json files and the package checklist')
for (const file of bundle.files) assert.ok(file.size > 0, `Empty file: ${file.path}`)
// Git installs and source archives include tracked files outside npm's files list.
// Use only repository rules, not a contributor's global Git excludes. Unzipped
// releases must also be checkable without Git or a surrounding repository.
if (existsSync('.git')) {
  const listed = (...args) => execFileSync('git', ['ls-files', '-z', ...args], { encoding:'utf8' }).split('\0').filter(Boolean)
  assert.deepEqual(listed('-ci', '--exclude-per-directory=.gitignore'), [], 'Tracked files match repository ignore rules')
  const tracked = new Set(listed())
  assert.deepEqual(required.filter(file => !tracked.has(file)), [], 'Package files missing from Git; stage new files before checking')
}
const readme = read('README.md')
// Branch builds may not have a release tag. Keep the two install routes usable
// and check any advertised release against the manifest, not an assumed tag.
assert.ok(readme.includes('github:jiebro0721/Observatory#main'), 'Missing main install spec')
assert.ok(readme.includes('/archive/refs/heads/main.zip'), 'Missing main ZIP link')
assert.ok(readme.includes(`**${manifest.version}**`), 'README package version is stale')
if (readme.includes('github:jiebro0721/Observatory#v') || readme.includes('/archive/refs/tags/v')) {
  assert.ok(readme.includes(`github:jiebro0721/Observatory#v${manifest.version}`), 'Missing release install spec')
  assert.ok(readme.includes(`/archive/refs/tags/v${manifest.version}.zip`), 'Missing release ZIP link')
}
for (const [,version] of readme.matchAll(/(?:github:jiebro0721\/Observatory#v|\/archive\/refs\/tags\/v)(\d+\.\d+\.\d+)/g)) {
  assert.equal(version, manifest.version, 'README install tag is stale')
}
const commands = [...readme.matchAll(/^\|\s*`\/ob (\w+)`\s*\|/gm)].map(match => match[1])
assert.deepEqual(commands.sort(), [...Object.keys(controls), ...Object.keys(tasks)].sort(), 'README command table is out of sync')
const assets = new Set()
for (const path of required.filter(path => path.endsWith('.md'))) {
  // The GitHub front page uses HTML for centered navigation and screenshots.
  for (const [, markdown, html] of read(path).matchAll(/\]\(([^)\s]+)\)|\b(?:href|src)="([^"]+)"/g)) {
    const target = markdown || html
    if (/^(?:https?:|#)/i.test(target)) continue
    const local = posix.join(posix.dirname(path), target.split('#')[0])
    assert.ok(files.has(local), `Broken package link in ${path}: ${target}`)
    if (local.startsWith('docs/assets/')) assets.add(local)
  }
}
assert.deepEqual(assets, new Set(required.filter(path => path.startsWith('docs/assets/'))), 'Unreferenced documentation asset')
console.log(`${bundle.name}@${bundle.version} · ${files.size} files · ${Object.keys(tasks).length} task guides · ${Object.keys(guideTopics).length} shared guides · ${commands.length} commands · ${assets.size} documentation assets · package links checked`)
