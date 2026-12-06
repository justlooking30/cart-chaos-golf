const { chromium, devices } = require('playwright');
const path = require('path');
const URL = 'file://' + path.resolve(__dirname, '..', 'index.html');
const ARGS = ['--use-gl=swiftshader','--enable-unsafe-swiftshader'];
async function open(kind){
  const b = await chromium.launch({args:ARGS});
  let ctx;
  if(kind==='phone'){ const d={...devices['iPhone 14']}; delete d.defaultBrowserType; ctx = await b.newContext(d); }
  else ctx = await b.newContext({viewport:{width:1280,height:720}});
  const p = await ctx.newPage(); p.setDefaultTimeout(300000);
  const errs=[]; p.on('pageerror',e=>errs.push(String(e))); p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
  await p.goto(URL); await p.waitForTimeout(3000);
  return {b,p,errs};
}
const shot=(p,n)=>p.screenshot({path:path.join(__dirname,'shots',n+'.png')});
module.exports={open,shot,URL};
