const {open,shot}=require('./lib');
(async()=>{
 const d=await open('phone'); const p=d.p;
 await p.evaluate(()=>document.getElementById('startBtn').scrollIntoView()); await shot(p,'40_phone_title_bottom');
 await p.tap('#startBtn'); await p.waitForTimeout(5000); await shot(p,'41_phone_portrait');
 await p.setViewportSize({width:844,height:390}); await p.waitForTimeout(2500); await shot(p,'42_phone_landscape');
 const sw=await p.$('#tSwing'); console.log('swing btn',!!sw, sw&&await sw.boundingBox());
 await p.tap('#tSwing'); await p.waitForTimeout(600); await p.tap('#tSwing'); await p.waitForTimeout(400); await p.tap('#tSwing'); await p.waitForTimeout(15000); await shot(p,'43_phone_after_swing');
 console.log(await p.evaluate(()=>({st:__golf.G.state,msg:document.getElementById('msg').textContent})));
 await p.waitForTimeout(15000); await shot(p,'44_phone_chase');
 console.log(await p.evaluate(()=>({st:__golf.G.state,msg:document.getElementById('msg').textContent})));
 console.log(d.errs.slice(0,5)); await d.b.close();
})();
