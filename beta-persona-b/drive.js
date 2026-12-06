const {open,shot}=require('./lib');
(async()=>{
 const d=await open('desk'); const p=d.p;
 const hud=()=>p.evaluate(()=>({st:__golf.G.state,mph:document.getElementById('dSpeed').textContent,air:document.getElementById('dAir').textContent,best:document.getElementById('dBest').textContent,msg:document.getElementById('msg').textContent,bub:document.getElementById('bubbleText').textContent}));
 await p.click('#driveBtn'); await p.waitForTimeout(4000); await shot(p,'10_drive_start');
 await p.keyboard.down('KeyW'); await p.keyboard.down('ShiftLeft');
 for(let i=0;i<14;i++){ await p.waitForTimeout(5000); const h=await hud(); console.log(i,JSON.stringify(h)); if(i%2==1) await shot(p,'11_drive_'+i); }
 await p.keyboard.up('KeyW'); await p.keyboard.up('ShiftLeft');
 // look at ocean: turn right
 await p.keyboard.press('KeyC'); await p.waitForTimeout(3000); await shot(p,'12_drive_cam');
 console.log(d.errs.slice(0,5)); await d.b.close();
})();
