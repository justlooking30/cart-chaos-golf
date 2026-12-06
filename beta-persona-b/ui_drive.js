const { run } = require('./ui_lib');
const kind = process.argv[2];
run(kind, kind + '_drive', async (p, shot) => {
  const tap = kind === 'phone' ? (s => p.tap(s)) : (s => p.click(s));
  await tap('#driveBtn');
  await p.waitForTimeout(5000);
  await shot('00_start');
  await p.evaluate(() => { for (const c of CHALLENGES) CHS.done[c.id] = 1; chRefreshQuick(); }).catch(e => console.log('unlock fail', e.message));
  await p.waitForTimeout(1500);
  await shot('01_unlocked');
  await p.keyboard.down('KeyW');
  await p.keyboard.down('ShiftLeft');
  for (let i = 0; i < 12; i++) {
    await p.waitForTimeout(5000);
    if (i == 3) { await p.keyboard.press('KeyN'); await p.waitForTimeout(500); await shot('02_nitro'); }
    if (i == 5) { await p.keyboard.press('KeyH'); await p.keyboard.press('KeyK'); await shot('03_horn_radio'); }
    if (i == 7) await shot('04_fast');
    const m = await p.evaluate(() => document.getElementById('msg').textContent);
    if (/EJECT/.test(m)) { console.log('ejected', i); await shot('05_eject'); break; }
  }
  await p.keyboard.up('KeyW');
  await p.keyboard.up('ShiftLeft');
  await p.waitForTimeout(6000);
  await shot('06_after');
  await p.keyboard.press('KeyG');
  await p.waitForTimeout(1500);
  await shot('07_goals');
  await p.keyboard.press('KeyG');
  const m = await p.$('#dMore');
  if (m) { await m.click(); await p.waitForTimeout(800); await shot('08_more'); }
});
