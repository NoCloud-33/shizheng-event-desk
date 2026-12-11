const { test } = require("node:test");
const assert = require("node:assert/strict");
const E = require("../engine.js");
const sample = (patch = {}) => Object.assign({
  title: "东方甄选：与辉同行股权处置进展", publisher: "公司公告",
  sourceKind: "company-announcement",
  body: "东方甄选公告，与辉同行股权出售事项已完成交割。",
  eventDate: "", disclosureDate: "2024-08-06"
}, patch);
const source = (patch = {}) => Object.assign({
  title: "与辉同行股权出售进展", excerpt: "本次股权出售已完成交割。",
  url: "https://ir.eastbuy.com/announcements", verified: true, sourceAuthority: "official",
  classification: "fact", disclosedDate: "2024-08-06", suggestedStatus: "update"
}, patch);
test("同一实体和股权交易可形成同一事件候选", () => {
  const result = E.analyze(sample());
  assert.equal(result.same_event, true);
  assert.equal(result.match_confidence, "high");
});
test("同一公司但不同事项不会自动并入", () => {
  assert.equal(E.analyze(sample({body:"东方甄选公布自营产品营收。",title:"公司业绩"})).same_event, false);
});
test("董宇辉出现于旅游直播不构成股权事件", () => {
  assert.equal(E.analyze(sample({title:"董宇辉开启直播",body:"董宇辉来到陕西介绍当地文化。"})).same_event, false);
});
test("无关主体进入低匹配队列", () => {
  const r = E.analyze(sample({title:"某公司分红",body:"贵州茅台披露年度分红计划。"}));
  assert.equal(r.same_event, false);
  assert.equal(r.match_confidence, "low");
});
test("传闻不能产生状态变化", () => {
  const r = E.analyze(sample({body:"网传与辉同行股权出售已经完成交割。",sourceKind:"social"}));
  assert.equal(r.classification,"rumor");
  assert.equal(r.status_change,"none");
});
test("研报观点不能产生公告状态变化", () => {
  const r = E.analyze(sample({body:"分析师认为与辉同行股权出售可能改善现金流。",sourceKind:"research"}));
  assert.equal(r.classification,"opinion");
  assert.equal(r.status_change,"none");
});
test("尚未完成交割不会误标完成", () => {
  const r = E.analyze(sample({body:"与辉同行股权出售尚未完成交割。"}));
  assert.equal(r.status_change,"none");
});
test("更正、否认、到期分别留有明确关系", () => {
  for (const [word,change,relation] of [["更正","correction","corrects"],["否认","denial","refutes"],["终止","expiration","updates"]]) {
    const r = E.analyze(sample({body:"公告" + word + "与辉同行股权处置相关说法。"}));
    assert.equal(r.status_change,change);
    assert.equal(r.relation,relation);
  }
});
test("日期缺失保持空值", () => {
  const r = E.analyze(sample({disclosureDate:""}));
  assert.equal(r.event_date,"");
  assert.equal(r.disclosure_date,"");
});
test("无效日历日期不会写入", () => {
  assert.equal(E.validDate("2024-02-30"),"");
  assert.equal(E.validDate("2024-02-29"),"2024-02-29");
});
test("抽取的证据片段来自输入正文", () => {
  const input = sample();
  const r = E.analyze(input);
  assert.ok(input.body.includes(r.evidence_excerpt));
  r.claims.forEach(claim=>assert.ok(input.body.includes(claim.evidence_excerpt)));
});
test("相同标题和内容只保留一份", () => {
  const a = source();
  assert.equal(E.isDuplicate({...a},[a]),true);
});
test("同链接有实质更新时允许追加版本", () => {
  const a = source();
  assert.equal(E.isDuplicate({...a,disclosedDate:"2024-08-07",excerpt:"更正已完成交割的适用范围。"},[a]),false);
});
test("跟踪参数不造成重复材料", () => {
  const a = source();
  assert.equal(E.isDuplicate({...a,url:a.url+"?utm_source=test"},[a]),true);
});
test("未核验来源和传闻不改变真实状态", () => {
  assert.equal(E.statusDecision(source({verified:false}),{}).change,false);
  assert.equal(E.statusDecision(source({classification:"rumor"}),{}).change,false);
  assert.equal(E.statusDecision(source({sourceAuthority:"news"}),{}).change,false);
});
test("缺日期或原文证据时不改变状态", () => {
  assert.equal(E.statusDecision(source({disclosedDate:"未披露"}),{}).change,false);
  assert.equal(E.statusDecision(source({excerpt:""}),{}).change,false);
});
test("迟到的旧材料不能回退当前结论", () => {
  const r=E.statusDecision(source({disclosedDate:"2024-07-25"}),{lastStatusDate:"2024-08-06"});
  assert.equal(r.change,false);
  assert.match(r.reason,/只补充历史/);
});
test("新官方材料在核验后生成可追溯状态更新", () => {
  const r=E.statusDecision(source(),{lastStatusDate:"2024-07-25"});
  assert.equal(r.change,true);
  assert.equal(r.date,"2024-08-06");
  assert.match(r.reason,/版本均保留/);
});
test("沙盒材料不能影响真实状态决策", () => {
  assert.equal(E.statusDecision(source({simulated:true}),{}).change,false);
});
test("来源链接限制为HTTP或HTTPS", () => {
  assert.equal(E.safeUrl("javascript:alert(1)"),"");
  assert.equal(E.safeUrl("file:///etc/passwd"),"");
  assert.match(E.safeUrl("https://ir.eastbuy.com/"),/^https:/);
});
