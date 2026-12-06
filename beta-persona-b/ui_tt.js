const { run } = require('./ui_lib');
const kind = process.argv[2];
run(kind, kind + '_tt', async (p, shot) => {
  const tap = kind === 'phone' ? (s => p.tap(s)) : (s => p.click(s));
  await tap('#ttBtn');
  await p.waitForTimeout(3000);
  await shot('00_sheet');
  const btns = await p.$$('#ttSheet button');
  console.log('tt buttons', await Promise.all(btns.map(b => b.textContent())));
  if (btns.length) { await btns[0].click().catch(() => {}); }
  await p.waitForTimeout(5000);
  await shot('01_countdown');
  await p.keyboard.down('KeyW');
  await p.keyboard.down('ShiftLeft');
  for (let i = 0; i < 6; i++) {
    await p.waitForTimeout(5000);
    if (i % 2) await shot('02_race' + i);
  }
  await p.keyboard.up('KeyW');
  await p.keyboard.up('ShiftLeft');
});
