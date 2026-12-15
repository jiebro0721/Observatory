import { readFileSync } from 'node:fs'
import test from 'node:test'
import assert from 'node:assert/strict'

function repositories(markdown) {
  return new Set([...markdown.matchAll(/https?:\/\/github\.com\/([\w.-]+\/[\w.-]+)/gi)]
    .map(match=>match[1].replace(/\.git$/i,'').toLowerCase()))
}

test('PROJECT 中的 GitHub 参考项目、依赖与示例均出现在 README 致谢中',()=>{
  const project=readFileSync(new URL('../PROJECT.md',import.meta.url),'utf8')
  const readme=readFileSync(new URL('../README.md',import.meta.url),'utf8')
  const section=readme.split(/^## 致谢\s*$/m)[1]?.split(/^## /m)[0]
  assert.ok(section,'README 缺少致谢章节')
  const mentioned=repositories(project), credited=repositories(section)
  assert.ok(mentioned.size>0,'PROJECT 缺少参考项目链接')
  assert.deepEqual([...mentioned.difference(credited)],[],'以下项目需要补入 README 致谢')
  assert.deepEqual([...credited.difference(mentioned)],[],'以下致谢项目需要补入 PROJECT 参考来源')
})
