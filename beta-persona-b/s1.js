const {open,shot}=require('./lib');
(async()=>{
 const d=await open('desk'); await shot(d.p,'01_title_desktop'); console.log(d.errs);
 const ph=await open('phone'); await shot(ph.p,'02_title_phone'); console.log(ph.errs);
 const st=await d.p.evaluate(()=>Object.keys(window.__golf.G).join(','));console.log(st);
 await d.b.close(); await ph.b.close();
})();
