import { build } from 'esbuild'
import { spawnSync } from 'node:child_process'
await build({ entryPoints: ['tests/engine.test.ts', 'tests/full.test.ts'], bundle: true, platform: 'node', format: 'esm', outdir: 'dist', outExtension: { '.js': '.mjs' }, logLevel: 'warning', external: ['canvg', 'html2canvas', 'dompurify'] })
process.exit(spawnSync('node', ['--test', 'dist/engine.test.mjs', 'dist/full.test.mjs'], { stdio: 'inherit' }).status)
