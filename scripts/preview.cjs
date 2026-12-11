const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
(async () => {
 const browser = await chromium.launch({headless:true, args:['--disable-gpu','--disable-dev-shm-usage']});
 const page = await browser.newPage({viewport:{width:1512,height:982}, deviceScaleFactor:1});
 const errors=[];
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:8787/',{waitUntil:'networkidle'});
 await page.waitForTimeout(500);
 await page.screenshot({path:'qa/product-desktop.png', fullPage:true});
 await page.locator('[data-tab="claims"]').click();
 await page.locator('.evidence-comparison').scrollIntoViewIfNeeded();
 await page.screenshot({path:'qa/product-claims.png', fullPage:true});
 await page.locator('[data-tab="timeline"]').click();
 await page.setViewportSize({width:375,height:1000});
 await page.evaluate(()=>scrollTo(0,0));
 await page.screenshot({path:'qa/product-mobile.png',fullPage:true});
 console.log(JSON.stringify({title:await page.title(),errors,body:await page.locator('h1').innerText(),overflow:await page.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth)}));
 await browser.close();
})();
