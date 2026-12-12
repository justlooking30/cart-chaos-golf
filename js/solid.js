'use strict';
// Solid structures: one shared collision registry for everything fixed that the cart must not drive through.
//
// A structure registers a simple collider when it is built (loadHole() calls solidReset() first, so each hole starts clean):
//   solidCircle(x, z, r, { y0, y1, name })                   a pole, post, trunk or boulder (world yards)
//   solidBox(cx, cz, hu, hv, ang, { y0, y1, name })          an oriented box: centre, half sizes, and ang = the yaw of its local "u" axis, which points (sin ang, cos ang);
//                                                            "v" points (cos ang, -sin ang). That is the same convention the bridges use, and the clubhouse's local z is u.
// y0 / y1 are absolute world heights (default: any height). The cart passes over a collider whose top is below its wheels and under one whose bottom is above its roof.
// Options: soft: true = only a cart you drive yourself bumps into it (the chase's self-driving cart ignores it, so it can still park at a ball beside a flagstick);
//          name = what the bonk message says ("the bridge rail").
// Doorways and drive-through gaps are simply left out of the boxes. Characters are never colliders (the run-over still works).
// Colliders live in a spatial grid (SOLID_CELL yards), so a query touches only the few near the cart: cheap on a phone.
const SOLID_CELL = 16;
const SOLID = { grid: new Map(), all: [], near: [], stamp: 0, hitT: 0, last: null };
const CART_BODY = { r: .72, off: [-.55, .55], top: 1.9, foot: .25 }; // the cart as two circles along its length (it is about 1.4 wide and 2.5 long), 1.9 tall
// is this collider in the cart's way right now? (height test; a bridge deck's underside only counts when the cart is not riding on a deck)
function solidActive(c, cy, ai) {
  if ((ai && c.soft) || cy + CART_BODY.top <= c.y0 || cy + CART_BODY.foot >= c.y1) return false;
  if (c.deck) { const b = bridgeY(cart.pos.x, cart.pos.z); if (b > -1e8 && b <= cy + .8) return false; }
  return true;
}
function solidReset() { SOLID.grid.clear(); SOLID.all.length = 0; SOLID.last = null; }
function solidAdd(c, minX, maxX, minZ, maxZ) {
  c.q = 0; SOLID.all.push(c);
  const i0 = Math.floor(minX / SOLID_CELL), i1 = Math.floor(maxX / SOLID_CELL), j0 = Math.floor(minZ / SOLID_CELL), j1 = Math.floor(maxZ / SOLID_CELL);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = i + ',' + j; let a = SOLID.grid.get(k); if (!a) SOLID.grid.set(k, a = []); a.push(c); }
  return c;
}
function solidCircle(x, z, r, o = {}) {
  return solidAdd({ k: 0, x, z, r, y0: o.y0 ?? -1e9, y1: o.y1 ?? 1e9, soft: !!o.soft, deck: !!o.deck, name: o.name || 'obstacle' }, x - r, x + r, z - r, z + r);
}
function solidBox(cx, cz, hu, hv, ang, o = {}) {
  const sa = Math.sin(ang), ca = Math.cos(ang), ex = Math.abs(hu * sa) + Math.abs(hv * ca), ez = Math.abs(hu * ca) + Math.abs(hv * sa);
  return solidAdd({ k: 1, x: cx, z: cz, hu, hv, sa, ca, y0: o.y0 ?? -1e9, y1: o.y1 ?? 1e9, soft: !!o.soft, deck: !!o.deck, name: o.name || 'wall' }, cx - ex, cx + ex, cz - ez, cz + ez);
}
// push a circle (px, pz, rad) out of one collider; returns { nx, nz, pen } (unit normal pointing away from the structure) or null
function solidPushOut(c, px, pz, rad) {
  if (c.k === 0) {
    const dx = px - c.x, dz = pz - c.z, d = Math.hypot(dx, dz), min = c.r + rad; if (d >= min) return null;
    return d > 1e-6 ? { nx: dx / d, nz: dz / d, pen: min - d } : { nx: 1, nz: 0, pen: min };
  }
  const dx = px - c.x, dz = pz - c.z, u = dx * c.sa + dz * c.ca, v = dx * c.ca - dz * c.sa, cu = clamp(u, -c.hu, c.hu), cv = clamp(v, -c.hv, c.hv), du = u - cu, dv = v - cv, d2 = du * du + dv * dv;
  if (d2 >= rad * rad) return null;
  let nu, nv, pen;
  if (d2 > 1e-10) { const d = Math.sqrt(d2); nu = du / d; nv = dv / d; pen = rad - d; }
  else { const eu = c.hu - Math.abs(u), ev = c.hv - Math.abs(v); if (eu < ev) { nu = u < 0 ? -1 : 1; nv = 0; pen = rad + eu; } else { nu = 0; nv = v < 0 ? -1 : 1; pen = rad + ev; } } // centre inside: out by the nearest face
  return { nx: nu * c.sa + nv * c.ca, nz: nu * c.ca - nv * c.sa, pen };
}
// the first collider that overlaps a circle at height y (for tests and placement checks; ai: ignore soft ones)
function solidAt(x, z, rad, y, ai) {
  const a = SOLID.grid.get(Math.floor(x / SOLID_CELL) + ',' + Math.floor(z / SOLID_CELL)); if (!a) return null;
  for (const c of a) { if (solidActive(c, y, ai) && solidPushOut(c, x, z, rad)) return c; }
  return null;
}
// the shortest distance from a point to any solid's surface (negative inside one); for tests and placement checks. Soft ones are skipped unless asked for.
function solidClear(x, z, withSoft) {
  let best = 1e9;
  for (const c of SOLID.all) {
    if (c.soft && !withSoft) continue;
    let d;
    if (c.k === 0) d = Math.hypot(x - c.x, z - c.z) - c.r;
    else { const dx = x - c.x, dz = z - c.z, u = Math.abs(dx * c.sa + dz * c.ca) - c.hu, v = Math.abs(dx * c.ca - dz * c.sa) - c.hv; d = u > 0 || v > 0 ? Math.hypot(Math.max(u, 0), Math.max(v, 0)) : Math.max(u, v); }
    if (d < best) best = d;
  }
  return best;
}
// Push the cart (cart.pos, cart.h, cart.v) out of every solid it overlaps. Called after each physics step by every way the cart can be driven.
// Returns null, or { c: the structure, nx, nz: its surface normal, into: yards per second the cart was moving into it, v0: the speed it had } for the hardest hit.
function solidCart(opts = {}) {
  if (!SOLID.all.length) return null;
  const f = cartFwd(), cy = cart.pos.y, near = SOLID.near, stamp = ++SOLID.stamp, v0 = opts.speed ?? cart.v; let best = null; near.length = 0;
  const i0 = Math.floor((cart.pos.x - 2.5) / SOLID_CELL), i1 = Math.floor((cart.pos.x + 2.5) / SOLID_CELL), j0 = Math.floor((cart.pos.z - 2.5) / SOLID_CELL), j1 = Math.floor((cart.pos.z + 2.5) / SOLID_CELL);
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const a = SOLID.grid.get(i + ',' + j); if (!a) continue;
    for (const c of a) if (c.q !== stamp) { c.q = stamp; if (solidActive(c, cy, opts.ai)) near.push(c); } }
  for (let pass = 0; pass < 4 && near.length; pass++) { // more passes settle a corner where two or three structures meet
    let moved = false;
    for (const c of near) for (const off of CART_BODY.off) {
      const r = solidPushOut(c, cart.pos.x + f.x * off, cart.pos.z + f.z * off, CART_BODY.r); if (!r) continue;
      cart.pos.x += r.nx * r.pen; cart.pos.z += r.nz * r.pen; moved = true;
      const into = -v0 * (f.x * r.nx + f.z * r.nz); if (!best || into > best.into) best = { c, nx: r.nx, nz: r.nz, into, v0 };
    }
    if (!moved) break;
  }
  if (!best) return null;
  SOLID.last = best; if (opts.speed !== undefined) return best; // (flight.js answers for itself: it passes the speed it flies at)
  // the response: head-on stops (a small rebound), a glancing hit slides along the surface and loses a little speed
  const dot = f.x * best.nx + f.z * best.nz, head = Math.abs(dot);
  if (best.into > .3) {
    if (head > .85) cart.v *= best.into > 10 ? -.4 : -.2;
    else {
      cart.v *= Math.max(.45, 1 - head * 1.1);
      if (v0 > 0) { const tx = -best.nz, tz = best.nx, s = tx * f.x + tz * f.z >= 0 ? 1 : -1; cart.h = lerpAngle(cart.h, Math.atan2(tx * s, tz * s), .1 * head); } // swing the nose along the surface
    }
  }
  SOLID.last = best; return best;
}
// Free Drive: the bump you feel and hear (the same bonk, shake and damage a tree gives), at most a few times a second
function driveSolidHit(h) {
  if (!h || h.into < 4) return;
  const now = performance.now() / 1000; if (now - SOLID.hitT < .3) return; SOLID.hitT = now;
  if (ejectCheck(Math.sign(h.v0 || 1) * h.into, 'tree')) return; // 60 mph or more into it: everyone is thrown out, same as a tree (a glancing scrape counts for its sideways share only)
  sfx.bonk(); camShake = Math.max(camShake, clamp(h.into / 20, .5, 1.5)); dmgCrash(h.into);
  if (h.into > 8 && now - (DRV.crashMsgT || 0) > 1.5) { DRV.crashMsgT = now; showMsg('BONK! 💥', `${Math.round(h.into * 2.045)} mph into the ${h.c.name} · press S to back out`, 2); }
  if (Math.random() < .6) say(pick(RIDE_LINES.bonk), 1.8, true);
}
