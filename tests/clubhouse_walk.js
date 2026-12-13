/* Clubhouse (#210): the 19th Hole bar and Gus the bartender, the three sauna guests (Flo, Pippa, Willow), and walking around the lobby in first person. Run: node tests/clubhouse_walk.js
   (VW / VH set the window; CW_SHOTS=<dir> saves screenshots.) Headless Chromium over file://.
   bar:    the bar and a rigged bartender exist; an order completes for free (count, perk, line); alcohol and cigars are hidden with alcohol off and in Family mode; Family lines are toned down.
   sauna:  three seated guests (Flo, Pippa, Willow) on their own skeletons; they react to the ladle and speak; the Relaxed bonus and the Daisy / Paul cameo still work.
   walk:   from the front door to the bar, both bays, the sauna door and the pro shop along real routes, never inside a collider and never out of bounds; colliders hold when walked into;
           keys, drag-look, the Use prompt (button, E and Enter), Leave at the door, the nav buttons, reduced motion and keyboard focus. */
const lib = require('./lib'); const fs = require('fs'), path = require('path');
const SHOTS = process.env.CW_SHOTS || '';
const results = []; const ok = (name, pass, info) => { results.push({ name, pass: !!pass }); console.log((pass ? 'PASS ' : 'FAIL ') + name + (pass ? '' : ' ' + JSON.stringify(info))); };
(async () => {
  process.env.VW = process.env.VW || '1280'; process.env.VH = process.env.VH || '720';
  const { browser, page, log } = await lib.launch(); const errors = log.errors;
  await page.waitForFunction(() => LOAD.ready, null, { timeout: 240000 }).catch(() => {});
  const nr = on => lib.noRender(page, on), ev = (f, a) => page.evaluate(f, a);
  const shot = async name => { if (!SHOTS) return; await nr(false); await page.waitForTimeout(1500); fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); await nr(true); };
  const mode = () => ev(() => __ci.CLUBI.mode);
  await nr(true); await ev(() => document.getElementById('ciBtn').click()); await page.waitForFunction(() => __ci.CLUBI.mode === 'lobby' && document.getElementById('ciLoad').hidden, null, { timeout: 240000 });
  await page.waitForFunction(() => __ciPeople.gus, null, { timeout: 240000 }).catch(() => {});

  /* ---- the bar and Gus ---- */
  const gus = await ev(() => { const g = __ciPeople.gus; if (!g) return null; let sk = 0, verts = 0; g.fig.traverse(o => { if (o.isSkinnedMesh) { sk++; verts += o.geometry.attributes.position.count; } }); const b = Object.keys(g.bones); return { sk, verts, bones: b.length, need: ['pelvis', 'spine_03', 'head', 'upperarm_l', 'lowerarm_r', 'thigh_l', 'calf_r', 'hand_l'].every(n => b.includes(n)), name: __ciPeople.GUS.name, h: new THREE.Box3().setFromObject(g.fig).getSize(new THREE.Vector3()).y }; });
  ok('bar: Gus is a rigged, skinned character (not a box stand-in)', gus && gus.sk >= 4 && gus.verts > 10000 && gus.bones >= 40 && gus.need && gus.h > 1.6 && gus.h < 2, gus);
  ok('bar: the bartender has a name', gus && gus.name === 'Gus Mulligan', gus);
  const room = await ev(() => { const by = __ci.CLUBI.by; return { menu: !!by.bar_menu_board, sign: Object.keys(by).some(n => /^lobby_/.test(n)), bar: !!__ci.CLUBI.scene.getObjectByName('gus') }; });
  ok('bar: the room has the bar (menu board) and Gus stands behind it', room.menu && room.bar, room);
  const pos = await ev(() => { const g = __ciPeople.gus.fig, p = new THREE.Vector3(); g.getWorldPosition(p); return { x: p.x, y: -p.z }; });
  ok('bar: Gus stands behind the counter, inside the bar strip', pos.x > 4 && pos.x < 7.5 && pos.y < -3.8 && pos.y > -4.8, pos);
  // idle animation: the pose changes over time (polishing, looking at you)
  const a1 = await ev(() => { const b = __ciPeople.gus.bones.hand_l; return b.getWorldPosition(new THREE.Vector3()).toArray(); }); await nr(false); await page.waitForTimeout(1800); await nr(true);
  const a2 = await ev(() => { const b = __ciPeople.gus.bones.hand_l; return b.getWorldPosition(new THREE.Vector3()).toArray(); });
  ok('bar: Gus idles (his hands move: polishing a glass)', Math.hypot(a1[0] - a2[0], a1[1] - a2[1], a1[2] - a2[2]) > .004, [a1, a2]);
  await ev(() => { ADULT.alcohol = true; FAMILY.on = false; try { adultSync(); } catch (e) {} });
  await ev(() => __ci.go('bar')); const m0 = await mode(); ok('bar: the Bar nav button opens the bar menu', m0 === 'bar' && await ev(() => !document.getElementById('ciPanel').classList.contains('hidden')), m0);
  const items = await ev(() => [...document.querySelectorAll('.barItem')].map(b => ({ t: b.textContent, price: b.querySelector('.price').textContent })));
  ok('bar: today\'s menu is shown (drinks, the footlong) and everything is on the house', items.length >= 5 && items.every(i => /On the house/.test(i.price)), items);
  // a known day with a perk drink on the menu, so the perk check is deterministic
  const day = await ev(() => { for (let d = 1; d < 120; d++) { const k = '2026-' + String(1 + (d / 28 | 0)).padStart(2, '0') + '-' + String(1 + d % 28).padStart(2, '0'); if (drinksOfDay(k, true).some(x => x.perk === 'steady')) return k; } return null; });
  await ev(k => { const R = Date; window.__RD = R; const T = new R(k + 'T12:00:00').getTime(); window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(T); } static now() { return T; } }; }, day);
  await ev(() => { ciPanelClose(); __ciPeople.bar(); });
  const idx = await ev(() => __ciPeople.menu().findIndex(d => d.perk === 'steady')); ok('bar: a perk drink (cold brew) is on the menu on a day that has it', idx >= 0, { day, idx });
  const before = await ev(() => ({ served: G.served, steady: !!G.perks.steady, n: __ciPeople.CP.served }));
  await shot('bar-menu'); await ev(i => document.querySelectorAll('.barItem')[i].click(), idx);
  const during = await ev(() => ({ busy: __ciPeople.CP.busy, panelHidden: document.getElementById('ciPanel').classList.contains('hidden'), state: __ciPeople.CP.state, bubble: document.getElementById('cbTxt').textContent, who: document.getElementById('cbWho').textContent }));
  ok('bar: ordering starts the serve animation and Gus answers in a bubble', during.busy && during.panelHidden && during.state === 'serve' && during.who === 'Gus' && during.bubble.length > 5, during);
  await nr(false); await page.waitForTimeout(1500); await shot('bar-serve'); await nr(true);
  await page.waitForFunction(n => __ciPeople.CP.served > n, before.n, { timeout: 60000 });
  const after = await ev(() => ({ served: G.served, steady: !!G.perks.steady, last: __ciPeople.CP.last, panel: !document.getElementById('ciPanel').classList.contains('hidden'), item: !!__ciPeople.CP.counterItem && __ciPeople.CP.counterItem.visible }));
  ok('bar: the order completes for free: the served count goes up and the drink is on the bar', after.served === before.served + 1 && after.last && after.item, after);
  ok('bar: the perk works as from Daisy (cold brew: steady hands)', after.steady && !before.steady, after);
  ok('bar: the menu comes back for another round', after.panel);
  await ev(() => { G.perks.steady = false; });
  await ev(() => { document.querySelector('[data-act="chat"]').click(); }); ok('bar: a chat with Gus shows a line', await ev(() => document.getElementById('cbWho').textContent === 'Gus' && document.getElementById('cbTxt').textContent.length > 8));
  // alcohol and cigars: on only with the setting on and never in Family mode
  const alc = async (a, fam) => { await ev(([a, fam]) => { ADULT.alcohol = a; FAMILY.on = fam; ciPanelClose(); __ciPeople.board(); __ciPeople.bar(); }, [a, fam]); return ev(() => ({ names: __ciPeople.menu().map(d => d.name), alc: __ciPeople.menu().some(d => d.alc), cig: __ciPeople.menu().some(d => d.cigar), dom: [...document.querySelectorAll('.barItem')].map(b => b.textContent).join('|') })); };
  const on = await alc(true, false), off = await alc(false, false), fam = await alc(true, true);
  ok('bar: with alcohol on the menu can carry alcohol and cigars', on.names.some(n => /cigar/i.test(n)) && /Cigar/.test(on.dom), on);
  ok('bar: alcohol off hides every alcoholic drink and the cigars', !off.alc && !off.cig && !/Cigar|Beer|seltzer|Transfusion|Special/.test(off.dom.replace(/Virgin Transfusion/g, '')), off);
  ok('bar: Family mode hides alcohol and cigars even with the alcohol setting on', !fam.alc && !fam.cig && !/Cigar|Beer|Hard seltzer|Cart Path/.test(fam.dom), fam);
  const rej = await ev(() => { ADULT.alcohol = false; const i = DRINK_POOL.findIndex(d => d.alc); const s = G.served; return { ok: __ciPeople.order(9999), s: G.served === s, i }; }); ok('bar: an alcoholic order is refused when it is not allowed', !rej.ok && rej.s, rej);
  const lines = await ev(() => { FAMILY.on = true; ADULT.alcohol = true; ciPanelClose(); __ciPeople.bar(); const t = document.getElementById('cbTxt').textContent; return { t, fam: __ciPeople.GUS.fam.greet.includes(t) }; }); ok('bar: Family mode gets toned-down Family lines', lines.fam, lines);
  const board = await ev(() => { const o = __ci.CLUBI.by.bar_menu_board; return !!(o && o.material && o.material.map); }); ok('bar: the menu board on the wall shows today\'s drinks (a drawn texture)', board);
  await ev(() => { window.Date = window.__RD; FAMILY.on = false; ADULT.alcohol = true; try { adultSync(); } catch (e) {} ciPanelClose(); });
  await ev(() => document.getElementById('ciBack').click());

  /* ---- the sauna guests ---- */
  await ev(() => __ci.go('sauna')); await page.waitForFunction(() => __ciPeople.guests.length === 3, null, { timeout: 240000 }).catch(() => {});
  const gs = await ev(() => __ciPeople.guests.map(R => { let sk = 0, v = 0; R.fig.traverse(o => { if (o.isSkinnedMesh) { sk++; v += o.geometry.attributes.position.count; } }); const p = new THREE.Vector3(); R.fig.getWorldPosition(p); const hd = new THREE.Vector3(); R.bones.head.getWorldPosition(hd); return { id: R.d.id, sk, v, bones: Object.keys(R.bones).length, x: p.x, y: -p.z, head: hd.y, vis: R.fig.visible && __ci.CLUBI.groups.sauna.visible }; }));
  ok('sauna: three guests are there: Flo, Pippa and Willow', gs.length === 3 && gs.map(g => g.id).join() === 'flo,pippa,willow', gs);
  ok('sauna: they are real rigged figures (skinned meshes, a skeleton each)', gs.every(g => g.sk >= 4 && g.v > 10000 && g.bones >= 40), gs);
  ok('sauna: they sit on the bench in the sauna (head height of a seated person, on the lower bench)', gs.every(g => g.vis && g.x > 9.8 && g.x < 12.6 && g.y > .5 && g.y < 1.4 && g.head > 1.1 && g.head < 1.65), gs);
  const wrapped = await ev(() => __ciPeople.guests.map(R => R.fig.children.filter(c => c.isMesh && !c.isSkinnedMesh).length)); ok('sauna: each wears a towel wrap, a lap towel and a towel or hair accessory (cartoon, covered)', wrapped.every(n => n >= 3), wrapped);
  const h0 = await ev(() => __ciPeople.guests.map(R => R.bones.hand_r.getWorldPosition(new THREE.Vector3()).toArray()));
  await nr(false); await page.waitForTimeout(500); await shot('sauna-guests'); await ev(() => __ci.saunaSit()); await nr(false); await page.waitForTimeout(1800); await nr(true);
  const lad0 = await ev(() => ({ steam: __ci.CLUBI.steamBursts || 0, ladles: __ci.sauna.ladles })); await ev(() => __ci.saunaLadle());
  const rea = await ev(() => ({ r: __ciPeople.guests.map(R => R.rt.react > 0), ladles: __ci.sauna.ladles, steam: __ci.CLUBI.steamBursts || 0 }));
  ok('sauna: the ladle still works (steam, heat) and the guests react to it', rea.ladles === lad0.ladles + 1 && rea.r.every(Boolean), { lad0, rea });
  await nr(false); await page.waitForTimeout(1500); await shot('sauna-ladle'); await nr(true);
  const h1 = await ev(() => __ciPeople.guests.map(R => R.bones.hand_r.getWorldPosition(new THREE.Vector3()).toArray()));
  ok('sauna: the guests animate (hands move when they react)', h0.some((h, i) => Math.hypot(h[0] - h1[i][0], h[1] - h1[i][1], h[2] - h1[i][2]) > .01), [h0, h1]);
  await ev(() => { __ciPeople.guestSay('chat'); }); const say = await ev(() => ({ who: document.getElementById('cbWho').textContent, t: document.getElementById('cbTxt').textContent })); ok('sauna: a guest says a line (a sister\'s name on the bubble)', ['Flo', 'Pippa', 'Willow'].includes(say.who) && say.t.length > 8, say);
  const f1 = await ev(() => { FAMILY.on = true; __ciPeople.guestSay('chat'); const t = document.getElementById('cbTxt').textContent; FAMILY.on = false; return t; }); ok('sauna: Family mode uses Family guest lines', typeof f1 === 'string' && f1.length > 5 && !/melt|sweat/i.test(f1), f1);
  // the sauna game itself: heat, the sand timer and the Relaxed bonus, the cameo
  await ev(() => { const S = __ci.sauna; S.sit = S.timerLen - .3; }); await nr(false); await page.waitForTimeout(2500); await nr(true);
  const bo = await ev(() => ({ bonus: __ci.sauna.bonus, relax: PROG.sim.relax, heat: __ci.sauna.heat, cameo: __ci.sauna.cameo })); ok('sauna: the Relaxed bonus still works after the sand timer', bo.bonus && bo.relax === 3, bo);
  ok('sauna: the Daisy / Paul cameo still pops in', bo.cameo === 'daisy' || bo.cameo === 'paul', bo);
  await ev(() => document.getElementById('saLeave').click()); ok('sauna: stepping out returns to the lobby', await mode() === 'lobby');


  /* ---- Family mode (the coordinator's rule): soft drinks and snacks only, full robes in the sauna, no bar or sauna jokes, family wording ---- */
  await ev(() => { FAMILY.on = true; ADULT.alcohol = true; }); await ev(() => __ci.go('sauna')); await page.waitForFunction(() => __ciPeople.guests.length === 3 && __ciPeople.CP.guestFam === true, null, { timeout: 240000 }).catch(() => {});
  const fg = await ev(() => ({ key: __ciPeople.CP.guestKey, n: __ciPeople.guests.length, robes: __ciPeople.guests.map(R => (R.robe || []).length), collar: __ciPeople.guests.map(R => R.fig.children.some(c => c.geometry && c.geometry.type === 'TorusGeometry' && c.rotation.x > 1 && c.position.y > R.restP.upperarm_l.y)), top: __ciPeople.guests.map(R => Math.max(...R.fig.children.filter(c => c.geometry && c.geometry.type === 'LatheGeometry').map(c => { c.geometry.computeBoundingBox(); return c.geometry.boundingBox.max.y; })) - R.restP.upperarm_l.y) }));
  ok('family: the sauna guests wear full robes (sleeves, knee-length skirt, collar up to the neck) on the everyday outfit', fg.n === 3 && fg.key === 'daisy_family' && fg.robes.every(n => n === 6) && fg.collar.every(Boolean) && fg.top.every(t => t > .05), fg);
  await nr(false); await page.waitForTimeout(800); await shot('family-sauna'); await nr(true);
  await ev(() => document.getElementById('saLeave').click());
  const fm = await ev(() => { const m = __ciPeople.menu(), fl = __ciPeople.famLines(), bad = /beer|gin\b|vodka|wine|drunk|tipsy|booze|cigar|sweat|naked|sexy|hot tub|inch|melt|steamy|strip|flirt|hon\b/i, all = [...fl.gus.greet, ...fl.gus.near, ...fl.gus.serve, ...fl.gus.chat, ...fl.gus.bye, ...fl.gus.cigar]; for (const g of Object.values(fl.guests)) for (const k of Object.values(g)) all.push(...k);
    ciPanelClose(); __ciPeople.bar(); const dom = [...document.querySelectorAll('.barItem')].map(b => b.textContent).join('|'); return { names: m.map(d => d.name), alc: m.some(d => d.alc || d.cigar), snack: m.some(d => /hot dog/i.test(d.name)), soft: m.filter(d => d.mix).length, badLines: all.filter(t => bad.test(t)), dom, descs: __ciPeople.BAR_DESC_FAM }; });
  ok('family: the bar serves soft drinks and a snack only (no alcohol, no cigars)', !fm.alc && fm.snack && fm.soft >= 3 && !/Cigar|Beer|seltzer|Cart Path/.test(fm.dom) && !/twelve inches/.test(fm.dom), fm);
  ok('family: Gus\'s and the guests\' Family lines have no bar or sauna jokes (no alcohol, smoke, sweat or innuendo wording)', fm.badLines.length === 0, fm.badLines);
  await ev(() => { ciPanelClose(); FAMILY.on = false; document.getElementById('ciBack').click(); });

  /* ---- walking ---- */
  await ev(() => { PROG.sim.relax = 0; });
  const W = () => ev(() => ({ x: __ciWalk.CW.x, y: __ciWalk.CW.y, yaw: __ciWalk.CW.yaw, active: __ciWalk.CW.active, zone: __ciWalk.CW.zone && __ciWalk.CW.zone.id }));
  ok('walk: in the lobby the player walks (first person)', (await W()).active && await ev(() => document.body.classList.contains('clubwalk')));
  const routes = [['bar', 5.6, -1.9], ['bay1', -3.9, 2.4], ['bay2', 3.9, 2.4], ['sauna', 6.9, -.1], ['shop', -3.3, -1.0], ['scores', 6.3, 3.0]];
  for (const [id, tx, ty] of routes) {
    const r = await ev(([id, tx, ty]) => {
      const w = __ciWalk; w.place(0, -4.05, 0); const path = w.path(w.CW.x, w.CW.y, tx, ty); if (!path) return { id, path: null }; let bad = 0, out = 0, n = 0, worst = 9;
      for (let i = 1; i < path.length; i++) { const dx = path[i][0] - w.CW.x, dy = path[i][1] - w.CW.y, L = Math.hypot(dx, dy), k = Math.max(1, Math.ceil(L / .05)); for (let s = 0; s < k; s++) { w.move(dx / k, dy / k); n++; if (w.hits(w.CW.x, w.CW.y, w.R - .005)) bad++; if (w.CW.x < w.BOUNDS.x0 - 1e-6 || w.CW.x > w.BOUNDS.x1 + 1e-6 || w.CW.y < w.BOUNDS.y0 - 1e-6 || w.CW.y > w.BOUNDS.y1 + 1e-6) out++; } }
      w.CW.zone = w.zoneAt(w.CW.x, w.CW.y); return { id, len: path.length, steps: n, bad, out, end: [+w.CW.x.toFixed(2), +w.CW.y.toFixed(2)], zone: w.CW.zone && w.CW.zone.id, goal: Math.hypot(w.CW.x - tx, w.CW.y - ty) };
    }, [id, tx, ty]);
    ok(`walk: from the front door to the ${id} along a real route, never inside a collider or out of bounds`, r.path !== null && r.bad === 0 && r.out === 0 && r.goal < .25 && r.zone === id, r);
  }
  // colliders hold when walked into: from each side of each solid box, push in for 2 m
  const hold = await ev(() => { const w = __ciWalk; let tried = 0, bad = []; for (const c of w.COLLIDERS) { if (c.r != null) continue; if (/^wall/.test(c.n)) continue; const cx = (c.x0 + c.x1) / 2, cy = (c.y0 + c.y1) / 2;
      for (const [sx, sy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { const px = sx ? (sx < 0 ? c.x0 - .6 : c.x1 + .6) : cx, py = sy ? (sy < 0 ? c.y0 - .6 : c.y1 + .6) : cy; if (w.hits(px, py)) continue; w.CW.x = px; w.CW.y = py; tried++;
        for (let s = 0; s < 60; s++) { w.move(-sx * .04, -sy * .04); if (w.hits(w.CW.x, w.CW.y, w.R - .005)) { bad.push(c.n); break; } } } }
    return { tried, bad: [...new Set(bad)] }; }); ok('walk: every counter, sofa, bench, net and bay wall is solid (walked into from every side)', hold.tried > 40 && hold.bad.length === 0, hold);
  const circ = await ev(() => { const w = __ciWalk; let bad = []; for (const c of w.COLLIDERS) { if (c.r == null) continue; for (const a of [0, 1.57, 3.14, 4.71]) { const px = c.x + Math.cos(a) * 1.2, py = c.y + Math.sin(a) * 1.2; if (w.hits(px, py)) continue; w.CW.x = px; w.CW.y = py; for (let s = 0; s < 60; s++) { w.move(-Math.cos(a) * .04, -Math.sin(a) * .04); if (w.hits(w.CW.x, w.CW.y, w.R - .005)) { bad.push(c.n); break; } } } } return [...new Set(bad)]; }); ok('walk: stools, plants and the golf bag are solid too', circ.length === 0, circ);
  const bounds = await ev(() => { const w = __ciWalk; let out = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { w.place(0, -2.5, 0); for (let s = 0; s < 500; s++) { w.move(dx * .05, dy * .05); if (w.CW.x < w.BOUNDS.x0 - 1e-6 || w.CW.x > w.BOUNDS.x1 + 1e-6 || w.CW.y < w.BOUNDS.y0 - 1e-6 || w.CW.y > w.BOUNDS.y1 + 1e-6) out++; } } w.place(500, 500, 0); const far = [w.CW.x, w.CW.y]; return { out, far }; });
  ok('walk: the player cannot leave the room (25 m in every direction, and a far-off place is pulled back in)', bounds.out === 0 && Math.abs(bounds.far[0]) < 9 && Math.abs(bounds.far[1]) < 6, bounds);
  const wall = await ev(() => { const w = __ciWalk; let bad = 0; for (let x = -7.6; x <= 7.6; x += .4) for (const y of [-4.69, 4.49]) { if (w.hits(x, y)) continue; w.CW.x = x; w.CW.y = y; w.move(0, y < 0 ? -.3 : .3); if (w.hits(w.CW.x, w.CW.y, w.R - .005)) bad++; } return bad; }); ok('walk: the walls hold along their length', wall === 0, wall);
  // real keys, on the real frame loop
  await nr(false); await ev(() => __ciWalk.place(-5, -4.2, Math.PI / 2)); const k0 = await W(); await page.keyboard.down('KeyW'); await page.waitForTimeout(2500); await page.keyboard.up('KeyW'); const k1 = await W();
  ok('walk: W walks forward (the way you face)', k1.x > k0.x + .3, [k0, k1]);
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(1500); await page.keyboard.up('ArrowRight'); const k2 = await W(); ok('walk: the right arrow turns right', k2.yaw > k1.yaw + .2, [k1, k2]);
  await page.keyboard.down('KeyA'); await page.waitForTimeout(1500); await page.keyboard.up('KeyA'); const k3 = await W(); ok('walk: A strafes left (against the way you face)', Math.hypot(k3.x - k2.x, k3.y - k2.y) > .1, [k2, k3]);
  await page.keyboard.down('ArrowDown'); await page.waitForTimeout(1500); await page.keyboard.up('ArrowDown'); const k4 = await W(); ok('walk: the down arrow walks backwards', Math.hypot(k4.x - k3.x, k4.y - k3.y) > .1, [k3, k4]);
  await page.mouse.move(640, 360); await page.mouse.down(); await page.mouse.move(760, 330, { steps: 6 }); await page.mouse.up(); const k5 = await ev(() => ({ yaw: __ciWalk.CW.yaw, pitch: __ciWalk.CW.pitch })); ok('walk: dragging the mouse looks around', Math.abs(k5.yaw - k4.yaw) > .3, [k4, k5]);
  await nr(true);
  // the prompt
  await ev(() => __ciWalk.place(5.6, -1.9, Math.PI)); await page.waitForTimeout(700); const pr = await ev(() => { const b = document.getElementById('ciUse'); return { hidden: b.hidden, txt: b.textContent, tag: b.tagName, tab: b.tabIndex }; });
  ok('walk: at the bar an "Order at the bar" prompt shows (a real, focusable button)', !pr.hidden && /Order at the bar/.test(pr.txt) && pr.tag === 'BUTTON' && pr.tab >= 0, pr);
  await shot('walk-bar-prompt');
  await page.keyboard.press('KeyE'); await page.waitForTimeout(400); ok('walk: E at the bar opens the bar (what the Bar nav button opens)', await mode() === 'bar', await mode());
  await ev(() => document.getElementById('ciBack').click()); await page.waitForTimeout(500); const back = await W(); ok('walk: Lobby returns you to the bar, still walking', await mode() === 'lobby' && back.active && Math.hypot(back.x - 5.6, back.y + 2.0) < .6, back);
  for (const [id, tx, ty, m, key] of [['bay1', -3.9, 2.4, 'bay-menu', 'KeyE'], ['bay2', 3.9, 2.4, 'bay-menu', 'Enter'], ['sauna', 6.9, -.1, 'sauna', 'KeyE'], ['shop', -3.3, -1, 'shop', 'KeyE'], ['scores', 6.3, 3.0, 'scores', 'KeyE']]) {
    await ev(([x, y]) => __ciWalk.place(x, y, 0), [tx, ty]); await page.waitForTimeout(500); const lbl = await ev(() => document.getElementById('ciUse').textContent);
    await page.keyboard.press(key); await page.waitForTimeout(500); const mm = await mode(); ok(`walk: the ${id} prompt ("${lbl.replace(/\s+E$/, '')}") starts the ${m}`, mm === m, { lbl, mm });
    if (id === 'sauna') await ev(() => document.getElementById('saLeave').click()); else await ev(() => { ciPanelClose(); document.getElementById('ciBack').click(); }); await page.waitForTimeout(400);
  }
  // keyboard focus: the prompt is a button; Enter on it works; the nav buttons stay reachable
  await ev(() => __ciWalk.place(-3.3, -1, -Math.PI / 2)); await page.waitForTimeout(500); await ev(() => document.getElementById('ciUse').focus()); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  ok('walk: keyboard focus on the prompt button and Enter uses it', await mode() === 'shop', await mode()); await ev(() => { ciPanelClose(); document.getElementById('ciBack').click(); }); await page.waitForTimeout(300);
  const nav = await ev(() => [...document.querySelectorAll('#ciNav button')].map(b => b.dataset.go).join()); ok('walk: the nav buttons are still there as shortcuts', nav === 'bay1,bay2,sauna,shop,bar,scores', nav);
  await ev(() => document.querySelector('#ciNav [data-go="bay2"]').click()); await page.waitForTimeout(300); ok('walk: a nav button works from anywhere (Bay 2)', await mode() === 'bay-menu', await mode());
  await ev(() => { ciPanelClose(); document.getElementById('ciBack').click(); }); await page.waitForTimeout(300);
  // Leave through the front door
  await ev(() => __ciWalk.place(0, -4.0, 0)); await page.waitForTimeout(500); const lv = await ev(() => document.getElementById('ciUse').textContent); await page.keyboard.press('KeyE'); await page.waitForTimeout(600);
  const out = await ev(() => ({ st: G.state, on: __ci.CLUBI.on, title: !document.getElementById('title').classList.contains('hidden') })); ok('walk: the front door prompt says Leave and E leaves (back to the title)', /Leave/.test(lv) && out.st === 'title' && !out.on && out.title, { lv, out });
  // reduced motion: no head bob; the room still works
  await page.emulateMedia({ reducedMotion: 'reduce' }); await ev(() => document.getElementById('ciBtn').click()); await page.waitForFunction(() => __ci.CLUBI.mode === 'lobby' && document.getElementById('ciLoad').hidden); await nr(false);
  await ev(() => { __ciWalk.place(0, -3.0, 0); __ciWalk.CW.moved = 5; __ciWalk.CW.bob = 1.5; }); await page.waitForTimeout(500);
  const rm = await ev(() => ({ y: __ciWalk.pose().pos.y, reduce: reduceMotion() })); ok('walk: reduced motion switches off the walking bob', rm.reduce && Math.abs(rm.y - 1.65) < 1e-6, rm);
  await nr(true); await ev(() => document.getElementById('ciBack').click()); await page.emulateMedia({ reducedMotion: 'no-preference' });

  /* ---- phones: the walking stick never covers the nav buttons or the prompt (portrait and landscape) ---- */
  for (const dn of ['iPhone 14', 'iPhone SE', 'iPhone 14 landscape', 'iPhone SE landscape']) {
    const L = await lib.launch({ deviceName: dn }); const pg = L.page; await pg.waitForFunction(() => LOAD.ready, null, { timeout: 240000 }).catch(() => {}); await lib.noRender(pg, true);
    await pg.evaluate(() => document.getElementById('ciBtn').click()); await pg.waitForFunction(() => __ci.CLUBI.mode === 'lobby' && document.getElementById('ciLoad').hidden, null, { timeout: 240000 });
    await pg.evaluate(() => __ciWalk.place(5.6, -1.9, Math.PI)); await pg.waitForTimeout(800);
    const r = await pg.evaluate(() => { const bb = e => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, w: r.width }; }, hit = (a, b) => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;
      const stick = [document.getElementById('joyBase')].map(bb)[0], vis = e => { const c = getComputedStyle(e); return !e.hidden && c.display !== 'none' && e.getBoundingClientRect().width > 1; };
      const targets = [...document.querySelectorAll('#ciNav button'), document.getElementById('ciUse')].filter(vis); return { stick, shown: vis(document.getElementById('joyBase')), n: targets.length, hits: targets.filter(e => hit(bb(e), stick)).map(e => e.textContent.trim()), off: targets.filter(e => { const b = bb(e); return b.l < -1 || b.r > innerWidth + 1 || b.b > innerHeight + 1; }).map(e => e.textContent.trim()) }; });
    ok(`walk: on ${dn} the stick overlaps no nav button or prompt, and nothing is off screen`, r.shown && r.n >= 7 && r.hits.length === 0 && r.off.length === 0, r);
    await L.browser.close();
  }
  ok('no page errors', errors.length === 0, errors.slice(0, 3));
  const fails = results.filter(r => !r.pass).length; console.log(`\n${results.length - fails}/${results.length} passed`); await browser.close(); process.exit(fails ? 1 : 0);
})().catch(e => { console.error('FATAL', e); process.exit(2); });
