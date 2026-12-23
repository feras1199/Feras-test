// Scanned materials, sky, water and plants for the 3D view. All sources are CC0, see scripts/textures.py and scripts/models.mjs.
import files from 'studio-assets'
import * as THREE from 'three'
/** Real width of each scan in metres, so bricks, boards and stone grain show at true size. */
const SIZE: Record<string, number> = { travertine: 1.2, silver: 1.2, granite: 0.9, greystone: 0.9, bluestone: 2, sandstone: 1.6, porcelain: 1.8, aggregate: 1.1, grass: 2.2, cladding: 1.9, render: 2.4, redbrick: 1.03, darkbrick: 1.9, boards: 1.8, metal: 2.7, rooftile: 7, terracotta: 2.5, timber: 1.83, floor: 1.8, soil: 1.3, gravel: 1.2 }
const store = new Map<string, THREE.Texture>()
/** Called whenever a picture finishes loading, so the view can redraw. */
export const loaded = { waiting: 0, tell: new Set<() => void>() }
const done = () => { loaded.waiting--; loaded.tell.forEach((f) => f()) }
function picture(name: string, use: (i: HTMLImageElement) => void) { const i = new Image(); loaded.waiting++; i.onload = () => { use(i); done() }; i.onerror = done; i.src = files[name] }
export function texture(name: string, colour: boolean, size = 1) {
  if (!files[name + '.webp']) throw Error('No picture called ' + name)
  let t = store.get(name); if (t) return t
  t = new THREE.Texture(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(1 / size, 1 / size); if (colour) t.colorSpace = THREE.SRGBColorSpace; store.set(name, t); picture(name + '.webp', (i) => { t.image = i; t.needsUpdate = true }); return t
}
function canvas(name: string, px: number, size: number, colour: boolean, paint: (g: CanvasRenderingContext2D, d: ImageData) => void) {
  let t = store.get(name); if (t) return t
  const c = document.createElement('canvas'); c.width = c.height = px; const g = c.getContext('2d')!, d = g.createImageData(px, px); paint(g, d); t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; t.repeat.set(1 / size, 1 / size); if (colour) t.colorSpace = THREE.SRGBColorSpace; store.set(name, t); return t
}
export const random = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
/** Loads the colour, bump and shine of a scanned surface as one material. Vertex colours tint it. */
export function surface(name: string, o: THREE.MeshStandardMaterialParameters & { bump?: number } = {}) {
  const { bump = 1, ...rest } = o, s = SIZE[name] || 1, m = new THREE.MeshStandardMaterial({ map: rest.map ?? texture(name + '-c', true, s), normalMap: texture(name + '-n', false, s), roughnessMap: texture(name + '-r', false, s), roughness: 1, side: THREE.DoubleSide, vertexColors: true, ...rest }); m.normalScale.set(bump, bump); return m
}
/** Breaks up the repeat of the grass with large soft patches. */
export function lawn() {
  const m = surface('grass', { bump: 1.4 }); m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLawn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLawn = position;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLawn;\nfloat lh(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}\nfloat ln(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(lh(i),lh(i+vec2(1,0)),f.x),mix(lh(i+vec2(0,1)),lh(i+vec2(1,1)),f.x),f.y);}').replace('#include <map_fragment>', '#include <map_fragment>\nfloat lp=ln(vLawn.xz*.35)*.5+ln(vLawn.xz*1.3)*.3+ln(vLawn.xz*5.)*.2;diffuseColor.rgb*=mix(vec3(.86,.98,.86),vec3(1.42,1.5,1.2),lp);')
  }; m.customProgramCacheKey = () => 'lawn'; return m
}
export function ripples() {
  return canvas('ripples', 256, 2.4, false, (g, d) => {
    const n = 256, r = random(5), W = Array.from({ length: 26 }, () => { const a = r() * 7, f = 2 + r() * 9; return [Math.round(Math.cos(a) * f), Math.round(Math.sin(a) * f), r() * 7, 1 / (1 + f)] }), h = (x: number, y: number) => W.reduce((s, w) => s + w[3] * Math.sin(((x * w[0] + y * w[1]) / n) * Math.PI * 2 + w[2]), 0)
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = h(x, y) - h(x + 1, y), v = h(x, y) - h(x, y + 1), k = (y * n + x) * 4; d.data[k] = 128 + u * 420; d.data[k + 1] = 128 + v * 420; d.data[k + 2] = 235; d.data[k + 3] = 255 } g.putImageData(d, 0, 0)
  })
}
function caustics() {
  return canvas('caustics', 256, 1.7, true, (g, d) => {
    const n = 256, r = random(9), P = Array.from({ length: 34 }, () => [r() * n, r() * n])
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let a = 1e9, b = 1e9; const X = x + 7 * Math.sin((y / n) * 25.13), Y = y + 7 * Math.sin((x / n) * 25.13); for (const q of P) { let u = Math.abs(X - q[0]) % n, v = Math.abs(Y - q[1]) % n; u = Math.min(u, n - u); v = Math.min(v, n - v); const e = Math.hypot(u, v); if (e < a) { b = a; a = e } else if (e < b) b = e } const c = Math.pow(Math.max(0, 1 - (b - a) / 11), 2.4) * 255, k = (y * n + x) * 4; d.data[k] = c * 0.75; d.data[k + 1] = c * 0.97; d.data[k + 2] = c; d.data[k + 3] = 255 } g.putImageData(d, 0, 0)
  })
}
const POOLS: Record<string, [number, string]> = { blue: [0, '#4fb0cb'], white: [1, '#a5dfe2'], dark: [1, '#3d626b'] }
/** Pool lining: 25 mm mosaic or pebble, already tinted by the depth of water above it. */
export function lining(id: string) {
  const [pebble, tint] = POOLS[id] || POOLS.blue, map = canvas(pebble ? 'pebble' : 'mosaic', 512, 0.5, true, (g) => {
    const r = random(3); g.fillStyle = pebble ? '#bfbfb8' : '#d8e4e4'; g.fillRect(0, 0, 512, 512)
    if (pebble) for (let i = 0; i < 9000; i++) { const v = 150 + r() * 105; g.fillStyle = `rgb(${v},${v * 0.985},${v * 0.95})`; g.beginPath(); g.ellipse(r() * 512, r() * 512, 2 + r() * 4, 2 + r() * 3, r() * 3, 0, 7); g.fill() }
    else for (let y = 0; y < 20; y++) for (let x = 0; x < 20; x++) { const v = r(); g.fillStyle = `hsl(${193 + v * 14},${35 + r() * 30}%,${56 + r() * 26}%)`; g.fillRect(x * 25.6 + 1, y * 25.6 + 1, 23.6, 23.6) }
  })
  return new THREE.MeshStandardMaterial({ map, color: tint, vertexColors: true, roughness: 0.5, side: THREE.DoubleSide, emissive: '#bdf3ff', emissiveMap: caustics(), emissiveIntensity: id === 'dark' ? 0.12 : 0.3 })
}
/** Reflection only: drawn on top of a surface and added to it, which is how water and glass really look. */
export const shine = (env: THREE.Texture | null, water: boolean) => new THREE.MeshStandardMaterial({ color: '#000000', roughness: water ? 0.06 : 0.02, normalMap: water ? ripples() : null, normalScale: new THREE.Vector2(0.3, 0.3), envMap: env, envMapIntensity: water ? 1.1 : 1.6, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
/** Sky picture, turned so its sun sits where the light comes from, with the ground filled in below the horizon. */
export const SKIES = {
  day: { file: 'sky-day', at: 0.605, sun: new THREE.Vector3(-0.72, 0.66, 0.36).normalize(), colour: '#ffe9c9', power: 4.6, fill: 2.3, fillC: '#dbe8fb', env: 0.72, back: 1.25, exposure: 0.98, fog: '#c4d0d8', ground: '#707a4c' },
  evening: { file: 'sky-evening', at: 0.637, sun: new THREE.Vector3(-0.86, 0.2, 0.47).normalize(), colour: '#ffb070', power: 1.7, fill: 0.7, fillC: '#b3bbe6', env: 0.5, back: 0.7, exposure: 1, fog: '#77738a', ground: '#2b2f26' },
}
export type Sky = keyof typeof SKIES
export function sky(id: Sky, use: (t: THREE.Texture) => void) {
  const k = SKIES[id], old = store.get(k.file); if (old) return use(old)
  picture(k.file + '.webp', (i) => { const c = document.createElement('canvas'), w = (c.width = i.width), h = (c.height = i.height), g = c.getContext('2d')!, u = Math.atan2(k.sun.z, k.sun.x) / (2 * Math.PI) + 0.5, dx = (((u - k.at) % 1) + 1) % 1 * w; g.drawImage(i, dx, 0); g.drawImage(i, dx - w, 0); const f = g.createLinearGradient(0, h * 0.5, 0, h); f.addColorStop(0, k.fog); f.addColorStop(0.03, k.ground); f.addColorStop(1, k.ground); g.fillStyle = f; g.fillRect(0, h * 0.5, w, h / 2); const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.SRGBColorSpace; store.set(k.file, t); use(t) })
}
/** Leaves let less light through in the evening. */
export const leaves = (k: number) => { for (const l of Object.values(props3d())) for (const q of l) if (q.mat.userData.lit) q.mat.emissiveIntensity = q.mat.userData.day * k }
/** A picture fill for the 2D plan. */
export const pattern = (id: string, name: string, mm = (SIZE[name] || 1) * 1000) => `<pattern id="${id}" patternUnits="userSpaceOnUse" width="${mm}" height="${mm}"><image href="${files[name + '-c.webp']}" width="${mm}" height="${mm}" preserveAspectRatio="none"/></pattern>`
export interface Prop { geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial }
let kit: Record<string, Prop[]> | null = null
/** Unpacks the plants and furniture once and shares them between all copies. */
export function props3d() {
  if (kit) return kit; kit = {}; const raw = atob(files['props.bin'].split(',')[1]), u8 = new Uint8Array(raw.length); for (let i = 0; i < raw.length; i++) u8[i] = raw.charCodeAt(i)
  const len = new DataView(u8.buffer).getUint32(0, true), list = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + len))), at = 4 + len, mats: Record<string, THREE.MeshStandardMaterial> = {}
  for (const m of list) { const P = new Uint16Array(u8.buffer, at + m.p, m.n * 4), U = new Uint16Array(u8.buffer, at + m.u, m.n * 2), N = new Int8Array(u8.buffer, at + m.nn, m.n * 4), pos = new Float32Array(m.n * 3), nor = new Float32Array(m.n * 3), uv = new Float32Array(m.n * 2); for (let i = 0; i < m.n; i++) { for (let j = 0; j < 3; j++) { pos[i * 3 + j] = P[i * 4 + j] * m.s + m.lo[j]; nor[i * 3 + j] = N[i * 4 + j] / 127 } uv[i * 2] = U[i * 2] * m.us + m.ulo; uv[i * 2 + 1] = 1 - (U[i * 2 + 1] * m.us + m.ulo) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(m.n > 65535 ? new Uint32Array(u8.buffer, at + m.i, m.k) : new Uint16Array(u8.buffer, at + m.i, m.k), 1))
    const leaf = !['bark', 'table', 'chair'].includes(m.tex); mats[m.tex] ||= new THREE.MeshStandardMaterial({ map: texture(m.tex + '-m', true), roughness: leaf ? 0.65 : 0.8, side: leaf ? THREE.DoubleSide : THREE.FrontSide, alphaTest: leaf ? 0.35 : 0, color: { leaf: '#f4ffb4', fern: '#f0ffc8', shrub: '#f4ffd8', bush: '#d6eea6' }[m.tex as string] || '#ffffff' }); if (leaf && !mats[m.tex].userData.lit) { const q = mats[m.tex]; q.userData.lit = true; q.emissiveMap = q.map; q.emissive.set('#a5b03a'); q.emissiveIntensity = 0.42; q.userData.day = 0.42 } // light coming through the leaves
    (kit[m.name] ||= []).push({ geo: g, mat: mats[m.tex] }) }
  return kit
}
