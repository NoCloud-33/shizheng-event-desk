const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const root=path.resolve(__dirname,'..');
const delivery=process.env.DELIVERY_DIR||path.join(root,'..','事证-第二题交付');
(async()=>{
 const browser=await chromium.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1440,height:960}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto(pathToFileURL(path.join(delivery,'源码','index.html')).href);
 assert.equal(await page.locator('#sourceCount').innerText(),'4');
 assert.match(await page.locator('#keyFacts').innerText(),/76,585,460/);
 await page.locator('#importTextButton').click();
 assert.match(await page.locator('#aiAdapterStatus').innerText(),/静态模式/);
 await page.keyboard.press('Escape');
 await page.locator('[data-tab="claims"]').click();
 assert.equal(await page.locator('.evidence-comparison').count(),1);
 for(const a of await page.locator('a').all()){
   const href=await a.getAttribute('href');
   if(href&&href.startsWith('sources/'))assert.ok(fs.existsSync(path.join(delivery,'源码',href.split('#')[0])));
 }
 await page.goto(pathToFileURL(path.join(delivery,'使用指南.html')).href);
 assert.equal(await page.title(),'事证 · 完整交付');
 for(const a of await page.locator('a').all())assert.ok(fs.existsSync(path.join(delivery,await a.getAttribute('href'))));
 assert.equal(errors.length,0);
 await browser.close();
 const checks={checkedAt:new Date().toISOString(),fileOpenWorks:true,sourceCount:4,preciseAmount:true,staticFallbackVisible:true,claimsComparison:true,startGuideLinksExist:true,pageErrors:errors};
 fs.writeFileSync(path.join(root,'qa/delivery-results.json'),JSON.stringify(checks,null,2));
 console.log(checks);
})().catch(e=>{console.error(e);process.exitCode=1;});
