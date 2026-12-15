const { clickMore } = require('./lib');
// Flight regression: fly the winged cart like a player does, at a phone-like frame rate, and make sure it never crashes by itself.
//   node tests/flight_regression.js
// Needs Playwright with Chromium. three.js is vendored under vendor/three, so nothing needs routing. THREE_DIR (an unpacked three@0.128.0 package) is an optional override.
//
// Inputs are real: pointer events on the on-screen joystick and BOOST button (phone), or held keys (desktop). Nothing sets the cart's
// speed or position. The only hooks are a fixed frame time (clock.getDelta returns 1/20 s or 1/10 s, like a slow phone), a manual
// requestAnimationFrame pump so game time runs faster than real time, WebGL drawing skipped, and the cart's starting heading.
//
// Wings come out at 120 mph with BOOST. Takeoff needs the stick (or W) held forward with BOOST; in the air forward climbs and back (S) dives, so a takeoff must never end in a
// dive into the ground that throws everyone out once the takeoff grace runs out.
const http = require('http'), fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..'), THREE_DIR = process.env.THREE_DIR;
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.png': 'image/png', '.json': 'application/json', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav' };
const serve = port => new Promise(res => { const s = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split('?')[0]); if (p === '/') p = '/index.html';
  fs.readFile(path.join(ROOT, p), (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': MIME[path.extname(p)] || 'application/octet-stream' }); r.end(d); } });
}).listen(port, () => res(s)); });

let failures = 0;
const check = (ok, what) => { console.log((ok ? 'PASS ' : 'FAIL ') + what); if (!ok) failures++; };

async function session(browser, port, { phone, dt, heading = Math.PI, crashesOff = false }) {
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 } : { viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage(); page.setDefaultTimeout(120000);
  const errors = []; page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/GPU stall|WebGL|favicon/i.test(m.text())) errors.push(m.text()); });
  if (THREE_DIR) {
    await page.route(/three\.min\.js$/, r => r.fulfill({ path: path.join(THREE_DIR, 'build/three.min.js'), contentType: 'text/javascript' }));
    await page.route(/GLTFLoader\.js$/, r => r.fulfill({ path: path.join(THREE_DIR, 'examples/js/loaders/GLTFLoader.js'), contentType: 'text/javascript' }));
  }
  if (crashesOff) await page.addInitScript(() => { try { localStorage.setItem('ccg-adult-crash', '0'); } catch (e) {} });
  await page.addInitScript(() => { try { if (!localStorage.getItem('ccg-mode')) localStorage.setItem('ccg-mode', 'chaos'); } catch (e) {} }); // #77: skip the first-launch mode choice, these tests run Full chaos
  await page.goto(`http://localhost:${port}/`); await page.waitForFunction(() => window.__golf);
  await clickMore(page, '#driveBtn'); await page.waitForFunction(() => G.state === 'drive');
  await page.evaluate(([dt, heading]) => { // fixed frame time, manual frame pump, no drawing
    __golf.renderer.render = () => {}; window.__q = [];
    window.requestAnimationFrame = cb => { __q.push(cb); return 0; };
    clock.getDelta = function () { this.elapsedTime += dt; return dt; };
    cart.h = heading; // which way the cart faces at the start (default: the long clear run south from the first tee)
    window.__ev = []; const ej = ejectStart; window.ejectStart = function (...a) { __ev.push(['eject', a[1], FL.air, cart.pos.y - heightAt(cart.pos.x, cart.pos.z)]); return ej.apply(this, a); };
    const ff = flFold; window.flFold = function (...a) { __ev.push(['fold', a[0], FL.air]); return ff.apply(this, a); };
  }, [dt, heading]);
  const frames = s => page.evaluate(n => { for (let i = 0; i < n; i++) __q.splice(0).forEach(cb => cb()); }, Math.round(s / dt));
  const state = () => page.evaluate(() => ({ t: clock.elapsedTime, x: cart.pos.x, z: cart.pos.z, mph: Math.abs(cart.v) * 2.045, fl: FL.on, air: FL.air, alt: cart.pos.y - heightAt(cart.pos.x, cart.pos.z), ej: !!DRV.eject, boat: DRV.boat,
    err: (() => { const tz = 300, tx = coastX(tz) - 450; return wrap(Math.atan2(tx - cart.pos.x, tz - cart.pos.z) - cart.h); })() })); // bearing to a spot inland
  // inputs
  let stick = [0, 0], boostOn = false, jc = null;
  const pe = (id, type, pid, x, y) => page.evaluate(([id, type, pid, x, y]) => document.getElementById(id).dispatchEvent(new PointerEvent(type, { pointerId: pid, clientX: x, clientY: y, bubbles: true, cancelable: true, pointerType: 'touch', isPrimary: pid === 1 })), [id, type, pid, x, y]);
  async function input(st, boost) { // st: joystick offset in px (forward is -y); on desktop it maps to W/S/A/D
    if (phone) {
      if (!jc) { jc = await page.evaluate(() => { const r = document.getElementById('joyBase').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }); await pe('joyZone', 'pointerdown', 1, jc[0], jc[1]); }
      const b = await page.locator('#tSprint').boundingBox(), bx = b.x + b.width / 2, by = b.y + b.height / 2;
      if (boost && !boostOn) await pe('tSprint', 'pointerdown', 2, bx, by); if (!boost && boostOn) await pe('tSprint', 'pointerup', 2, bx, by);
      await pe('joyZone', 'pointermove', 1, jc[0] + st[0], jc[1] + st[1]);
    } else {
      const k = page.keyboard, set = (key, on) => on ? k.down(key) : k.up(key);
      await set('KeyW', st[1] < -20); await set('KeyS', st[1] > 20); await set('KeyA', st[0] < -20); await set('KeyD', st[0] > 20); await set('ShiftLeft', boost);
    }
    stick = st; boostOn = boost;
  }
  return { page, ctx, errors, frames, state, input, events: () => page.evaluate(() => __ev) };
}

// take off: hold forward + BOOST until the wings come out (up to 60 s of game time)
async function takeOff(S, label) {
  await S.input([0, -60], true);
  let r; for (let i = 0; i < 600; i++) { await S.frames(.1); r = await S.state(); if (r.fl || r.ej) break; }
  check(r.fl && !r.ej && r.mph >= 119 && r.mph < 135, `${label}: wings out at 120 mph by holding forward + BOOST (${Math.round(r.mph)} mph, ${r.t.toFixed(1)} s game time)`);
  return r.fl;
}
// fly for `secs` of game time with an input script; returns the first eject/fold seen
async function fly(S, secs, script) {
  const t0 = (await S.state()).t; let r, minAlt = 1e9;
  while (true) { r = await S.state(); if (r.t - t0 >= secs || r.ej || !r.fl) break; if (r.air > 1.5) minAlt = Math.min(minAlt, r.alt); await script(r, r.t - t0); await S.frames(.1); }
  return { r, airTime: r.t - t0, minAlt };
}

(async () => {
  const port = 8700 + Math.floor(Math.random() * 200), srv = await serve(port), browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    // 1. Phone at 20 fps: keep the stick pushed forward and BOOST held the whole time (what players do), then turn, let go of boost, re-boost
    { const S = await session(browser, port, { phone: true, dt: 1 / 20 });
      if (await takeOff(S, 'phone 20 fps')) {
        const a = await fly(S, 12, () => {}); // still holding forward + BOOST
        check(a.r.fl && !a.r.ej, `phone 20 fps: 12 s holding forward + BOOST after takeoff, still flying (lowest ${a.minAlt.toFixed(1)} m)`);
        const b = await fly(S, 14, (r, t) => S.input([t % 6 < 3 ? 60 : -60, t % 5 < 1.5 ? -35 : 0], t % 9 < 6)); // hard turns, pull-ups, boost on and off
        check(b.r.fl && !b.r.ej, `phone 20 fps: 14 more s of hard turns and boost on/off, still flying (lowest ${b.minAlt.toFixed(1)} m)`);
        // let go of everything over land: it glides down and lands, then keeps driving
        const c = await fly(S, 90, r => S.input([r.air < 60 ? Math.max(-60, Math.min(60, -r.err * 90)) : 0, 0], r.air < 40 && Math.abs(r.err) > .3));
        await S.frames(3); const d = await S.state(), ev = await S.events();
        check(!c.r.fl && !d.ej && !d.boat, `phone 20 fps: hands off, it glided down and landed on the ground (${c.airTime.toFixed(0)} s), no eject [${JSON.stringify(ev)}]`);
      }
      check(S.errors.length === 0, `phone: no JS errors ${S.errors.slice(0, 3).join(' | ')}`); await S.ctx.close(); }

    // 2. Desktop at 10 fps (a very slow frame rate): hold W + Shift through takeoff and keep holding them for 25 s
    { const S = await session(browser, port, { phone: false, dt: 1 / 10 });
      if (await takeOff(S, 'desktop 10 fps')) {
        const a = await fly(S, 25, (r, t) => t > 15 ? S.input([t % 4 < 2 ? 60 : -60, -60], true) : null);
        check(a.r.fl && !a.r.ej, `desktop 10 fps: 25 s holding W + Shift (steering for the last 10), still flying (lowest ${a.minAlt.toFixed(1)} m)`);
      }
      check(S.errors.length === 0, `desktop: no JS errors ${S.errors.slice(0, 3).join(' | ')}`); await S.ctx.close(); }

    // 3. A deliberate crash still works: let go, then pull the stick fully back (S) over land and hold it into the ground
    { const S = await session(browser, port, { phone: true, dt: 1 / 20 });
      if (await takeOff(S, 'phone dive')) {
        await fly(S, 10, r => S.input([Math.max(-60, Math.min(60, -r.err * 90)), 0], true));
        const a = await fly(S, 30, () => S.input([0, 60], true)); const ev = await S.events();
        check(a.r.ej && ev.some(e => e[0] === 'eject' && (e[1] === 'landing' || e[1] === 'tree')), `phone dive: holding a full nose-dive into the ground ejects, as a landing or a tree hit (a clear player mistake) [${JSON.stringify(ev)}]`);
      }
      await S.ctx.close(); }

    // 3b. With Crashes turned off in Settings, the same dive just lands
    { const S = await session(browser, port, { phone: true, dt: 1 / 20, crashesOff: true });
      if (await takeOff(S, 'crashes off')) {
        await fly(S, 10, r => S.input([Math.max(-60, Math.min(60, -r.err * 90)), 0], true));
        const a = await fly(S, 30, () => S.input([0, 60], true)); await S.frames(2); const d = await S.state(), ev = await S.events();
        check(!a.r.fl && !d.ej && !ev.some(e => e[0] === 'eject'), `crashes off: the same nose-dive lands instead of ejecting [${JSON.stringify(ev)}]`);
      }
      check(S.errors.length === 0, `crashes off: no JS errors ${S.errors.slice(0, 3).join(' | ')}`); await S.ctx.close(); }

    // 4. 120 mph is easy to reach on a phone from a standstill: ordinary fairway and rough in several directions, no ramps needed
    for (const deg of [180, 200, 285, 300]) {
      const S = await session(browser, port, { phone: true, dt: 1 / 30, heading: deg * Math.PI / 180 }), t0 = (await S.state()).t, p0 = await S.state();
      await S.input([0, -60], true); let r, top = 0; for (let i = 0; i < 200; i++) { await S.frames(.1); r = await S.state(); top = Math.max(top, r.mph); if (r.fl || r.ej) break; }
      const dist = Math.hypot(r.x - p0.x, r.z - p0.z);
      check(r.fl && r.t - t0 < 12, `phone, heading ${deg}°: from a standstill to wings in ${(r.t - t0).toFixed(1)} s and ${dist.toFixed(0)} m (top ${top.toFixed(0)} mph)`);
      await S.ctx.close();
    }

    // 5. Ground driving is unchanged: 30 mph without boost, faster with it
    { const S = await session(browser, port, { phone: false, dt: 1 / 30 });
      await S.input([0, -60], false); let top = 0; for (let i = 0; i < 80; i++) { await S.frames(.1); top = Math.max(top, (await S.state()).mph); }
      check(top > 28 && top <= 32.5, `ground: no boost tops out at 30 mph (saw ${top.toFixed(1)})`);
      await S.input([0, -60], true); for (let i = 0; i < 40; i++) { await S.frames(.1); top = Math.max(top, (await S.state()).mph); }
      check(top > 45, `ground: boost goes past the cap (saw ${top.toFixed(1)})`); await S.ctx.close(); }
  } finally { await browser.close(); srv.close(); }
  console.log(failures ? `${failures} FAILED` : 'ALL PASSED'); process.exit(failures ? 1 : 0);
})();
