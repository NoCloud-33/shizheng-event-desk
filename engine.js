(function (root, factory) {
  var engine = factory();
  if (typeof module === "object" && module.exports) module.exports = engine;
  else root.EventEngine = engine;
}(typeof window === "object" ? window : globalThis, function () {
  "use strict";
  function normalize(value) { return String(value || "").replace(/\s+/g, "").toLowerCase(); }
  function validDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return "";
    var d = new Date(value + "T00:00:00Z");
    return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value ? value : "";
  }
  function safeUrl(value) {
    try {
      var url = new URL(String(value || ""));
      return /^(https?):$/.test(url.protocol) ? url.href : "";
    } catch (error) { return ""; }
  }
  function canonicalUrl(value) {
    try {
      var url = new URL(safeUrl(value));
      url.hash = "";
      Array.from(url.searchParams.keys()).forEach(function (key) {
        if (/^(utm_|spm$|from$)/i.test(key)) url.searchParams.delete(key);
      });
      return url.href;
    } catch (error) { return ""; }
  }
  function classify(text, kind) {
    if (kind === "social" || /传闻|傳聞|网传|網傳|未经证实|未經證實|小道消息|据传|據傳/.test(text)) return "rumor";
    if (kind === "research" || /认为|認為|预计|預計|我们判断|我們判斷|有望|看好|分析师认为|可能导致/.test(text)) return "opinion";
    if (/推断|推斷|据此推测|據此推測|系统判断|系統判斷/.test(text)) return "inference";
    return "fact";
  }
  function analyze(input) {
    var body = String(input.body || "").trim();
    var text = String(input.title || "") + "\n" + body;
    var entity = /与辉同行|與輝同行|董宇辉|董宇輝/.test(text);
    var company = /东方甄选|東方甄選|01797|1797\.HK/i.test(text);
    var transaction = /股权|股權|出售|處置|处置|交割|转让|轉讓|剥离|剝離|分拆|分离|分離|買賣|买卖|全资|全資/.test(text);
    var sameEvent = entity && transaction;
    var classification = classify(text, input.sourceKind);
    var relation = sameEvent ? "supports" : "unclear";
    var change = "none";
    var statusText = "材料已录入，当前状态不变，等待来源核验。";
    var isOfficial = input.sourceKind === "company-announcement";
    if (/更正|修订|修訂|修正/.test(text)) {
      relation = "corrects";
      if (isOfficial && classification === "fact") change = "correction";
    } else if (/否认|否認|不属实|不屬實|不存在|没有计划|沒有計劃/.test(text)) {
      relation = "refutes";
      if (isOfficial && classification === "fact") change = "denial";
    } else if (/终止|終止|撤回|到期|届满|屆滿/.test(text)) {
      relation = "updates";
      if (isOfficial && classification === "fact") change = "expiration";
    } else if (/进展|進展|完成交割|交割完成|已完成|已於.{0,15}完成|已于.{0,15}完成/.test(text)
      && !/尚未.{0,8}(完成|交割)|未完成|未能.{0,6}完成|尚待.{0,6}交割|尚未交割/.test(text)) {
      relation = "updates";
      if (isOfficial && classification === "fact") change = "update";
    }
    if (!sameEvent || classification !== "fact") change = "none";
    if (change !== "none") statusText = "材料涉及状态变化；来源、披露日期与原文片段核对后才可更新当前结论。";
    var excerpt = body.slice(0, 240);
    var sentences = body.match(/[^。！？\n]+[。！？]?/g) || [body];
    var claims = sentences.filter(function (s) { return s.trim(); }).slice(0, 6).map(function (s) {
      return { kind: classify(s, input.sourceKind), text: s.trim().slice(0, 240), evidence_excerpt: s.trim().slice(0, 240) };
    });
    return {
      same_event: sameEvent,
      event_match_reason: sameEvent
        ? "同时识别到与辉同行/董宇辉实体及股权交易事项，作为当前事件候选。"
        : (company || entity ? "主体可能相关，但缺少同一股权交易的事项证据，需人工关联。" : "未识别到当前事件的主体与交易事项，保留为待关联材料。"),
      match_confidence: sameEvent ? "high" : (company || entity ? "medium" : "low"),
      classification: classification, relation: relation,
      summary: excerpt, evidence_excerpt: excerpt,
      event_date: validDate(input.eventDate), disclosure_date: validDate(input.disclosureDate),
      status_change: change, status_summary: statusText,
      claims: claims
    };
  }
  function isDuplicate(candidate, sources) {
    return (sources || []).some(function (source) {
      var sameTitle = normalize(source.title) === normalize(candidate.title);
      var sameExcerpt = normalize(source.excerpt || source.summary) === normalize(candidate.excerpt || candidate.summary);
      var sameUrl = canonicalUrl(candidate.url) && canonicalUrl(candidate.url) === canonicalUrl(source.url);
      var sameDate = candidate.disclosedDate === source.disclosedDate;
      return (sameTitle && sameExcerpt) || (sameUrl && sameDate && sameExcerpt);
    });
  }
  function statusDecision(source, currentEvent) {
    if (source.simulated) return { change: false, reason: "模拟材料不改变真实事件。" };
    if (!source.verified || source.sourceAuthority !== "official" || source.classification !== "fact" || !safeUrl(source.url)) {
      return { change: false, reason: "来源未核对、不是正式公告或属于非事实说法，当前结论保持不变。" };
    }
    var disclosureDate = validDate(source.disclosedDate);
    if (!disclosureDate) return { change: false, reason: "披露日期缺失，先保留为待核验材料。" };
    if (validDate(currentEvent.lastStatusDate) && disclosureDate < currentEvent.lastStatusDate) {
      return { change: false, reason: "补录材料早于当前状态依据，只补充历史，不回退当前结论。" };
    }
    var definitions = {
      update: ["官方进展已披露", "官方材料更新了事件进展", "交割进度"],
      denial: ["否认材料已披露", "已记录官方否认，适用对象以原文为准", "说法否认"],
      correction: ["更正材料已披露", "公司更正材料已入链，历史披露仍可回看", "字段更正"],
      expiration: ["事项终止或到期已披露", "已记录事项终止或到期，适用范围以原文为准", "事项有效性"]
    };
    var next = definitions[source.suggestedStatus];
    if (!next) return { change: false, reason: "材料没有明确触发状态变化，保留当前结论。" };
    if (!source.excerpt) return { change: false, reason: "缺少原文片段，不能应用状态变化。" };
    return { change: true, status: next[0], conclusion: next[1], facet: next[2],
      date: disclosureDate, reason: "由已核对公告触发；新旧材料与版本均保留。" };
  }
  return { analyze: analyze, validDate: validDate, safeUrl: safeUrl, isDuplicate: isDuplicate, statusDecision: statusDecision };
}));
