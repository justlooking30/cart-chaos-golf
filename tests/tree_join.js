// Trunk-to-foliage join (tree gap fix): every tree the game builds must have foliage that sits on, or slightly overlaps, the top of its trunk, at the smallest
// and the largest random size the game can roll. A gap would show as a bare stick with the crown floating above it.
//   node tests/tree_join.js
// Course trees (pines, broadleaf, windswept cypress; near and far) go through the real buildTrees(): the trunk is the first bark instance, the foliage is every leaf
// card (bounding box of the card corners). Island palms and the distant world trees are merged meshes, so they are split by vertex colour (bark brown vs leaf green).
const { launch } = require('./lib');
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
const TOL = .05; // metres: the foliage bottom may be at most this far above the trunk top (it normally sits well below, inside the crown)
(async () => {
  const { browser, page, log } = await launch();
  const rows = await page.evaluate(() => {
    const out = [];
    // every course tree type, each at its smallest and largest roll of tr / cr / h (the game's own ranges: course.js addTree, the cypress belt, farTrees; cliffside.js cover cypresses)
    const types = [
      ['pine', { pine: true }, [.55, .85], [3.2, 4.8], [16, 24]],
      ['broadleaf', {}, [.55, .85], [4.8, 7.8], [13, 21]],
      ['cypress belt', { cypress: true }, [.6, .85], [5, 8.5], [9, 15]],
      ['cliffside cypress', { cypress: true }, [.6, .8], [3.6, 5.2], [8, 12]],
      ['far pine', { pine: true, far: true }, [.7, .7], [4, 6], [18, 26]],
      ['far broadleaf', { far: true }, [.7, .7], [6, 10], [15, 24]],
    ];
    const savedTrees = trees, savedFar = H.farTrees, savedGroup = holeGroup, savedSeed = H.seed; const V = THREE.Vector3;
    for (const [name, flags, TR, CR, HH] of types) for (const trI of [0, 1]) for (const crI of [0, 1]) for (const hI of [0, 1]) for (const seed of [1, 2, 3, 4, 5, 6]) {
      const t = Object.assign({ x: 0, z: 0, y: 0, tint: .5 }, flags, { tr: TR[trI], cr: CR[crI], h: HH[hI] });
      holeGroup = new THREE.Group(); H.seed = seed * 13 + 5; trees = flags.far ? [] : [t]; H.farTrees = flags.far ? [t] : [];
      buildTrees();
      const inst = holeGroup.children.filter(o => o.isInstancedMesh), tm = inst[0], lm = inst[1], m = new THREE.Matrix4(), p = new V3(), q = new THREE.Quaternion(), s = new V3();
      tm.getMatrixAt(0, m); const top = new V3(0, 1, 0).applyMatrix4(m).y; // the main trunk is the first bark instance; its geometry runs from y 0 to 1
      let lowest = 1e9, highest = -1e9; const corner = new V3();
      for (let i = 0; i < lm.count; i++) { lm.getMatrixAt(i, m); for (const [cx, cy] of [[-.5, -.5], [.5, -.5], [-.5, .5], [.5, .5]]) { corner.set(cx, cy, 0).applyMatrix4(m); lowest = Math.min(lowest, corner.y); highest = Math.max(highest, corner.y); } }
      out.push({ name, tr: t.tr, cr: t.cr, h: t.h, seed, top, lowest, highest, gap: lowest - top });
    }
    trees = savedTrees; H.farTrees = savedFar; holeGroup = savedGroup; H.seed = savedSeed;
    return out;
  });
  const byName = {}; for (const r of rows) (byName[r.name] = byName[r.name] || []).push(r);
  for (const [name, list] of Object.entries(byName)) {
    const worst = list.reduce((a, b) => b.gap > a.gap ? b : a);
    ok(worst.gap <= TOL, `${name}: foliage meets the trunk at every size (${list.length} builds, worst gap ${worst.gap.toFixed(2)} m at tr ${worst.tr} cr ${worst.cr} h ${worst.h}: trunk top ${worst.top.toFixed(1)}, lowest leaf ${worst.lowest.toFixed(1)})`);
  }
  // the merged meshes: island palm (trunk vs fronds) and the two distant world trees (bark vs leaf), at unit scale and at the extremes of the random scale (a uniform scale keeps the join)
  const merged = await page.evaluate(() => {
    const split = ({ P, C }) => { let barkTop = -1e9, leafLow = 1e9; for (let i = 0; i < P.length / 3; i++) { const y = P[i * 3 + 1]; if (C[i * 3] > C[i * 3 + 1]) barkTop = Math.max(barkTop, y); else leafLow = Math.min(leafLow, y); } return { barkTop, leafLow }; };
    const res = [], g = isleGear().palm;
    const pt = g.trunk.attributes.position; let trunkTop = -1e9; for (let i = 0; i < pt.count; i++) trunkTop = Math.max(trunkTop, pt.getY(i)); const fp = g.fronds.attributes.position; let fLow = 1e9, fHigh = -1e9; for (let i = 0; i < fp.count; i++) { fLow = Math.min(fLow, fp.getY(i)); fHigh = Math.max(fHigh, fp.getY(i)); }
    res.push({ name: 'island palm', barkTop: trunkTop, leafLow: fLow, leafHigh: fHigh });
    WTREE.forEach((T, k) => res.push({ name: ['world broadleaf', 'world pine'][k], ...split(T) }));
    return res;
  });
  for (const m of merged) for (const sc of [.5, 1, 2.3]) ok(m.leafLow * sc <= m.barkTop * sc + TOL, `${m.name} at scale ${sc}: foliage meets the trunk (trunk top ${(m.barkTop * sc).toFixed(2)}, lowest foliage ${(m.leafLow * sc).toFixed(2)})`);
  // an island palm's instance matrix scales trunk and fronds together (hole palms, any height / girth / tilt)
  const inst = await page.evaluate(() => { startDrive(); return new Promise(r => setTimeout(() => { siLoadIsle(); setTimeout(() => { const o = []; scene.traverse(m => { if (m.isInstancedMesh && m.geometry === SI.gear.palm.trunk) o.push(m); }); const t = o.sort((a, b) => b.count - a.count)[0]; let f = null; scene.traverse(m => { if (m.isInstancedMesh && m.geometry === SI.gear.palm.fronds && m.parent === t.parent) f = m; });
    const a = new THREE.Matrix4(), b = new THREE.Matrix4(); let worst = 0; for (let i = 0; i < t.count; i++) { t.getMatrixAt(i, a); f.getMatrixAt(i, b); worst = Math.max(worst, a.elements.reduce((s, v, k) => s + Math.abs(v - b.elements[k]), 0)); } r({ n: t.count, worst }); }, 600); }, 500)); });
  ok(inst.n > 0 && inst.worst < 1e-6, `island palms: trunk and fronds share one matrix per palm, so no random scale or tilt can split them (${inst.n} palms, worst difference ${inst.worst})`);
  ok(log.errors.length === 0, 'no JS errors ' + log.errors.slice(0, 2).join(' | '));
  await browser.close();
  console.log(fails ? `${fails} FAILED` : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
