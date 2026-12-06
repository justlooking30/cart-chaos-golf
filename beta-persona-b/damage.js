const {open,shot}=require('./lib');
(async()=>{
 const d=await open('desk'); const p=d.p;
 await p.click('text=Damage & injuries'); await p.click('#driveBtn'); await p.waitForTimeout(4000);
 await p.keyboard.down('KeyW'); await p.keyboard.down('ShiftLeft');
 for(let i=0;i<16;i++){ await p.waitForTimeout(5000); const m=await p.evaluate(()=>document.getElementById('msg').textContent); if(/EJECT|BONK/.test(m)){console.log(i,m);break;} }
 await p.keyboard.up('KeyW'); await p.keyboard.up('ShiftLeft');
 await p.waitForTimeout(4000); await shot(p,'70_damage_crash'); await p.waitForTimeout(12000); await shot(p,'71_damage_after');
 await p.keyboard.press('KeyR'); await p.waitForTimeout(3000); await shot(p,'72_repaired');
 console.log(d.errs.slice(0,5)); await d.b.close();
})();
