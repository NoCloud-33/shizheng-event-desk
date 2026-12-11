// Real browser interaction recording; captions are a recording overlay only.
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const temp=process.env.VIDEO_TEMP_DIR||'/tmp/shizheng-video';
const scenes=JSON.parse(fs.readFileSync(path.join(temp,'timing.json'),'utf8'));
const base=process.env.TEST_URL||'http://127.0.0.1:8787/';
const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function intake(page,options){
  await page.locator('#importTextButton').click();
  await page.locator('#intakeTitleField').fill(options.title);
  await page.locator('#intakePublisher').fill('视频演示输入（虚构）');
  await page.locator('#intakeKind').selectOption(options.kind||'news');
  await page.locator('#intakeUrl').fill('https://example.com/fictional-demo');
  await page.locator('#intakeBody').fill(options.body);
  await delay(1800);
  await page.locator('#submitMaterial').click();
  await page.locator('#intakeBackdrop').waitFor({state:'hidden'});
}
(async()=>{
 const browser=await chromium.launch({headless:true});
 const context=await browser.newContext({viewport:{width:1440,height:960},recordVideo:{dir:temp,size:{width:1440,height:960}},reducedMotion:'reduce'});
 const page=await context.newPage();
 await page.goto(base,{waitUntil:'networkidle'});
 const initial=await page.locator('#currentConclusion').innerText();
 const errors=[]; page.on('pageerror',e=>errors.push(e.message));
 await page.evaluate(()=>{
   const overlay=document.createElement('div');overlay.id='record-caption';
   overlay.style.cssText='position:fixed;z-index:999;left:252px;right:20px;bottom:16px;background:#16233bf2;color:#fff;padding:15px 20px;border-radius:10px;box-shadow:0 8px 30px #12213b35;pointer-events:none;font-family:-apple-system,BlinkMacSystemFont,sans-serif';
   document.body.append(overlay);
 });
 const lead=Date.now();
 const clock=[];
 for (const scene of scenes){
   const start=Date.now();clock.push({id:scene.id,startedAtSeconds:(start-lead)/1000,seconds:scene.seconds});
   await page.evaluate(s=>{const o=document.getElementById('record-caption');o.replaceChildren();const t=document.createElement('strong');t.textContent=s.title;t.style.cssText='display:block;font-size:17px;margin-bottom:6px';const c=document.createElement('span');c.textContent=s.caption;c.style.cssText='display:block;font-size:14px;color:#ccd4e7;line-height:1.6';o.append(t,c);},scene);
   if(scene.id==='overview') { await page.locator('#watchButton').click(); await page.screenshot({path:'qa/product-desktop.png'}); }
   if(scene.id==='origin') {
     await page.locator('#sortButton').click();
     await page.locator('#source-hkex-departure').scrollIntoViewIfNeeded();
   }
   if(scene.id==='facts') {
     await page.locator('#keyFacts').scrollIntoViewIfNeeded();
     await page.locator('#keyFacts [data-source-jump]').last().click();
     await delay(1600);
   }
   if(scene.id==='claims') {
     await page.locator('[data-tab="claims"]').click();
     await page.locator('.evidence-comparison').scrollIntoViewIfNeeded();
     await page.screenshot({path:'qa/product-claims.png'});
   }
   if(scene.id==='versions') {
     await page.locator('[data-tab="versions"]').click();
     await page.locator('.versions-view').scrollIntoViewIfNeeded();
   }
   if(scene.id==='intake') {
     await intake(page,{title:'虚构演示：与辉同行股权交易传闻',kind:'social',body:'网传与辉同行股权处置出现新的交易安排。本条为虚构演示文本，不代表真实市场消息。'});
     assert.equal(await page.locator('#currentConclusion').innerText(),initial);
     await page.locator('.timeline-item').filter({hasText:'虚构演示：与辉同行股权交易传闻'}).scrollIntoViewIfNeeded();
   }
   if(scene.id==='unlinked') {
     await intake(page,{title:'虚构演示：东方甄选自营新品',body:'东方甄选自营新品上线，介绍产地和产品质量。本条为虚构测试，与股权交易事项无关。'});
     await page.locator('.unlinked-material').scrollIntoViewIfNeeded();
     assert.equal(await page.locator('.unlinked-material').count(),1);
   }
   if(scene.id==='sandbox') {
     await page.locator('#newMaterialButton').click();
     await page.locator('[data-scenario="correction"]').click();
     await delay(1800);
     await page.locator('#applyScenario').click();
     await page.locator('.version-row').first().scrollIntoViewIfNeeded();
     await delay(3000);
     await page.locator('#notificationButton').click();
   }
   if(scene.id==='export') {
     await page.locator('#noticeClose').click();
     const download=page.waitForEvent('download');
     await page.locator('#exportButton').click();
     await (await download).saveAs('demo/示例证据摘要.md');
     await page.locator('#refreshButton').click();
     await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
   }
   await delay(Math.max(0,scene.seconds*1000-(Date.now()-start)));
 }
 assert.equal(errors.length,0);
 const video=page.video();await context.close();await video.saveAs(path.join(temp,'product-recording.webm'));
 fs.writeFileSync(path.join(temp,'recording-check.json'),JSON.stringify({scenes:clock,pageErrors:errors,durationSeconds:(Date.now()-lead)/1000},null,2));
 await browser.close();console.log('Recorded',path.join(temp,'product-recording.webm'));
})().catch(e=>{console.error(e);process.exitCode=1;});
