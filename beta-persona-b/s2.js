const {open,shot}=require('./lib');
(async()=>{
 const d=await open('desk'); const p=d.p;
 await p.click('[data-diff=normal]');
 await p.click('#startBtn'); await p.waitForTimeout(4000); await shot(p,'03_golf_start');
 const info=()=>p.evaluate(()=>({st:__golf.G.state,club:__golf.G.club,strokes:__golf.G.strokes,msg:document.getElementById('msg').textContent,bub:document.getElementById('bubbleText').textContent}));
 console.log(await info());
 // swing: space, wait, space, wait, space
 for(let i=0;i<3;i++){
  await p.keyboard.press('Space'); await p.waitForTimeout(700); await p.keyboard.press('Space'); await p.waitForTimeout(500); await p.keyboard.press('Space');
  await p.waitForTimeout(2500); await shot(p,'04_shot'+i+'_a'); console.log(i,await info());
  await p.waitForTimeout(8000); await shot(p,'04_shot'+i+'_b'); console.log(i,await info());
 }
 console.log(d.errs); await d.b.close();
})();
