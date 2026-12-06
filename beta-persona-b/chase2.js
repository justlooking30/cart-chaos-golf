const {open,shot}=require('./lib');
(async()=>{
 const d=await open('desk'); const p=d.p; const mode=process.argv[2];
 await p.click('[data-diff=pro]'); await p.click('#startBtn'); await p.waitForTimeout(4000);
 const info=()=>p.evaluate(()=>({st:__golf.G.state,msg:document.getElementById('msg').textContent.slice(0,50),bub:document.getElementById('bubbleText').textContent,steal:!document.getElementById('stealPrompt').classList.contains('hidden'),strokes:__golf.G.strokes}));
 await p.keyboard.press('Space'); await p.waitForTimeout(1500); await p.keyboard.press('Space'); await p.waitForTimeout(2500); await p.keyboard.press('Space');
 const seen=new Set(); let chaseAt=-1;
 for(let i=0;i<60;i++){ await p.waitForTimeout(2000); const s=await info(); if(!seen.has(s.st)){seen.add(s.st); await shot(p,'5'+mode+'_'+s.st); console.log(i,JSON.stringify(s));}
  if(s.st==='chase'&&chaseAt<0)chaseAt=i;
  if(s.st==='chase'&&mode==='steal'){ await p.keyboard.down('KeyW'); if(s.steal){await p.keyboard.press('KeyE'); await shot(p,'5s_prompt'); console.log('E pressed',JSON.stringify(s));} }
  if(i>chaseAt+25&&chaseAt>=0)break; if(s.st==='aim'&&chaseAt>=0)break; }
 await shot(p,'5'+mode+'_end'); console.log(JSON.stringify(await info()),d.errs.slice(0,3)); await d.b.close();
})();
