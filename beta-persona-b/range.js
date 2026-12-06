const {open,shot}=require('./lib');
(async()=>{
 const d=await open('desk'); const p=d.p;
 await p.click('#rangeBtn'); await p.waitForTimeout(4000); await shot(p,'20_range_start');
 for(let i=0;i<3;i++){ await p.keyboard.press('Space'); await p.waitForTimeout(600); await p.keyboard.press('Space'); await p.waitForTimeout(400); await p.keyboard.press('Space'); await p.waitForTimeout(12000); await shot(p,'21_range_'+i);
  console.log(await p.evaluate(()=>document.getElementById('rLast').textContent)); }
 console.log(d.errs.slice(0,5)); await d.b.close();
})();
