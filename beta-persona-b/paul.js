const {open,shot}=require('./lib');
(async()=>{
 const d=await open('desk'); const p=d.p;
 await p.click('[data-partner=paul]'); await p.click('[data-diff=pro]'); await p.click('#startBtn'); await p.waitForTimeout(4000);
 for(let i=0;i<2;i++){ await p.keyboard.press('Space'); await p.waitForTimeout(500); await p.keyboard.press('Space'); await p.waitForTimeout(350); await p.keyboard.press('Space'); await p.waitForTimeout(15000); await shot(p,'30_paul_'+i+'a'); await p.waitForTimeout(15000); await shot(p,'30_paul_'+i+'b');
  console.log(i,await p.evaluate(()=>({st:__golf.G.state,msg:document.getElementById('msg').textContent,pst:document.getElementById('pStrokes').textContent,bub:document.getElementById('bubbleText').textContent+'|'+document.getElementById('pbubbleText').textContent}))); }
 console.log(d.errs.slice(0,5)); await d.b.close();
})();
