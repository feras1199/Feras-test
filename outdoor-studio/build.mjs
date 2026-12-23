import { build } from 'esbuild'
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
mkdirSync('dist', { recursive: true })
// Puts every picture and model inside the one page, so it needs no other files or network.
const assets = { name: 'assets', setup(b) { b.onResolve({ filter: /^studio-assets$/ }, () => ({ path: 'studio-assets', namespace: 'assets' })); b.onLoad({ filter: /.*/, namespace: 'assets' }, () => ({ loader: 'json', contents: JSON.stringify(Object.fromEntries(readdirSync('assets').filter((f) => /\.(webp|bin)$/.test(f)).map((f) => [f, `data:${f.endsWith('bin') ? 'application/octet-stream' : 'image/webp'};base64,${readFileSync('assets/' + f).toString('base64')}`]))) })) } }
const r = await build({ entryPoints: ['src/main.ts'], bundle: true, write: false, format: 'iife', target: 'es2022', minify: true, external: ['html2canvas', 'dompurify', 'canvg'], legalComments: 'eof', plugins: [assets] })
const js = r.outputFiles[0].text.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--')
writeFileSync('dist/index.html', readFileSync('src/page.html', 'utf8').replace('/*APP*/', () => js))
console.log(`dist/index.html ${(js.length / 1e6).toFixed(2)} MB`)
