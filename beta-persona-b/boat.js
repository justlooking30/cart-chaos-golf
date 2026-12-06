const {open,shot}=require('./lib');
(async()=>{
 const d=await open('desk'); const p=d.p;
 await p.click('#driveBtn'); await p.waitForTimeout(3000);
 const pos=await p.evaluate(()=>{const c=__golf.cart;return [c.pos.x,c.pos.y,c.pos.z]}); console.log(pos);
 await p.evaluate(()=>{__golf.cart.pos.x+=260;}); await p.waitForTimeout(3000);
 await p.keyboard.down('KeyW');
 for(let i=0;i<10;i++){ await p.waitForTimeout(4000); console.log(i,await p.evaluate(()=>({mph:document.getElementById('dSpeed').textContent,x:Math.round(__golf.cart.pos.x),y:Math.round(__golf.cart.pos.y),msg:document.getElementById('msg').textContent.slice(0,50)}))); if(i%3==2) await shot(p,'80_boat_'+i); }
 await p.keyboard.up('KeyW'); console.log(d.errs.slice(0,5)); await d.b.close();
})();
