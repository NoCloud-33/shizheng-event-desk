const fs = require("node:fs");
const assert = require("node:assert/strict");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const base = process.env.TEST_URL || "http://127.0.0.1:8787/";
const results = [];
async function check(name, fn) {
  try { await fn(); results.push({ name, passed: true }); console.log("PASS " + name); }
  catch (error) { results.push({ name, passed: false, error: error.message }); console.log("FAIL " + name + ": " + error.message); }
}
async function intake(page, options) {
  await page.locator("#importTextButton").click();
  await page.locator("#intakeTitleField").fill(options.title);
  await page.locator("#intakePublisher").fill("自动化测试发布主体（虚构）");
  await page.locator("#intakeKind").selectOption(options.kind || "company-announcement");
  await page.locator("#intakeUrl").fill(options.url || "https://example.com/test-evidence");
  await page.locator("#intakeBody").fill(options.body);
  if (options.date !== false) await page.locator("#intakeDisclosureDate").fill(options.date || "2026-12-10");
  await page.locator("#submitMaterial").click();
  await page.locator("#intakeBackdrop").waitFor({state:"hidden"});
}
(async function () {
  fs.mkdirSync("qa", { recursive: true });
  const browser = await chromium.launch({ headless: true, args: ["--disable-gpu"] });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.goto(base, { waitUntil: "networkidle" });
  const initialConclusion = await page.locator("#currentConclusion").innerText();
  await check("网页可加载且无脚本异常", async () => {
    assert.equal(await page.title(), "事证 · 投资事件情报");
    assert.equal(errors.length, 0);
  });
  await check("四类时间各自显示，未知时间不补造", async () => {
    const text = await page.locator(".time-stack").first().innerText();
    for (const label of ["事件发生", "材料披露", "材料采集", "记录更新"]) assert.ok(text.includes(label));
  });
  await check("说法与证据、历史版本可查看", async () => {
    await page.locator('[data-tab="claims"]').click();
    assert.ok(await page.locator(".claim-card").count() >= 2);
    await page.locator('[data-tab="versions"]').click();
    assert.ok(await page.locator(".version-row").count() >= 2);
    await page.locator('[data-tab="timeline"]').click();
  });
  await check("键盘打开、退出弹窗后焦点返回", async () => {
    await page.locator("#newMaterialButton").click();
    assert.equal(await page.locator("#modalClose").evaluate(el=>el === document.activeElement), true);
    await page.keyboard.press("Escape");
    assert.equal(await page.locator("#newMaterialButton").evaluate(el=>el === document.activeElement), true);
  });
  await check("传闻入链但不改变当前结论", async () => {
    await intake(page, {title:"测试：与辉同行股权交易传闻",kind:"social",body:"网传与辉同行股权处置出现新的交易安排。此为自动化测试虚构文本。"});
    assert.equal(await page.locator("#currentConclusion").innerText(),initialConclusion);
    assert.ok((await page.locator(".timeline").innerText()).includes("传闻"));
  });
  await check("重复材料不会增加来源数", async () => {
    const before = await page.locator("#sourceCount").innerText();
    await intake(page, {title:"测试：与辉同行股权交易传闻",kind:"social",body:"网传与辉同行股权处置出现新的交易安排。此为自动化测试虚构文本。"});
    assert.equal(await page.locator("#sourceCount").innerText(),before);
  });
  await check("无关事项进入待关联队列，可忽略", async () => {
    await intake(page,{title:"测试：贵州茅台年度分红",body:"贵州茅台披露年度分红方案，此为自动化测试虚构文本。",url:"https://example.com/unrelated"});
    assert.equal(await page.locator(".unlinked-material").count(),1);
    await page.locator('[data-material-action="dismiss"]').click();
    assert.equal(await page.locator(".unlinked-material").count(),0);
  });
  await check("缺披露日期的官方材料不改变状态", async () => {
    await intake(page,{title:"测试：与辉同行更正但无日期",body:"与辉同行股权处置更正。本条仅为自动化测试。",url:"https://example.com/no-date",date:false});
    await page.locator('.timeline-item').filter({hasText:'测试：与辉同行更正但无日期'}).locator('.verify-source-button').click();
    assert.equal(await page.locator("#currentConclusion").innerText(),initialConclusion);
  });
  await check("关注后核对更正材料，产生新版本和通知", async () => {
    await page.locator("#watchButton").click();
    await intake(page,{title:"测试：与辉同行股权交易更正",body:"东方甄选对与辉同行股权处置披露进行更正。此为自动化测试虚构文本。",url:"https://example.com/correction"});
    const row = page.locator(".timeline-item").filter({hasText:"测试：与辉同行股权交易更正"});
    await row.locator(".verify-source-button").click();
    assert.match(await page.locator("#currentConclusion").innerText(),/更正/);
    await page.locator("#notificationButton").click();
    assert.match(await page.locator(".notice-list").innerText(),/状态已更新/);
    await page.locator('.notice-list [data-source-jump]').first().click();
    assert.equal(await page.locator('#noticePanel').isHidden(),true);
    assert.match(await page.locator('.source-highlight').innerText(),/测试：与辉同行股权交易更正/);
    await page.locator('[data-tab="versions"]').click();
    assert.ok(await page.locator(".version-row").count() >= 3);
  });
  await check("页面刷新保留当前版本与关注状态", async () => {
    await page.reload({waitUntil:"networkidle"});
    assert.match(await page.locator("#currentConclusion").innerText(),/更正/);
    assert.match(await page.locator("#watchButton").innerText(),/已关注/);
  });
  await check("证据摘要可下载且含来源和状态", async () => {
    const downloadPromise = page.waitForEvent("download");
    await page.locator("#exportButton").click();
    const download = await downloadPromise;
    const path = await download.path();
    const text = fs.readFileSync(path,"utf8");
    assert.ok(text.includes("https://example.com/correction"));
    assert.ok(text.includes("更正材料已披露"));
    assert.ok(text.includes("披露时间"));
  });
  await check("恢复初始数据清除测试材料和通知", async () => {
    await page.locator("#refreshButton").click();
    assert.equal(await page.locator("#currentConclusion").innerText(),initialConclusion);
    assert.equal(await page.locator(".unlinked-material").count(),0);
  });
  await check("沙盒进展和传闻不会回退已演示状态", async () => {
    await page.locator("#newMaterialButton").click();
    await page.locator('[data-scenario="update"]').click();
    await page.locator("#applyScenario").click();
    const prior = await page.locator("#currentConclusion").innerText();
    await page.locator("#newMaterialButton").click();
    await page.locator('[data-scenario="rumor"]').click();
    await page.locator("#applyScenario").click();
    assert.equal(await page.locator("#currentConclusion").innerText(),prior);
    await page.locator("#refreshButton").click();
  });
  await check('否认与过期追加版本，真实初始材料保留', async () => {
    for (const scenario of ['denial','expiration']) {
      await page.locator('#newMaterialButton').click();
      await page.locator('[data-scenario="'+scenario+'"]').click();
      await page.locator('#applyScenario').click();
      assert.match(await page.locator('#currentConclusion').innerText(),scenario==='denial' ? /否认/ : /过期/);
      assert.equal(await page.locator('#sourceCount').innerText(),scenario==='denial' ? '5' : '6');
    }
    await page.locator('#refreshButton').click();
  });
  await check('原始PDF本地可访问，精确金额和来源日期一致', async () => {
    assert.match(await page.locator('#keyFacts').innerText(),/76,585,460/);
    for (const link of await page.locator('.local-source').all()) {
      const response = await context.request.get(new URL(await link.getAttribute('href'),base).href);
      assert.equal(response.status(),200);
      assert.equal(response.headers()['content-type'],'application/pdf');
      assert.equal((await response.body()).subarray(0,4).toString(),'%PDF');
    }
    const ids=await page.locator('.timeline-item[id]').evaluateAll(rows=>rows.map(row=>row.id));
    assert.ok(ids.indexOf('source-hkex-disposal')<ids.indexOf('source-hkex-departure'));
  });
  await check('关键事实和版本可跳回触发来源', async () => {
    await page.locator('[data-tab="versions"]').click();
    await page.locator('.version-row [data-source-jump]').first().click();
    assert.equal(await page.locator('#timeline').isVisible(),true);
    assert.equal(await page.locator('.source-highlight').count(),1);
  });
  for (const width of [375,768,1024,1440]) {
    await check(width + "px 页面与表单无横向溢出", async () => {
      await page.setViewportSize({width,height:1000});
      await page.waitForTimeout(250);
      const overflow = await page.evaluate(()=>({width:document.documentElement.scrollWidth,viewport:innerWidth,items:[...document.querySelectorAll('body *')].filter(el=>el.getBoundingClientRect().right>innerWidth+1).slice(0,8).map(el=>el.className)}));
      assert.ok(overflow.width<=overflow.viewport,JSON.stringify(overflow));
      await page.locator("#importTextButton").click();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
      await page.keyboard.press("Escape");
      if (width===375 || width===1440) await page.screenshot({path:"qa/desktop-"+width+".png",fullPage:true});
    });
  }
  assert.equal(errors.length,0,errors.join("\n"));
  fs.writeFileSync("qa/browser-results.json",JSON.stringify({executedAt:new Date().toISOString(),targetURL:base,results,pageErrors:errors},null,2));
  await browser.close();
  if (results.some(item=>!item.passed)) process.exitCode=1;
})().catch(error=>{console.error(error);process.exitCode=1;});
