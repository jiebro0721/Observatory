import { build } from 'esbuild'

// Parse every authored file independently, including unimported modules and CSS
// that the client build embeds as text. Never execute the code or emit files.
const { warnings, outputFiles } = await build({
  entryPoints: [
    'index.js', 'package.json', 'locale/**/*.json',
    'server/**/*.js', 'scripts/**/*.js', 'test/**/*.js',
    'ui/**/*.js', 'ui/**/*.jsx', 'ui/**/*.css',
  ],
  outdir: '.check/lint',
  write: false,
  logLevel: 'warning',
})

// Syntax errors already fail the build. Also reject diagnostics such as duplicate
// object keys, repeated switch cases and accidental newlines after return.
if (warnings.length) process.exitCode = 1
else console.log(`Static checks passed for ${outputFiles.length} files`)
