// Start both services in one local session. Never contacts or deploys production.
import {spawn} from 'node:child_process';
import assert from 'node:assert/strict';
import {setTimeout as delay} from 'node:timers/promises';
import {createRequire} from 'node:module';
const root=new URL('../../',import.meta.url).pathname;
const env={...process.env,NO_PROXY:'localhost,127.0.0.1,::1',no_proxy:'localhost,127.0.0.1,::1',CLOUDFLARE_CF_FETCH_ENABLED:'false',WRANGLER_SEND_METRICS:'false',RUST_API_URL:'http://127.0.0.1:8787'};
const children=[];let logs='';
function start(args){if(process.env.USONIAN_LOOPBACK_ONLY==='1')args=['--require',new URL('./loopback-only.cjs',import.meta.url).pathname,...args];const child=spawn(process.execPath,args,{cwd:root,env,stdio:['ignore','pipe','pipe']});children.push(child);for(const s of [child.stdout,child.stderr])s.on('data',d=>logs+=d.toString());return child;}
async function ready(url){let last;for(let i=0;i<120;i++){if(children.some(c=>c.exitCode!==null))throw new Error('Local service exited early:\n'+logs);try{const r=await fetch(url);if(r.ok)return r;last=r.status+' '+await r.text();if(r.status===503||r.status===502)throw new Error('CONFIGURATION: '+last);}catch(e){if(e.message.startsWith('CONFIGURATION:'))throw new Error(e.message+'\n'+logs);last=e.cause?.message||e.message;}await delay(250);}throw new Error('Local service did not become ready: '+url+' '+last+'\n'+logs);}
let browser;
try {
  start(['node_modules/wrangler/bin/wrangler.js','dev','--config','backend/cloudflare/wrangler.jsonc','--local','--port','8787','--ip','127.0.0.1']);
  const health=await ready('http://127.0.0.1:8787/api/v1/health');assert.equal((await health.json()).engine,'rust-wasm');
  start(['node_modules/wrangler/bin/wrangler.js','dev','--config','dist/server/wrangler.json','--local','--var','RUST_API_URL:http://127.0.0.1:8787','--port','3000','--ip','127.0.0.1','--inspector-port','0']);
  const proxied=await ready('http://127.0.0.1:3000/api/v1/health');assert.equal((await proxied.json()).engine,'rust-wasm');
  for(const preset of ['om14','dread14','plan00']){
    const response=await fetch('http://127.0.0.1:3000/api/v1/side-top',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({preset})});
    assert.equal(response.status,200);const body=await response.json();assert.equal(body.ok,true);
    assert.equal(body.data.parameters.backRadius,4572);console.log(preset,body.data.sideLength.toFixed(6),'mm via website → local Worker → Rust');
  }
  for(const [input,status]of [
    [{preset:'om14',parameters:{bodyLength:520,waistWidth:220,backRadius:3657.6,topThickness:3}},200],
    [{preset:'plan00',profileSource:'trace00',parameters:{topThickness:3}},200],
    [{preset:'plan00',parameters:{backRadius:0}},422]
  ]) {
    const response=await fetch('http://127.0.0.1:3000/api/v1/side-top',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(input)});
    assert.equal(response.status,status);assert.equal((await response.json()).ok,status===200);
  }
  const html=await (await ready('http://127.0.0.1:3000/side-template/')).text();assert.ok(html.includes('rust-client')||html.includes('Calculated by Rust'));
  const neckResponse=await fetch('http://127.0.0.1:3000/api/v1/neck',{
    method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({scale:643.636,jointFret:14,frets:20,nut:6.35,overrun:6.35,board:6,
      includeBoard:true,includeNut:true,includesBoard:true,t1:21.5,t10:23.5,
      headLength:165.1,headAngle:15,headThickness:12.7,headplate:2,includeHeadplate:true,
      transition:'straight',bodyDepth:77.343,heelFoot:25.4,heelCap:3.175,includeHeelCap:true,
      autoRadius:false,radius:31.75})
  });
  assert.equal(neckResponse.status,200);
  const neck=(await neckResponse.json()).data;
  assert.equal(neck.joint.toFixed(2),'356.93');
  assert.equal(neck.boardEnd.toFixed(2),'447.25');
  const board=await ready('http://127.0.0.1:3000/rust-fretboard/');
  assert.equal(new URL(board.url).searchParams.get('engine'),'rust');
  assert.ok((await board.text()).includes('Calculation engine'));
  const response=await fetch('http://127.0.0.1:3000/api/v1/fretboard',{
    method:'POST',headers:{'content-type':'application/json'},
    body:JSON.stringify({scaleLength:643.636,fretCount:20,nutWidth:45,endWidth:59,widthReference:'end',extension:6.35,overrun:0})
  });
  assert.equal(response.status,200);
  const {data}=await response.json();
  assert.equal(data.fret12.toFixed(3),'321.818');
  assert.equal(data.endWidth.toFixed(2),'59.00');
  assert.equal(data.length.toFixed(2),'447.25');
  if(process.env.USONIAN_BROWSER_SMOKE==='1'){
    const {chromium}=createRequire(import.meta.url)('playwright');
    browser=await chromium.launch({headless:true,...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{}),args:['--no-sandbox']});
    const page=await browser.newPage({viewport:{width:1280,height:960}});const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:3000/side-template/?engine=rust');
    await page.getByText('Calculated by Rust · millimeters',{exact:true}).waitFor();
    assert.ok((await page.locator('#statDepth').innerText()).includes('748.4'));
    for(const [preset,length]of [['dread14','771.1'],['plan00','729.5'],['om14','748.4']]){
      await page.locator('#preset').selectOption(preset);
      await page.getByText('Calculated by Rust · millimeters',{exact:true}).waitFor();
      assert.ok((await page.locator('#statDepth').innerText()).includes(length));
    }
    await page.locator('#waistWidth').fill('220');
    await page.getByText('Calculated by Rust · millimeters',{exact:true}).waitFor();
    await page.locator('#printTiles').click();await page.locator('#sidePrintPreview').waitFor();
    assert.ok(await page.locator('.side-print-page').count()>1);await page.locator('#sidePrintClose').click();
    await page.locator('#preset').selectOption('plan00');await page.locator('#profileSource').selectOption('trace00');
    await page.getByText('Calculated by Rust · millimeters',{exact:true}).waitFor();
    assert.ok((await page.locator('#statDepth').innerText()).includes('730.0'));
    await page.screenshot({path:'/tmp/usonian-side-rust.png',fullPage:true});
    await page.goto('http://127.0.0.1:3000/fret-spacing-calculator/?engine=rust');
    await page.getByText('Calculated by Rust',{exact:true}).waitFor();
    await page.getByLabel('Scale length').fill('25.34 in');
    await page.getByRole('combobox',{name:'Units',exact:true}).selectOption('mm');
    await page.getByText('Calculated by Rust',{exact:true}).waitFor();
    const table=page.locator('tbody');
    assert.equal(await table.locator('tr').count(),24);
    assert.equal(await table.locator('tr').nth(11).locator('td').nth(1).innerText(),'321.818');
    const rustRows=await table.innerText();
    await page.getByLabel('Calculation engine').selectOption('browser');
    assert.equal(await table.innerText(),rustRows);
    await page.goto('http://127.0.0.1:3000/neck-template/?engine=rust');
    await page.locator('#scale').fill('25.34in');
    await page.locator('#units').selectOption('mm');
    await page.getByText('Calculated by Rust',{exact:true}).waitFor();
    assert.equal(await page.locator('#sJoint').innerText(),'356.93 mm');
    const handle=page.locator('.edit-control');
    await handle.scrollIntoViewIfNeeded();
    const box=await handle.boundingBox();
    const before=await handle.getAttribute('cx');
    const x=box.x+box.width/2,y=box.y+box.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+8,y+3,{steps:4});
    assert.ok(await page.locator('#downloadCnc').isDisabled());
    await page.mouse.up();
    await page.getByText('Calculated by Rust',{exact:true}).waitFor();
    assert.notEqual(await handle.getAttribute('cx'),before);
    const path=await page.locator('#NECK_OUTLINE .neck').getAttribute('d');
    await page.locator('#engine').selectOption('browser');
    const coords=d=>d.match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi).map(v=>Number(v).toFixed(6));
    assert.deepEqual(coords(await page.locator('#NECK_OUTLINE .neck').getAttribute('d')),coords(path));
    await page.goto('http://127.0.0.1:3000/rust-fretboard/');
    await page.locator('#nutWidth').fill('45 mm');
    await page.locator('#widthReference').selectOption('end');
    await page.locator('#width14').fill('59 mm');
    await page.locator('#units').selectOption('mm');
    await page.getByText('Calculated by Rust',{exact:true}).waitFor();
    const summary=()=>page.locator('#measurements').innerText();
    const rust=await summary();
    for(const value of ['321.82','447.25','59.00'])assert.ok(rust.includes(value));
    await page.locator('#engine').selectOption('browser');
    assert.equal(await summary(),rust);
    await page.locator('#engine').selectOption('rust');
    await page.getByText('Calculated by Rust',{exact:true}).waitFor();
    await page.evaluate(()=>{Object.defineProperty(window,'showSaveFilePicker',{value:undefined});});
    const download=page.waitForEvent('download');
    await page.locator('#downloadCombined').click();
    assert.match((await download).suggestedFilename(),/\.svg$/i);
    await page.screenshot({path:'/tmp/usonian-fretboard-rust.png',fullPage:true});
    await page.setViewportSize({width:390,height:844});await page.screenshot({path:'/tmp/usonian-fretboard-mobile.png',fullPage:true});
    assert.deepEqual(errors,[]);console.log('Browser: preset switching, custom dimensions, trace, print preview, fretboard and SVG download passed.');
  }
  console.log('Local integration smoke passed. No deployment performed.');
}finally{
  await browser?.close();
  for(const child of children)child.kill('SIGTERM');
}
