import { build } from 'esbuild'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
mkdirSync('dist', { recursive: true })
const r = await build({ entryPoints: ['src/main.ts'], bundle: true, write: false, format: 'iife', target: 'es2022', minify: true, external: ['html2canvas', 'dompurify', 'canvg'], legalComments: 'eof' })
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')
writeFileSync('dist/index.html', readFileSync('src/page.html', 'utf8').replace('/*APP*/', () => js))
console.log(`dist/index.html ${(js.length / 1e6).toFixed(2)} MB`)
