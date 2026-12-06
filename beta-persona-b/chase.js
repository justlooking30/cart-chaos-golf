const {open,shot}=require('./lib');
(async()=>{
 const d=await open('desk'); const p=d.p;
 await p.click('[data-diff=pro]'); await p.click('#startBtn'); await p.waitForTimeout(4000);
 const info=()=>p.evaluate(()=>({st:__golf.G.state,msg:document.getElementById('msg').textContent.slice(0,60),bub:document.getElementById('bubbleText').textContent,tab:__golf.G.tab}));
 // bad shot: early swing
 await p.keyboard.press('Space'); await p.waitForTimeout(200); await p.keyboard.press('Space'); await p.waitForTimeout(100); await p.keyboard.press('Space');
 let seen=new Set();
 for(let i=0;i<40;i++){ await p.waitForTimeout(3000); const s=await info(); if(!seen.has(s.st)){seen.add(s.st); await shot(p,'50_chase_'+s.st); console.log(i,JSON.stringify(s));} if(s.st==='aim'&&i>3)break;
   if(s.st==='chase'&&i>4){ /* stand still to get run over */ } }
 await shot(p,'51_after'); console.log(JSON.stringify(await info()));
 console.log(d.errs.slice(0,5)); await d.b.close();
})();
