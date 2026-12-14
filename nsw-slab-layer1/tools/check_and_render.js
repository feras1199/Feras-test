// Headless check + render harness. Usage: node check_and_render.js <path-to-three.min.js> [outdir]
// Loads index.html, serves Three.js locally, runs the in-page clash/level checker for R1 and R2,
// and saves screenshots of key steps.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const three = process.argv[2]; const out = process.argv[3] || path.join(__dirname, '..', 'renders');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist'] });
  const p = await b.newPage({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
  const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await p.route('**/three.min.js', r => r.fulfill({ path: three, contentType: 'application/javascript' }));
  await p.route('https://fonts.googleapis.com/**', r => r.fulfill({ body: '', contentType: 'text/css' }));
  await p.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await p.waitForFunction(() => window.NSW && document.querySelector('#view canvas'), null, { timeout: 30000 });
  const res = await p.evaluate(() => ['R1', 'R2'].map(k => { const R = NSW.runChecks(k); return { k, pass: R.pass, out: R.out } }));
  for (const r of res) {
    console.log(`\n=== ${r.k}: ${r.pass ? 'PASS' : 'FAIL'}`);
    r.out.forEach(o => console.log(`${o.info ? ' i ' : o.ok ? ' ✓ ' : ' ✗ '}${o.sub ? '   ' : ''}${o.msg}  [${o.ref}]`));
  }
  const shots = [
    ['01_step01_natural_iso', { rev: 'R2', step: 1, cam: 'iso' }],
    ['02_step04_sediment', { rev: 'R2', step: 4, cam: 'iso' }],
    ['03_step06_cutfill', { rev: 'R2', step: 6, cam: 'iso', ve: 3 }],
    ['04_step09_plumbing', { rev: 'R2', step: 9, cam: 'iso' }],
    ['05_step10_trenches', { rev: 'R2', step: 10, cam: 'iso' }],
    ['06_step14_steel', { rev: 'R2', step: 14, cam: 'iso' }],
    ['07_step15_exploded', { rev: 'R2', step: 15, cam: 'iso', exp: 1 }],
    ['08_R1_clashes', { rev: 'R1', step: 15, cam: 'iso' }],
    ['09_R2_section_cut', { rev: 'R2', step: 15, cam: 'side', clip: true, sec: 'long', secpos: 12.0, ve: 3 }],
    ['11_R2_cross_cut', { rev: 'R2', step: 15, cam: 'front', clip: true, sec: 'cross', secpos: 23.0, ve: 3 }],
    ['10_plan', { rev: 'R2', step: 14, cam: 'plan' }],
  ];
  for (const [name, o] of shots) {
    await p.evaluate(o => { NSW.setRev(o.rev); NSW.setStep(o.step); NSW.setView({ exp: o.exp || 0, ve: o.ve || 1, clip: !!o.clip, sec: o.sec || 'long', secpos: o.secpos ?? 12 }); NSW.preset(o.cam);
      document.getElementById('exp').value = o.exp || 0; }, o);
    await p.waitForTimeout(700);
    await p.screenshot({ path: path.join(out, name + '.png') });
  }
  for (const [name, o] of [['12_svg_long_x14_drain_main', { sec: 'long', secpos: 14.0 }], ['13_svg_cross_z23_drainA', { sec: 'cross', secpos: 23.0 }], ['14_svg_R1_long_x9', { sec: 'long', secpos: 9.0, rev: 'R1' }]]) {
    await p.evaluate(o => { NSW.setRev(o.rev || 'R2'); NSW.setStep(15); NSW.setView({ clip: false, sec: o.sec, secpos: o.secpos, ve: 1, exp: 0 }); }, o);
    await p.waitForTimeout(300);
    await (await p.$('#secsvg')).screenshot({ path: path.join(out, name + '.png') });
  }
  await p.setViewportSize({ width: 1400, height: 2600 });
  await p.evaluate(() => { NSW.setRev('R2'); NSW.setStep(15); });
  await p.waitForTimeout(400);
  await (await p.$('aside')).screenshot({ path: path.join(out, '15_sidepanel_R2.png') });
  console.log('\nErrors:', errs.length ? errs.join('\n') : 'none');
  await b.close();
})();
