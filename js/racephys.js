'use strict';
// Cart Race physics (cannon-es, js/vendor/cannon-es.js): three rigid-body carts (RaycastVehicle) on a heightfield of the course, with static
// colliders for trees, curbs and structures. A fixed 1/60 s step. The engine decides when a cart rolls: nothing here scripts a tip-over.
// Units are metres and kilograms; +z is the cart's forward, +y up, wheel axle along x (the same frame as the three.js cart model).

const RPH = {
  STEP: 1 / 60, MAXSUB: 4,
  MASS: 520,            // a two-seat golf cart with a driver (about 450 kg empty-ish, 70 kg driver)
  COM_H: .68,           // centre of mass above the ground: batteries are low, but the roof, seats and a rider are high
  TRACK: 1.34, BASE: 1.8, WR: .3, REST: .3, // wheel track (centre to centre), wheelbase, wheel radius, suspension rest length
  VMAX: 14.5,           // m/s on the flat (about 32 mph); BOOST adds to this
  SLIP: 1.25,           // wheel friction: the side force a tyre can give, as a multiple of the load on it (grass and concrete mix)
  ROLL: .85,            // how much of the tyre side force acts at ground level (1 = fully realistic roll moment; the library default of .01 can hardly roll at all)
  SLOPE_ASSIST: .62,    // steering limited so that ordinary steering asks for at most this much lateral g; BOOST relaxes it, which is how to tip a cart on purpose
};
const RP = { world: null, carts: [], statics: [], onBump: null, hf: null, time: 0, acc: 0 };

function rpInit() {
  const C = window.CANNON, world = new C.World({ gravity: new C.Vec3(0, -9.81, 0) });
  world.allowSleep = false; world.solver.iterations = 12; world.solver.tolerance = .001;
  world.broadphase = new C.SAPBroadphase(world);
  const mG = new C.Material('ground'), mC = new C.Material('chassis'), mS = new C.Material('solid');
  world.addContactMaterial(new C.ContactMaterial(mG, mC, { friction: .45, restitution: .05, contactEquationStiffness: 1e7, contactEquationRelaxation: 4 }));
  world.addContactMaterial(new C.ContactMaterial(mC, mC, { friction: .12, restitution: .42, contactEquationStiffness: 6e6, contactEquationRelaxation: 3 }));
  world.addContactMaterial(new C.ContactMaterial(mS, mC, { friction: .25, restitution: .25, contactEquationStiffness: 1e7, contactEquationRelaxation: 4 }));
  world.rayTest = function (from, to, result) { this.raycastClosest(from, to, { skipBackfaces: true, collisionFilterMask: ~2 }, result); }; // a wheel's ray sees the ground and the fixed things, never another cart's chassis (group 2): a cart alongside must not act as ground under a wheel
  RP.world = world; RP.mats = { ground: mG, chassis: mC, solid: mS }; RP.carts = []; RP.statics = []; RP.time = 0; RP.acc = 0; RP.hf = null; RP.bumpGentle = false;
  return world;
}
/* The ground: a Heightfield sampled from the course's own heightAt() (hf(x, z)), covering [x0, x0 + nx * es] by [z0, z0 + nz * es]. */
function rpGround(hf, x0, z0, nx, nz, es) {
  const C = window.CANNON, data = [];
  for (let i = 0; i <= nx; i++) { const col = []; for (let j = 0; j <= nz; j++) col.push(hf(x0 + i * es, z0 + nz * es - j * es)); data.push(col); }
  const shape = new C.Heightfield(data, { elementSize: es }), body = new C.Body({ mass: 0, material: RP.mats.ground });
  body.addShape(shape); body.quaternion.setFromEuler(-Math.PI / 2, 0, 0); body.position.set(x0, 0, z0 + nz * es); // local x -> world x, local y -> world -z, local z (height) -> world y
  RP.world.addBody(body); RP.hf = { body, x0, z0, nx, nz, es, data }; return body;
}
function rpFlatGround(y = 0) { const C = window.CANNON, b = new C.Body({ mass: 0, material: RP.mats.ground }); b.addShape(new C.Plane()); b.quaternion.setFromEuler(-Math.PI / 2, 0, 0); b.position.y = y; RP.world.addBody(b); return b; }
/* Static colliders. Everything fixed (trees, structures, curbs, boundary walls) is a static body; worker 55's shared registry plugs in through rpAddColliders(). */
function rpAddStatic(o) { // {type:'cyl', x, z, y (base), r, h} | {type:'box', x, z, y (base), hx, hy, hz, yaw}
  const C = window.CANNON, b = new C.Body({ mass: 0, material: RP.mats.solid });
  if (o.type === 'box') { b.addShape(new C.Box(new C.Vec3(o.hx, o.hy, o.hz))); b.position.set(o.x, o.y + o.hy, o.z); b.quaternion.setFromEuler(0, o.yaw || 0, 0); }
  else { const s = new C.Cylinder(o.r, o.r, o.h, 10); const q = new C.Quaternion(); q.setFromEuler(-Math.PI / 2, 0, 0); b.addShape(s, new C.Vec3(0, 0, 0), q); b.position.set(o.x, o.y + o.h / 2, o.z); } // (cannon cylinders are along y after this turn: axis up)
  b.rpKind = o.kind || o.type; RP.world.addBody(b); RP.statics.push(b); return b;
}
function rpAddColliders(list) { let n = 0; for (const o of list || []) { try { rpAddStatic(o); n++; } catch (e) { console.warn('collider skipped', e && e.message); } } return n; }

function rpMakeCart(x, y, z, yaw, opts = {}) {
  const C = window.CANNON, body = new C.Body({ mass: RPH.MASS, material: RP.mats.chassis });
  body.addShape(new C.Box(new C.Vec3(.6, .3, 1.25)), new C.Vec3(0, .08, 0));          // the body: floor to dash line, nose to tail
  body.addShape(new C.Box(new C.Vec3(.62, .04, .78)), new C.Vec3(0, 1.2, -.1));        // the roof, on its posts, so a roll ends on the roof and not through it
  body.position.set(x, y + RPH.COM_H, z); body.quaternion.setFromEuler(0, yaw, 0);
  body.angularDamping = .18; body.linearDamping = .03; body.allowSleep = false;
  body.collisionFilterGroup = 2; body.collisionFilterMask = 1 | 2 | 4;                // 1 ground/solids, 2 carts, 4 extra
  const veh = new C.RaycastVehicle({ chassisBody: body, indexRightAxis: 0, indexUpAxis: 1, indexForwardAxis: 2 });
  const opt = { radius: RPH.WR, directionLocal: new C.Vec3(0, -1, 0), suspensionStiffness: 38, suspensionRestLength: RPH.REST, frictionSlip: RPH.SLIP, dampingRelaxation: 2.6, dampingCompression: 4.6,
    maxSuspensionForce: 1e5, rollInfluence: RPH.ROLL, axleLocal: new C.Vec3(-1, 0, 0), maxSuspensionTravel: .26, customSlidingRotationalSpeed: -30, useCustomSlidingRotationalSpeed: false };
  const cy = -(RPH.COM_H - RPH.WR - RPH.REST + .08); // the suspension hangs from the chassis here: rest height puts the wheels on the ground at COM_H
  for (const [sx, sz] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) veh.addWheel(Object.assign({}, opt, { chassisConnectionPointLocal: new C.Vec3(sx * RPH.TRACK / 2, cy, sz * RPH.BASE / 2) }));
  veh.addToWorld(RP.world);
  const cart = { body, veh, id: RP.carts.length, steer: 0, thr: 0, brake: 0, boost: false, sp: 0, fwdSp: 0, lat: 0, upY: 1, onGround: 4, tipT: 0, tipped: false, tipSince: 0, yawRate: 0, maxLat: 0, name: opts.name || 'cart', skipSteerLimit: false };
  body.cart = cart; RP.carts.push(cart);
  body.addEventListener('collide', e => { // cart against cart: report the closing speed
    const o = e.body; if (!o || !o.cart || o.cart === cart || cart.id > o.cart.id) return;
    let rv = 0; const ct = e.contact; if (ct && ct.ni && cart.v0 && o.cart.v0) { const a = ct.bi === body ? cart : o.cart, b = a === cart ? o.cart : cart; rv = Math.abs((a.v0.x - b.v0.x) * ct.ni.x + (a.v0.y - b.v0.y) * ct.ni.y + (a.v0.z - b.v0.z) * ct.ni.z); } // the closing speed before the step (the event comes after the solver has already pushed them apart)
    if (rv > .6 && RP.onBump) RP.onBump(cart, o.cart, rv);
  });
  return cart;
}
/* Drive one cart for one fixed step: throttle -1..1, steer -1..1 (+ to the right), brake 0..1, boost. */
function rpDrive(c, thr, steer, brake, boost) {
  const b = c.body, veh = c.veh, f = new window.CANNON.Vec3(0, 0, 1); const fw = b.quaternion.vmult(f), up = b.quaternion.vmult(new window.CANNON.Vec3(0, 1, 0));
  c.v0 = { x: b.velocity.x, y: b.velocity.y, z: b.velocity.z }; c.upY = up.y; const v = b.velocity, sp = v.x * fw.x + v.z * fw.z; c.fwdSp = sp; c.sp = Math.hypot(v.x, v.z);
  c.onGround = veh.wheelInfos.filter(w => w.isInContact).length;
  const vmax = RPH.VMAX * (boost ? 1.38 : 1), grounded = c.onGround >= 2 && up.y > .4;
  let force = 0, br = 0;
  if (grounded) {
    if (thr > .02) { force = sp < -.5 ? 1500 : 2300 * thr * Math.max(0, 1 - Math.pow(Math.max(0, sp) / vmax, 2.4)) * (boost ? 1.5 : 1); if (sp > vmax) force = 0; }
    else if (thr < -.02) { if (sp > .6) br = 22 * -thr; else force = -1300 * -thr * Math.max(0, 1 - Math.pow(Math.max(0, -sp) / 5.5, 2)); }
    else br = 2.2; // rolling resistance and engine braking when coasting
    br = Math.max(br, brake * 26);
  }
  // steering: the angle is limited so that ordinary steering asks for about SLOPE_ASSIST g of lateral acceleration at this speed. BOOST (a reckless driver) lifts the limit
  const sa = Math.abs(sp), lim = c.skipSteerLimit ? .62 : Math.min(.62, Math.atan(RPH.BASE * (boost ? 1.45 : RPH.SLOPE_ASSIST) * 9.81 / Math.max(sa * sa, 1)));
  const want = steer * lim; c.steer += (want - c.steer) * Math.min(1, (Math.abs(want) > Math.abs(c.steer) ? 9 : 14) * RPH.STEP);
  if (!grounded) c.steer *= .9;
  veh.setSteeringValue(-c.steer, 0); veh.setSteeringValue(-c.steer, 1);
  for (let i = 0; i < 4; i++) { veh.applyEngineForce(i >= 2 ? force / 2 * -1 : 0, i); veh.setBrake(br * (i >= 2 ? 1 : .7), i); }
  c.lat = Math.abs(v.x * fw.z - v.z * fw.x); // sideways slide speed
  c.yawRate = b.angularVelocity.y; c.maxLat = Math.max(c.maxLat, Math.abs(sp * c.yawRate) / 9.81);
  // has it rolled? the engine decides: when the roof is more than ~65 degrees off vertical it is not coming back
  if (up.y < .42) { c.tipT += RPH.STEP; if (!c.tipped && c.tipT > .25) { c.tipped = true; c.tipSince = RP.time; if (RP.onTip) RP.onTip(c); } } else { c.tipT = Math.max(0, c.tipT - RPH.STEP * 2); if (up.y > .8 && c.onGround >= 3) c.tipped = c.tipped && RP.time - c.tipSince < 0; }
}
function rpStep(dt) { RP.acc += dt; let n = 0; while (RP.acc >= RPH.STEP && n < RPH.MAXSUB) { if (RP.pre) RP.pre(RPH.STEP); RP.world.step(RPH.STEP); RP.time += RPH.STEP; RP.acc -= RPH.STEP; n++; } if (RP.acc > RPH.STEP * RPH.MAXSUB) RP.acc = 0; }
function rpPlace(c, x, y, z, yaw) { // stand a cart on its wheels, at rest
  const b = c.body; b.position.set(x, y + RPH.COM_H + .15, z); b.quaternion.setFromEuler(0, yaw, 0); b.velocity.set(0, 0, 0); b.angularVelocity.set(0, 0, 0); b.force.set(0, 0, 0); b.torque.set(0, 0, 0);
  c.tipped = false; c.tipT = 0; c.steer = 0; c.veh.wheelInfos.forEach(w => { w.suspensionLength = RPH.REST; w.suspensionRelativeVelocity = 0; w.deltaRotation = 0; });
}
