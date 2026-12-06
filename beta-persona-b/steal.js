const {open,shot}=require('./lib');
(async()=>{
 const d=await open('desk'); const p=d.p;
 await p.click('[data-diff=pro]'); await p.click('#startBtn'); await p.waitForTimeout(4000);
 await p.keyboard.press('Space'); await p.waitForTimeout(200); await p.keyboard.press('Space'); await p.waitForTimeout(100); await p.keyboard.press('Space');
 for(let i=0;i<30;i++){ await p.waitForTimeout(2000); const st=await p.evaluate(()=>__golf.G.state); if(st==='chase')break; }
 // mash E and face the cart
 await p.keyboard.down('KeyE');
 for(let i=0;i<14;i++){ await p.waitForTimeout(2500); const s=await p.evaluate(()=>({st:__golf.G.state,steal:!document.getElementById('stealPrompt').classList.contains('hidden'),msg:document.getElementById('msg').textContent.slice(0,50),bub:document.getElementById('bubbleText').textContent})); console.log(i,JSON.stringify(s)); if(i%3==0) await shot(p,'60_steal_'+i); }
 await p.keyboard.up('KeyE');
 console.log(d.errs.slice(0,5)); await d.b.close();
})();
