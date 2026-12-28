// Run against a local dev server. Automated checks supplement manual WCAG review.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const routes = ['','products','products-services','accessibility','fret-spacing-calculator',
  'fretboard-generator','neck-template','side-template','radiusdishcreator'];

async function run() {
  const browser = await chromium.launch({channel:process.env.PLAYWRIGHT_CHROME_CHANNEL,args:['--enable-unsafe-swiftshader']});
  const errors = [];
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(15000);
    const titles = new Set();
    for (const route of routes) {
      const url = new URL(route ? route+'/' : '/', 'http://127.0.0.1:5173');
      const response = await page.goto(url.href, {waitUntil:'domcontentloaded'});
      assert.ok(response.ok(), url.href);
      await page.locator('h1').first().waitFor();
      const title = await page.title();
      assert.ok(title && !titles.has(title), 'Missing or repeated title on '+url.pathname);
      titles.add(title);
      if (route !== 'accessibility') {
        await page.keyboard.press('Tab');
        assert.ok(await page.locator('.skip:focus').count(), 'Skip link on '+url.pathname);
        await page.keyboard.press('Enter');
        await page.waitForFunction(() => document.activeElement.id && '#'+document.activeElement.id === location.hash);
      }
      if (route==='fretboard-generator') {
        await page.getByRole('combobox',{name:'Saved fretboards'}).waitFor();
        await page.getByRole('textbox',{name:'Name this fretboard'}).waitFor();
      }
      if (route==='radiusdishcreator') await page.getByRole('combobox',{name:'Radius units'}).waitFor();
      if (route==='neck-template') {
        await page.getByRole('button',{name:'Zoom in'}).press('Enter');
        assert.match(await page.locator('#viewStatus').innerText(), /120%/);
      }
      if (route==='side-template') {
        for (const view of ['side','combined','top']) {
          await page.locator('[data-view="'+view+'"]').press('Enter');
          await page.locator('#canvas svg').first().waitFor();
        }
        await page.setViewportSize({width:1280,height:720});
        const drawing=page.locator('#canvas svg[aria-label="Top view"]');
        const bounds=await drawing.boundingBox();
        assert.ok(bounds.y>=0 && bounds.y+bounds.height<=720);
        const upper=await drawing.locator('[data-usonian-handle="upper-pos"]').boundingBox();
        const lower=await drawing.locator('[data-usonian-handle="lower-pos"]').boundingBox();
        assert.ok(upper.y<lower.y && Math.abs(upper.x-lower.x)<1);
        for(const [name,id,dx,dy] of [['waist-width','waistWidth',8,0],['upper-pos','upperBoutPos',0,9]]){
          const box=await drawing.locator('[data-usonian-handle="'+name+'"]').boundingBox();
          const field=page.locator('#'+id), before=parseFloat(await field.inputValue());
          const x=box.x+box.width/2,y=box.y+box.height/2;
          await page.mouse.move(x,y);
          await page.mouse.down();
          await page.mouse.move(x+dx,y+dy,{steps:4});
          const during=await field.inputValue();
          assert.ok(parseFloat(during)>before);
          await page.mouse.up();
          assert.equal(await field.inputValue(),during);
        }
        await page.locator('#resetBtn').click();
      }
      await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
      for (const width of [1280,320]) {
        await page.setViewportSize({width,height:850});
        const violations = await page.evaluate(async () => {
          const result = await window.axe.run({runOnly:{type:'tag',
            values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
          return result.violations.map(v=>[v.id,v.nodes.map(n=>n.target)]);
        });
        if (await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth)) violations.push(['horizontal overflow']);
        console.log(url.pathname,width,JSON.stringify(violations));
        if (violations.length) errors.push([route,width,violations]);
      }
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
}
run().catch(error=>{console.error(error);process.exitCode=1});
