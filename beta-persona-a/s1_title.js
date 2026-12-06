const { open } = require('./lib'); (async () => {
  const { b, page, shot, sleep, logs } = await open();
  await sleep(6000); await shot('01_title_top');
  console.log(await page.evaluate(() => [innerWidth, innerHeight, matchMedia('(pointer: coarse)').matches, document.querySelector('#title .panel').scrollHeight, document.querySelector('#title .panel').clientHeight]));
  await page.mouse.wheel(0, 700).catch(()=>{}); await page.evaluate(()=>{const p=document.querySelector('#title .panel')||document.querySelector('#title'); p.scrollTop=700;}); await sleep(500); await shot('02_title_scrolled');
  await page.evaluate(()=>{const p=document.querySelector('#title .panel'); p.scrollTop=99999;}); await sleep(500); await shot('03_title_bottom');
  console.log(logs.slice(-10).join('\n')); await b.close();
})();
