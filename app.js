(function () {
  "use strict";

  var seed = JSON.parse(JSON.stringify(window.EVENT_DESK_DATA));
  var state = {
    event: JSON.parse(JSON.stringify(seed.event)),
    selectedScenario: "",
    activeTab: "timeline",
    activeFilter: "all",
    oldestFirst: false,
    watched: false,
    activeView: "events",
    unlinkedMaterials: [],
    notifications: []
  };
  var storageKey = "shizheng-demo-state-v3";
  var timeline = document.getElementById("timeline");
  var modal = document.getElementById("modalBackdrop");
  var noticePanel = document.getElementById("noticePanel");
  var intakeBackdrop = document.getElementById("intakeBackdrop");
  var lastFocusedElement = null;
  var modelAvailable = false;

  async function timedFetch(url, options, milliseconds) {
    var controller = new AbortController();
    var timeout = window.setTimeout(function () { controller.abort(); }, milliseconds || 25000);
    try { return await fetch(url, Object.assign({}, options, { signal: controller.signal })); }
    finally { window.clearTimeout(timeout); }
  }

  try {
    var saved = localStorage.getItem(storageKey);
    if (saved) {
      var parsed = JSON.parse(saved);
      if (parsed && parsed.event && parsed.event.id === seed.event.id) {
        state.event = parsed.event;
        state.watched = Boolean(parsed.watched);
        state.unlinkedMaterials = Array.isArray(parsed.unlinkedMaterials) ? parsed.unlinkedMaterials : [];
        state.notifications = Array.isArray(parsed.notifications) ? parsed.notifications : [];
      }
    }
  } catch (error) {
    /* The demo still works when browser storage is unavailable. */
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  function saveState() {
    try {
      localStorage.setItem(storageKey, JSON.stringify({
        event: state.event,
        watched: state.watched,
        unlinkedMaterials: state.unlinkedMaterials,
        notifications: state.notifications
      }));
    } catch (error) {
      toast("当前浏览器未开放本地存储；本次变更只在页面打开期间有效。", "error");
    }
  }

  function dateLabel(value) {
    if (!value) return "时间未记录";
    return String(value).replace(/-/g, ".");
  }

  function sourceById(id) {
    return state.event.sources.find(function (source) { return source.id === id; });
  }

  function currentTime() {
    return new Intl.DateTimeFormat("zh-CN", {
      timeZone: "Asia/Shanghai",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false
    }).format(new Date()).replace(/\//g, "-");
  }

  function toast(message, type) {
    var region = document.getElementById("toastRegion");
    while (region.children.length >= 2) region.firstElementChild.remove();
    var item = document.createElement("div");
    item.className = "toast" + (type === "error" ? " error" : "");
    item.innerHTML = '<span class="toast-symbol">' + (type === "error" ? "!" : "✓") + '</span><span>' + escapeHtml(message) + "</span>";
    region.appendChild(item);
    window.setTimeout(function () {
      item.style.opacity = "0";
      item.style.transform = "translateY(5px)";
      window.setTimeout(function () { item.remove(); }, 220);
    }, 3400);
  }

  function renderMetrics() {
    var official = state.event.sources.filter(function (item) { return (item.sourceAuthority === "official" || item.classification === "official") && !item.unverifiedInput; }).length;
    var pending = state.event.sources.filter(function (item) { return item.classification === "rumor"; }).length;
    var total = state.event.sources.length;
    var media = total - official - pending;
    var pendingItems = state.event.sources.filter(function (item) { return item.classification === "rumor" || item.needsReview; }).length + state.unlinkedMaterials.length + state.event.claims.filter(function (item) { return item.kind === "待核验"; }).length;
    var primaryPercent = total ? Math.round((official / total) * 100) : 0;
    document.getElementById("metricEvents").innerHTML = '1<span>个</span>';
    document.getElementById("metricPending").innerHTML = String(pendingItems) + '<span>条</span>';
    document.getElementById("metricPrimary").innerHTML = String(primaryPercent) + '<span>%</span>';
    document.getElementById("metricUpdated").innerHTML = escapeHtml(state.event.updatedAt.split(" ").slice(-1)[0]) + '<span>演示集</span>';
    document.getElementById("resultCount").textContent = "1";
    document.getElementById("sourceCount").textContent = String(total);
    document.getElementById("timelineBadge").textContent = String(total);
    document.querySelector('.detail-tab[data-tab="claims"] span').textContent = String(state.event.claims.length);
    document.getElementById("timelineHint").textContent = "按披露时间排序 · " + total + " 条材料";
    document.getElementById("lastUpdated").textContent = state.event.updatedAt;
    document.getElementById("legendOfficial").textContent = String(official);
    document.getElementById("legendMedia").textContent = String(media);
    document.getElementById("legendPending").textContent = String(pending);
    document.querySelector(".evidence-total").textContent = total + " 份";
    document.querySelector(".meter-primary").style.width = (total ? (official / total * 100) : 0) + "%";
    document.querySelector(".meter-secondary").style.width = (total ? (media / total * 100) : 0) + "%";
    document.querySelector(".meter-open").style.width = (total ? (pending / total * 100) : 0) + "%";
    document.querySelector(".fact-count").textContent = state.event.keyFacts.length + " 项";
  }

  function className(source) {
    if (source.classification === "opinion" || source.classification === "inference") return "opinion";
    if (source.classification === "rumor") return "rumor";
    if (source.classification === "simulated") return "simulated";
    return "official";
  }

  function classLabel(source) {
    if (source.unverifiedInput) {
      var unverifiedLabels = { fact: "事实 · 待核验来源", official: "事实 · 待核验来源", opinion: "观点 · 待核验来源", inference: "推断 · 待核验来源", rumor: "传闻 · 待核验来源" };
      return unverifiedLabels[source.classification] || "材料 · 待核验来源";
    }
    if (source.classification === "opinion") return "观点";
    if (source.classification === "inference") return "系统推断";
    if (source.classification === "rumor") return "未核实线索";
    if (source.classification === "simulated") return "模拟材料";
    if (source.classification === "fact") return source.sourceAuthority === "official" ? "事实 · 一手披露" : "事实";
    if (source.classification === "official") return "事实 · 一手披露";
    return "材料 · 待分类";
  }

  function renderTimeline() {
    if (state.activeTab !== "timeline") return;
    var sources = state.event.sources.slice().sort(function (a, b) {
      var aDate = window.EventEngine.validDate(a.disclosedDate);
      var bDate = window.EventEngine.validDate(b.disclosedDate);
      if (!aDate && bDate) return 1;
      if (aDate && !bDate) return -1;
      var order = String(b.disclosedDate || "").localeCompare(String(a.disclosedDate || "")) || String(b.disclosedTime || "").localeCompare(String(a.disclosedTime || ""));
      return state.oldestFirst ? -order : order;
    });
    if (state.activeFilter !== "all") {
      sources = sources.filter(function (source) {
        if (state.activeFilter === "official") return (source.sourceAuthority === "official" || source.classification === "official") && !source.unverifiedInput;
        if (state.activeFilter === "watch") return source.classification === "rumor" || source.needsReview;
        return true;
      });
    }
    var unlinked = state.unlinkedMaterials.map(function (source) {
      return '<article class="unlinked-material"><div class="unlinked-copy"><span class="unlinked-kicker">待人工关联 · 未并入当前事件</span><b>' + escapeHtml(source.title) + '</b><p>' + escapeHtml(source.summary) + '</p></div><div class="unlinked-actions"><button data-material-action="attach" data-material-id="' + escapeHtml(source.id) + '">并入当前事件</button><button data-material-action="dismiss" data-material-id="' + escapeHtml(source.id) + '">忽略</button></div></article>';
    });
    var items = unlinked.concat(sources.map(function (source) {
      var cls = className(source);
      var typeText = source.kindLabel || (source.kind === "sandbox" ? "本地沙盒" : "公开材料");
      var snippet = source.excerpt || source.summary;
      var sourceUrl = source.url || "#";
      var authority = source.authority || "演示材料";
      var date = dateLabel(source.disclosedDate || source.eventDate);
      var timeText = source.disclosedTime && source.disclosedTime !== "未披露" ? source.disclosedTime : "未披露具体时刻";
      var timeFields = '<div class="time-stack"><span>事件发生<b>' + escapeHtml(dateLabel(source.eventDate)) + (source.eventTime && source.eventTime !== "未披露" ? " " + escapeHtml(source.eventTime) : " · 时间未披露") + '</b></span><span>材料披露<b>' + escapeHtml(date) + " · " + escapeHtml(timeText) + '</b></span><span>材料采集<b>' + escapeHtml(source.capturedAt || "未记录") + '</b></span><span>记录更新<b>' + escapeHtml(source.updatedAt || "未记录") + "</b></span></div>";
      var snippetLabel = source.excerptType === "curator-note" ? "整理说明" : (source.excerptType === "sandbox-note" ? "沙盒说明" : "原文片段");
      var excerptHtml = snippet ? '<div class="evidence-snippet"><b>' + snippetLabel + "：</b>" + escapeHtml(snippet) + "</div>" : "";
      var relation = ({refutes:"反驳",updates:"更新",corrects:"更正",supports:"支持",unclear:"待确认"})[source.relation] || "待确认";
      var reviewAction = source.needsReview
        ? '<button class="verify-source-button" data-source-action="verify" data-source-id="' + escapeHtml(source.id) + '">我已核对原文</button>'
        : "";
      if (source.localUrl) reviewAction += '<a class="source-link local-source" href="' + escapeHtml(source.localUrl) + '" target="_blank" rel="noopener">本地原文 ↗</a>';
      return '<article class="timeline-item type-' + cls + '" id="source-' + escapeHtml(source.id) + '"><div class="timeline-item-head"><span class="timeline-date">' + escapeHtml(date) + '</span><span class="doc-class ' + cls + '"><i class="class-dot"></i>' + escapeHtml(classLabel(source)) + '</span><span class="doc-source-type">' + escapeHtml(typeText) + '</span></div><h4>' + escapeHtml(source.title) + '</h4><p>' + escapeHtml(source.summary) + '</p>' + excerptHtml + timeFields + '<div class="timeline-item-bottom"><div class="source-meta"><span>' + escapeHtml(source.publisher || "本地沙盒") + '</span><span>·</span><span class="authority-label">' + escapeHtml(authority) + '</span><span>·</span><span>' + relation + '</span></div><div class="source-actions">' + reviewAction + '<a class="source-link" href="' + escapeHtml(sourceUrl) + '" target="_blank" rel="noopener noreferrer">' + escapeHtml(source.urlLabel || "查看来源") + ' <span>↗</span></a></div></div></article>';
    }));
    if (state.event.sources.length > 1) {
      items.push('<article class="timeline-item type-inference"><div class="timeline-item-head"><span class="timeline-date">' + escapeHtml(state.event.updatedAt) + '</span><span class="doc-class opinion"><i class="class-dot"></i>系统推断</span><span class="doc-source-type">证据状态</span></div><h4>当前状态保持“' + escapeHtml(state.event.status) + '”</h4><p>' + escapeHtml(state.event.explanation) + '</p><div class="timeline-item-bottom"><div class="source-meta"><span>来源完整度检查</span><span>·</span><span>系统整理</span></div><a class="source-link" href="#claims" data-open-tab="claims">查看说法 <span>→</span></a></div></article>');
    }
    timeline.innerHTML = items.length ? items.join("") : '<div class="claim-card"><h4>当前筛选下暂无材料</h4><p>暂未收录符合此类型的来源。待核验线索不会被当作事实展示。</p></div>';
    document.getElementById("timelineEnd").hidden = !items.length;
    document.getElementById("timelineEnd").querySelector("b").textContent = items.length ? "已展示当前收录材料 · 非全市场穷尽" : "没有可展示的材料";
  }

  function renderClaims() {
    var host = document.createElement("div");
    host.className = "claims-view";
    host.id = "claimsPanel";
    var claims = state.event.claims.map(function (claim) {
      var source = sourceById(claim.sourceId);
      var cls = claim.classification === "opinion" || claim.classification === "inference"
        ? "opinion"
        : (claim.classification === "rumor" ? "rumor" : "official");
      var evidenceUrl = source && source.url ? source.url.replace(/#page=\d+$/, '') + (claim.page ? '#page=' + claim.page : '#page=' + (source.page || 1)) : '';
      return '<article class="claim-card"><div class="claim-head"><span class="doc-class ' + cls + '"><i class="class-dot"></i>' + escapeHtml(claim.kind) + '</span><span class="doc-source-type">' + (source ? escapeHtml(source.publisher) : "本地沙盒") + '</span></div><h4>' + escapeHtml(claim.title) + '</h4><p>' + escapeHtml(claim.text) + '</p>' + (claim.evidence ? '<div class="evidence-snippet"><b>原文片段：</b>' + escapeHtml(claim.evidence) + '</div>' : '') + '<div class="claim-note">依据：' + escapeHtml(claim.basis) + (evidenceUrl && !source.simulated ? '　<a class="source-link" href="' + escapeHtml(evidenceUrl) + '" target="_blank" rel="noopener noreferrer">查看来源 ↗</a>' : "") + '</div></article>';
    });
    var comparison = '<article class="evidence-comparison"><div class="comparison-label">口径差异 · 待解释</div><h4>同一事件的新说法，是冲突还是口径变化？</h4><div class="comparison-pair"><div><small>2024.07.25 · 交易公告第6页</small><b>预计完成后不产生处置损益</b><a href="#source-hkex-disposal" data-source-jump="hkex-disposal">回到交易公告 ↗</a></div><div><small>2025.01.21 · 中期新闻稿第1页</small><b>分别披露含影响、剔除影响的利润</b><a href="#source-issuer-interim" data-source-jump="issuer-interim">回到中期材料 ↗</a></div></div><p>时间与会计口径不同，当前材料不足以认定矛盾。需补充财务附注；不把两种利润口径差额直接称为交易亏损。</p></article>';
    host.innerHTML = comparison + claims.join("");
    return host;
  }

  function renderVersions() {
    var host = document.createElement("div");
    host.className = "versions-view";
    host.id = "versionsPanel";
    host.innerHTML = state.event.history.slice().reverse().map(function (item) {
      var simulated = item.simulated ? '<span class="simulated-badge">沙盒演示</span>' : "";
      var source = sourceById(item.sourceId);
      var evidence = source ? '<a class="source-link" href="#source-' + escapeHtml(source.id) + '" data-source-jump="' + escapeHtml(source.id) + '">触发材料：' + escapeHtml(source.title) + ' ↗</a>' : '';
      return '<article class="version-row"><div class="version-date">' + escapeHtml(item.date) + '</div><div><b>' + escapeHtml(item.status) + " " + simulated + '</b><p>' + escapeHtml(item.detail) + '</p>' + evidence + '</div></article>';
    }).join("");
    return host;
  }

  function setTab(name) {
    state.activeTab = name;
    document.querySelectorAll(".detail-tab").forEach(function (button) {
      button.classList.toggle("active", button.dataset.tab === name);
      button.setAttribute('role','tab');
      button.setAttribute('aria-selected',String(button.dataset.tab === name));
    });
    var host = document.getElementById("tabBody");
    if (!host) {
      host = document.createElement("div");
      host.id = "tabBody";
      var timelineParent = document.getElementById("timeline").parentElement;
      timelineParent.insertBefore(host, document.getElementById("timeline"));
    }
    host.innerHTML = "";
    document.getElementById("timeline").hidden = name !== "timeline";
    document.getElementById("timelineEnd").hidden = name !== "timeline";
    document.querySelector(".timeline-controls").hidden = false;
    if (name === "claims") {
      document.getElementById("activeTabTitle").textContent = "说法与依据";
      document.getElementById("timelineHint").textContent = state.event.claims.length + " 条经过标注的说法";
      host.appendChild(renderClaims());
      document.getElementById("timeFilter").hidden = true;
    } else if (name === "versions") {
      document.getElementById("activeTabTitle").textContent = "事件状态版本";
      document.getElementById("timelineHint").textContent = "新版本追加，历史判断保留";
      host.appendChild(renderVersions());
      document.getElementById("timeFilter").hidden = true;
    } else {
      document.getElementById("activeTabTitle").textContent = "事件时间线";
      document.getElementById("timelineHint").textContent = "按披露时间排序 · " + state.event.sources.length + " 条材料";
      document.getElementById("timeFilter").hidden = false;
      renderTimeline();
    }
  }

  function renderEventStatus() {
    var isComplete = state.event.status.indexOf("沙盒：交割已确认") === 0;
    var isCorrection = state.event.status.indexOf("沙盒：更正") === 0;
    var isSimulated = state.event.status.indexOf("沙盒：") === 0;
    var isSeedState = state.event.status === seed.event.status;
    var statusText = isComplete ? "沙盒：交割已确认" : (isCorrection ? "沙盒：更正已应用" : state.event.status);
    document.getElementById("currentConclusion").textContent = state.event.conclusion;
    document.getElementById("conclusionExplanation").textContent = state.event.explanation;
    document.getElementById("statusSummary").textContent = state.event.status;
    document.getElementById("statusSub").textContent = isSimulated ? "沙盒演示 · 非真实披露" : (isSeedState ? "历史材料截至2025.08.22" : "更新由已核对来源触发");
    document.querySelector(".status-detail>div:nth-child(2) b").textContent = isComplete ? "模拟已确认" : "待核验";
    document.querySelector(".status-detail>div:nth-child(2) b").classList.toggle("pending-text", isSeedState);
    document.querySelector(".status-summary").classList.toggle("simulated-status", isSimulated);
    document.querySelector(".conclusion-box").classList.toggle("simulated-status", isSimulated);
    document.querySelector(".conclusion-strength").textContent = isSimulated ? "沙盒演示" : (isSeedState ? "一手披露" : "用户核对");
    var currentLink = document.querySelector('.case-boundary a');
    currentLink.dataset.sourceJump = state.event.currentSourceId || seed.event.currentSourceId;
    currentLink.href = '#source-' + currentLink.dataset.sourceJump;
    document.getElementById("keyFacts").innerHTML = state.event.keyFacts.map(function (fact) {
      return '<div class="fact-row"><span class="fact-key">' + escapeHtml(fact.label) + '</span><div><b>' + escapeHtml(fact.value) + '</b><small>' + escapeHtml(fact.detail) + '</small></div><a href="#source-' + escapeHtml(fact.sourceId) + '" data-source-jump="' + escapeHtml(fact.sourceId) + '" class="fact-source">原文 ↗</a></div>';
    }).join('');
    document.getElementById("selectedEventCard").querySelector(".status-pill").innerHTML = "<i></i>" + escapeHtml(statusText);
    document.getElementById("selectedEventCard").querySelector(".status-pill").className = "status-pill " + (isSimulated || !isSeedState ? "status-confirmed" : "status-review");
    document.getElementById("selectedEventCard").querySelector(".event-card-body p").textContent = state.event.explanation;
  }

  function renderWatchList() {
    var host = document.getElementById("watchList");
    host.innerHTML = state.watched ? '<div class="watch-row active"><span class="ticker-logo purple">东</span><span class="watch-name">东方甄选<small>01797.HK · 股权处置事件</small></span><span class="watch-price">★</span></div>' : '<div class="watch-empty">尚未关注事件<br>可在事件详情中添加关注</div>';
    document.getElementById("watchButton").classList.toggle("watching", state.watched);
    document.getElementById("watchButton").innerHTML = '<span class="watch-star">' + (state.watched ? "★" : "☆") + '</span><span>' + (state.watched ? "已关注" : "关注事件") + "</span>";
    document.getElementById("followStock").classList.toggle("followed", state.watched);
    document.getElementById("followStock").textContent = state.watched ? "✓ 已关注" : "＋ 关注";
  }

  function renderAll() {
    renderEventStatus();
    renderMetrics();
    renderWatchList();
    renderNotifications();
    setTab(state.activeTab);
  }

  function renderNotifications() {
    var host = noticePanel.querySelector(".notice-list");
    var empty = noticePanel.querySelector(".notice-empty");
    var unread = state.notifications.filter(function (item) { return !item.read; }).length;
    document.querySelector(".notification-button i").style.display = unread ? "block" : "none";
    if (!state.notifications.length) {
      host.innerHTML = "";
      empty.hidden = false;
      empty.textContent = "暂时没有状态变化通知。关注事件后，已核验材料触发的状态变化会显示在这里。";
      return;
    }
    host.innerHTML = state.notifications.slice().reverse().map(function (item) {
      var trigger = sourceById(item.sourceId);
      var sourceLink = trigger ? '<a class="source-link" href="#source-' + escapeHtml(trigger.id) + '" data-source-jump="' + escapeHtml(trigger.id) + '">查看触发材料 ↗</a>' : '';
      return '<div class="notice-item"><span class="notice-icon">↻</span><div><b>' + escapeHtml(item.title) + '</b><p>' + escapeHtml(item.body) + '</p><small>' + escapeHtml(item.time) + (item.simulated ? ' · 沙盒演示' : ' · 用户核对') + '</small>' + sourceLink + '</div></div>';
    }).join("");
    empty.hidden = false;
    empty.textContent = "通知只在关注的事件发生状态变化后生成，记录保存在本机。";
  }

  function toggleWatch() {
    state.watched = !state.watched;
    saveState();
    renderWatchList();
    toast(state.watched ? "已关注东方甄选事件；演示状态变化会保存在本地。" : "已取消事件关注。");
  }

  function showModal() {
    lastFocusedElement = document.activeElement;
    state.selectedScenario = "";
    document.querySelectorAll(".scenario-option").forEach(function (item) { item.classList.remove("selected"); });
    document.getElementById("applyScenario").disabled = true;
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    document.getElementById("modalClose").focus();
  }

  function closeModal() {
    modal.hidden = true;
    document.body.style.overflow = "";
    if (lastFocusedElement && lastFocusedElement.isConnected) lastFocusedElement.focus();
  }

  function showIntake() {
    lastFocusedElement = document.activeElement;
    intakeBackdrop.hidden = false;
    document.body.style.overflow = "hidden";
    checkAiHealth();
    document.getElementById("intakeTitleField").focus();
  }

  function closeIntake() {
    intakeBackdrop.hidden = true;
    document.body.style.overflow = "";
    if (lastFocusedElement && lastFocusedElement.isConnected) lastFocusedElement.focus();
  }

  function trapModalFocus(event, container) {
    if (event.key !== "Tab") return;
    var focusable = Array.prototype.slice.call(container.querySelectorAll(
      'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])'
    )).filter(function (element) { return element.offsetParent !== null; });
    if (!focusable.length) return;
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  async function checkAiHealth() {
    var status = document.getElementById("aiAdapterStatus");
    try {
      if (location.protocol === 'file:') throw new Error('static');
      var response = await timedFetch("/api/health", { cache: "no-store" }, 4000);
      if (!response.ok) throw new Error("static");
      var result = await response.json();
      modelAvailable = Boolean(result.modelConfigured);
      status.textContent = result.modelConfigured
        ? "AI服务可用 · " + result.model + " · 材料只发往服务端模型"
        : "模型密钥未配置 · 录入时使用本地规则演示";
      document.querySelector(".hint-dot").style.background = result.modelConfigured ? "#38aa82" : "#d6a047";
    } catch (error) {
      modelAvailable = false;
      status.textContent = "静态模式 · 使用本地规则演示，不向外部发送材料";
      document.querySelector(".hint-dot").style.background = "#d6a047";
    }
  }

  function sourceKindLabel(kind) {
    var labels = {
      "company-announcement": "公司公告",
      news: "新闻报道",
      research: "研报观点",
      interaction: "投资者互动",
      social: "社交媒体线索"
    };
    return labels[kind] || "公开材料";
  }

  function localAnalyze(input) { return window.EventEngine.analyze(input); }

  function makeImportedSource(input, analysis, modelUsed) {
    var time = currentTime();
    var safeUrl = window.EventEngine.safeUrl(input.url);
    return {
      id: "input-" + Date.now() + "-" + Math.floor(Math.random() * 10000),
      title: input.title.trim(),
      publisher: input.publisher.trim(),
      kind: input.sourceKind,
      kindLabel: sourceKindLabel(input.sourceKind),
      sourceAuthority: input.sourceKind === "company-announcement" ? "official" : input.sourceKind,
      classification: analysis.classification,
      authority: "提交者标注 · 原文尚待核对",
      confidence: analysis.match_confidence,
      eventDate: window.EventEngine.validDate(analysis.event_date) || window.EventEngine.validDate(input.eventDate) || "未记录",
      eventTime: "未披露",
      disclosedDate: window.EventEngine.validDate(analysis.disclosure_date) || window.EventEngine.validDate(input.disclosureDate) || "未披露",
      disclosedTime: "未披露",
      capturedAt: time,
      updatedAt: time,
      summary: analysis.summary || input.body.trim().slice(0, 240),
      excerpt: analysis.evidence_excerpt || input.body.trim().slice(0, 240),
      url: safeUrl,
      urlLabel: safeUrl ? "打开提交来源链接" : "未提供可访问来源",
      relation: analysis.relation || "unclear",
      suggestedStatus: analysis.status_change || "none",
      suggestedConclusion: analysis.status_summary || "",
      matchReason: analysis.event_match_reason || "",
      modelUsed: Boolean(modelUsed),
      unverifiedInput: true,
      needsReview: true,
      verified: false
    };
  }

  function makeClaims(source, analysis) {
    var claims = Array.isArray(analysis.claims) ? analysis.claims : [];
    if (!claims.length) {
      claims = [{
        kind: source.classification,
        text: source.summary,
        evidence_excerpt: source.excerpt
      }];
    }
    return claims.map(function (claim, index) {
      var kindMap = { fact: "事实", opinion: "观点", inference: "系统推断", rumor: "传闻" };
      return {
        kind: kindMap[claim.kind] || kindMap[source.classification] || "待核验说法",
        classification: claim.kind || source.classification,
        title: source.title + (claims.length > 1 ? " · 说法 " + (index + 1) : ""),
        text: claim.text || source.summary,
        basis: source.verified ? "提交者已核对来源；仍需按原文判断说法范围。" : "提交者文本，来源原文尚待核对。",
        evidence: claim.evidence_excerpt || source.excerpt,
        sourceId: source.id
      };
    });
  }

  function appendSource(source, analysis) {
    var previousStatus = state.event.status;
    state.event.sources.push(source);
    state.event.claims = state.event.claims.concat(makeClaims(source, analysis));
    state.event.updatedAt = source.updatedAt;
    state.event.history.push({
      date: source.updatedAt,
      label: "材料入链",
      status: previousStatus,
      detail: "候选材料已关联当前事件；状态暂不变化，等待人工核对来源。",
      sourceId: source.id
    });
    saveState();
    renderAll();
    setTab("timeline");
  }

  function localDuplicate(source) {
    return window.EventEngine.isDuplicate(source, state.event.sources.concat(state.unlinkedMaterials));
  }

  async function submitMaterial(event) {
    event.preventDefault();
    var input = {
      title: document.getElementById("intakeTitleField").value.trim(),
      publisher: document.getElementById("intakePublisher").value.trim(),
      sourceKind: document.getElementById("intakeKind").value,
      url: document.getElementById("intakeUrl").value.trim(),
      eventDate: document.getElementById("intakeEventDate").value,
      disclosureDate: document.getElementById("intakeDisclosureDate").value,
      body: document.getElementById("intakeBody").value.trim()
    };
    if (!input.title || !input.publisher || !input.body) {
      toast("请补齐标题、发布主体和材料内容。", "error");
      return;
    }
    var submitButton = document.getElementById("submitMaterial");
    var status = document.getElementById("aiAdapterStatus");
    submitButton.disabled = true;
    submitButton.textContent = "正在识别…";
    var analysis = null;
    var modelUsed = false;
    var modelRequestAttempted = false;
    try {
      if (!modelAvailable) throw new Error('local-mode');
      modelRequestAttempted = true;
      var response = await timedFetch("/api/analyze", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          title: input.title,
          publisher: input.publisher,
          sourceKind: input.sourceKind,
          url: input.url,
          eventDate: input.eventDate,
          disclosureDate: input.disclosureDate,
          body: input.body,
          currentEvent: {
            company: seed.company.name,
            code: seed.company.code,
            title: state.event.title,
            knownEntities: ["与辉同行", "董宇辉"],
            currentStatus: state.event.status
          }
        })
      });
      var result = await response.json();
      if (response.ok && result.analysis && typeof result.analysis.same_event === 'boolean' && Array.isArray(result.analysis.claims) && ['fact','opinion','inference','rumor'].includes(result.analysis.classification) && ['none','update','denial','correction','expiration'].includes(result.analysis.status_change)) {
        analysis = result.analysis;
        modelUsed = true;
      }
    } catch (error) {
      /* File-open and static hosting modes use the visible local-rule fallback. */
    }
    if (!analysis) {
      analysis = localAnalyze(input);
      status.textContent = modelRequestAttempted
        ? "模型未完成抽取 · 已回退本地规则；结果仍待人工核验"
        : "本地规则演示 · 结果待人工核验";
      document.querySelector(".hint-dot").style.background = "#d6a047";
    } else {
      status.textContent = "模型已完成结构化抽取 · 来源仍需人工核验";
      document.querySelector(".hint-dot").style.background = "#38aa82";
    }
    var source = makeImportedSource(input, analysis, modelUsed);
    if (localDuplicate(source)) {
      closeIntake();
      submitButton.disabled = false;
      submitButton.textContent = "识别并归档";
      toast("识别到相同标题或来源链接；重复材料没有再次入链。");
      return;
    }
    if (!analysis.same_event || analysis.match_confidence === "low") {
      state.unlinkedMaterials.push(Object.assign(source, { analysis: analysis }));
      state.event.updatedAt = currentTime();
      saveState();
      renderAll();
      toast("材料与当前事件匹配度较低，已放入待人工关联队列。");
    } else {
      appendSource(source, analysis);
      toast((modelUsed ? "AI" : "本地规则") + "已识别为同一候选事件；状态等待来源核验。");
    }
    document.getElementById("intakeForm").reset();
    closeIntake();
    submitButton.disabled = false;
    submitButton.textContent = "识别并归档";
  }

  function linkUnlinkedMaterial(id) {
    var index = state.unlinkedMaterials.findIndex(function (item) { return item.id === id; });
    if (index < 0) return;
    var source = state.unlinkedMaterials.splice(index, 1)[0];
    var analysis = source.analysis || {
      same_event: true,
      classification: source.classification,
      relation: source.relation,
      claims: [{ kind: source.classification, text: source.summary, evidence_excerpt: source.excerpt }]
    };
    appendSource(source, analysis);
    toast("材料已手动关联；请继续核对来源后再应用状态变化。");
  }

  function dismissUnlinkedMaterial(id) {
    state.unlinkedMaterials = state.unlinkedMaterials.filter(function (item) { return item.id !== id; });
    saveState();
    renderAll();
    toast("该材料已从待关联队列移除。");
  }

  function verifySource(id) {
    var source = sourceById(id);
    if (!source || !source.needsReview) return;
    source.verified = true;
    source.unverifiedInput = false;
    source.needsReview = false;
    source.authority = "用户已核对原文链接";
    source.reviewedAt = currentTime();
    source.updatedAt = source.reviewedAt;
    state.event.updatedAt = source.reviewedAt;
    var oldStatus = state.event.status;
    var decision = window.EventEngine.statusDecision(source, state.event);
    if (decision.change) {
      state.event.status = decision.status;
      state.event.conclusion = decision.conclusion;
      state.event.explanation = decision.reason + ' 请打开原文核对适用范围。';
      state.event.lastStatusDate = decision.date;
      state.event.currentSourceId = source.id;
    }
    state.event.claims.filter(function (claim) { return claim.sourceId === source.id; }).forEach(function (claim) {
      claim.basis = "用户已核对来源链接；内容判断仍需按原文范围理解。";
    });
    var statusChanged = oldStatus !== state.event.status;
    state.event.history.push({
      date: source.reviewedAt,
      label: statusChanged ? "来源核对 · 状态更新" : "来源核对",
      status: state.event.status,
      detail: statusChanged ? "状态由“" + oldStatus + "”更新为“" + state.event.status + "”；来源已核对。" : "来源已核对；材料没有改变当前事件状态。",
      sourceId: source.id
    });
    if (statusChanged && state.watched) {
      state.notifications.push({
        title: "关注事件状态已更新",
        body: oldStatus + " → " + state.event.status + "。触发材料：" + source.title,
        time: source.reviewedAt,
        sourceId: source.id,
        simulated: false,
        read: false
      });
    }
    saveState();
    renderAll();
    toast(statusChanged
      ? (state.watched ? "来源已核对；状态更新并生成关注通知。" : "来源已核对；状态已更新。关注此事件可接收后续提醒。")
      : "来源已核对；" + decision.reason);
  }

  function makeSandboxSource(scenario) {
    var time = currentTime();
    if (scenario === 'denial' || scenario === 'expiration') {
      var denial = scenario === 'denial';
      return { id: 'sandbox-' + scenario + '-' + Date.now(), title: denial ? '沙盒演示：官方否认追加收购传闻' : '沙盒演示：附条件事项有效期届满', publisher: '本地沙盒 · 虚构材料', kind: 'sandbox', kindLabel: denial ? '否认流程演示' : '过期流程演示', classification: 'simulated', authority: '模拟 · 不可作为投资证据', eventDate: '未确认', eventTime: '未知', disclosedDate: '沙盒演示', disclosedTime: '当前会话', capturedAt: time, updatedAt: time, summary: denial ? '仅用于演示：假设公司否认追加收购传闻，否认范围只针对该说法，不推翻已有股权交易事实。' : '仅用于演示：假设某附条件安排已超过有效期，系统追加过期版本并提示复核，不推断历史交易未发生。', excerpt: '本条为虚构测试文本，不代表东方甄选真实披露。', excerptType: 'sandbox-note', url: '#', urlLabel: '沙盒材料，无外部来源', relation: denial ? 'refutes' : 'updates', simulated: true };
    }
    if (scenario === "update") {
      return {
        id: "sandbox-update-" + Date.now(),
        title: "沙盒演示：补充官方交割进度材料",
        publisher: "本地沙盒 · 虚构材料",
        kind: "sandbox",
        kindLabel: "状态变化演示",
        classification: "simulated",
        authority: "模拟 · 不可作为投资证据",
        eventDate: "2024-07-25",
        eventTime: "未披露",
        disclosedDate: "沙盒演示",
        disclosedTime: "当前会话",
        capturedAt: time,
        updatedAt: time,
        summary: "仅用于演示：假设新增正式交割进展文件。此材料为虚构沙盒数据，不代表东方甄选真实后续披露。",
        excerpt: "演示状态变化：一旦真实、可核验的后续公告支持交割完成，系统会新增版本并把状态改为“已交割”。",
        excerptType: "sandbox-note",
        url: "#",
        urlLabel: "沙盒材料，无外部来源",
        relation: "updates",
        version: "模拟更新",
        simulated: true
      };
    }
    if (scenario === "correction") {
      return {
        id: "sandbox-correction-" + Date.now(),
        title: "沙盒演示：更正公告覆盖旧字段并保留历史",
        publisher: "本地沙盒 · 虚构材料",
        kind: "sandbox",
        kindLabel: "更正流程演示",
        classification: "simulated",
        authority: "模拟 · 不可作为投资证据",
        eventDate: "2024-07-25",
        eventTime: "未披露",
        disclosedDate: "沙盒演示",
        disclosedTime: "当前会话",
        capturedAt: time,
        updatedAt: time,
        summary: "仅用于演示：假设公司发布更正，系统追加新版本、标明被更正字段，并保留旧材料供审计。",
        excerpt: "更正不删除原公告；新结论会标注替代关系和适用时间。",
        excerptType: "sandbox-note",
        url: "#",
        urlLabel: "沙盒材料，无外部来源",
        relation: "corrects",
        version: "模拟更正",
        simulated: true
      };
    }
    return {
      id: "sandbox-rumor-" + Date.now(),
      title: "沙盒演示：未核实传闻进入待核验队列",
      publisher: "本地沙盒 · 虚构材料",
      kind: "sandbox",
      kindLabel: "待核验线索",
      classification: "rumor",
      authority: "弱来源 · 未核验",
      eventDate: "未确认",
      eventTime: "未知",
      disclosedDate: "沙盒演示",
      disclosedTime: "当前会话",
      capturedAt: time,
      updatedAt: time,
      summary: "仅用于演示：线索会被单独保存并提示补充来源，当前结论不因未经核实的信息改变。",
      excerpt: "本条为虚构测试文本，不代表真实市场传闻或东方甄选事件。",
      excerptType: "sandbox-note",
      url: "#",
      urlLabel: "沙盒材料，无外部来源",
      relation: "supports",
      version: "模拟线索",
      simulated: true
    };
  }

  function applyScenario() {
    if (!state.selectedScenario) return;
    var scenario = state.selectedScenario;
    var item = makeSandboxSource(scenario);
    var previousStatus = state.event.status;
    state.event.sources.push(item);
    state.event.updatedAt = item.updatedAt;
    if (scenario === "update") {
      state.event.status = "沙盒：交割已确认";
      state.event.conclusion = "沙盒演示：新增交割材料后，状态改为已确认";
      state.event.explanation = "此状态仅演示版本更新逻辑；虚构材料不会作为真实交易证据，也不会影响原始公开事件。";
      state.event.claims.push({
        kind: "沙盒推断",
        classification: "inference",
        title: "新材料触发状态更新",
        text: "只有在新公告可追溯且明确支持交割完成时，当前状态才可更新。此处的输入为虚构演示。",
        basis: "本地沙盒模拟材料，不是公开信息。",
        sourceId: item.id
      });
      state.event.history.push({ date: item.updatedAt, label: "模拟更新", status: state.event.status, detail: item.summary, sourceId: item.id, simulated: true });
      toast("沙盒材料已加入；状态变化被明确标为模拟内容。");
    } else if (scenario === "correction") {
      state.event.status = "沙盒：更正已应用";
      state.event.conclusion = "沙盒演示：更正已应用，旧版本仍可回看";
      state.event.explanation = "此状态仅演示更正链路；在真实材料中，系统会列出更正字段、新旧值与公告来源。";
      state.event.claims.push({
        kind: "沙盒更正",
        classification: "inference",
        title: "新版本替代了待核验字段",
        text: "更正材料追加为新版本，原始披露保留在版本记录中。演示数据不代表真实更正。",
        basis: "本地沙盒模拟材料，不是公开信息。",
        sourceId: item.id
      });
      state.event.history.push({ date: item.updatedAt, label: "模拟更正", status: state.event.status, detail: item.summary, sourceId: item.id, simulated: true });
      toast("更正版本已追加；初始公告和历史判断仍保留。");
    } else if (scenario === 'denial' || scenario === 'expiration') {
      state.event.status = scenario === 'denial' ? '沙盒：新增传闻已被否认' : '沙盒：附条件事项已过期';
      state.event.conclusion = scenario === 'denial' ? '沙盒演示：撤下被否认说法，保留已证实交易事实' : '沙盒演示：事项有效性已过期，历史事实保留';
      state.event.explanation = item.summary;
      state.event.claims.push({ kind: '沙盒说明', classification: 'inference', title: state.event.conclusion, text: item.summary, basis: '虚构沙盒材料，不是公开信息。', sourceId: item.id });
      state.event.history.push({ date: item.updatedAt, label: '模拟' + (scenario === 'denial' ? '否认' : '过期'), status: state.event.status, detail: item.summary, sourceId: item.id, simulated: true });
      toast('已追加沙盒版本；原始公开材料保留。');
    } else {

      state.event.claims.push({
        kind: "传闻",
        classification: "rumor",
        title: "演示传闻未改变当前结论",
        text: "此条为虚构演示文本，来源级别较弱；系统记录其进入待核验队列，不将其作为事实。",
        basis: "没有一手材料或可交叉印证来源。",
        sourceId: item.id
      });
      state.event.history.push({ date: item.updatedAt, label: "模拟线索", status: state.event.status, detail: "传闻入列，当前结论保持不变。", sourceId: item.id, simulated: true });
      toast("线索已放入待核验队列；当前事实结论保持不变。");
    }
    if (previousStatus !== state.event.status && state.watched) {
      state.notifications.push({
        title: "关注事件状态已变化",
        body: previousStatus + " → " + state.event.status + "。触发材料：" + item.title,
        time: item.updatedAt,
        sourceId: item.id,
        simulated: true,
        read: false
      });
    }
    closeModal();
    saveState();
    renderAll();
    if (scenario === "rumor") setTab("claims");
    else setTab("versions");
  }

  function resetDemo() {
    state.event = JSON.parse(JSON.stringify(seed.event));
    state.watched = false;
    state.unlinkedMaterials = [];
    state.notifications = [];
    state.activeTab = "timeline";
    state.activeFilter = 'all';
    document.querySelectorAll('.segment').forEach(function (button) { button.classList.toggle('active',button.dataset.filter==='all'); });
    document.getElementById('globalSearch').value = '';
    document.getElementById('selectedEventCard').classList.remove('hidden-item');
    try { localStorage.removeItem(storageKey); } catch (error) {}
    renderAll();
    toast("已恢复初始演示数据。");
  }

  function exportEvidence() {
    var lines = [
      "# 事证 · 投资事件证据摘要",
      "",
      "- 公司：" + seed.company.name + "（" + seed.company.code + "）",
      "- 事件：" + seed.event.title,
      "- 当前状态：" + state.event.status,
      "- 结论：" + state.event.conclusion,
      "- 状态说明：" + state.event.explanation,
      "- 资料整理时间：" + state.event.updatedAt + "（北京时间）",
      "",
      "## 关键事实"
    ];
    state.event.keyFacts.forEach(function (fact) {
      var source = sourceById(fact.sourceId);
      lines.push("- " + fact.label + "：" + fact.value + "；" + fact.detail + (source ? "；来源：" + source.title + "（" + source.url + "）" : ""));
    });
    lines.push("", "## 材料与时间");
    state.event.sources.forEach(function (source) {
      lines.push("- [" + classLabel(source) + "] " + source.title + "；事件时间：" + source.eventDate + " " + (source.eventTime || '') + "；披露时间：" + source.disclosedDate + " " + (source.disclosedTime || '') + "；采集时间：" + source.capturedAt + "；记录更新：" + source.updatedAt + "；来源：" + (source.url || "无外部来源（沙盒）"));
      lines.push("  " + source.summary);
    });
    lines.push("", "## 边界", "此演示采用人工整理的材料摘要，未接入 iFinD/扶摇实时接口。沙盒模拟材料为虚构内容，仅用于演示状态机。");
    var blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = "事件证据摘要-东方甄选.md";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1200);
    toast("证据摘要已导出为 Markdown 文件。");
  }

  function setView(view) {
    state.activeView = view;
    document.querySelectorAll(".nav-item").forEach(function (item) { item.classList.toggle("active", item.dataset.view === view); });
    var titles = {
      events: ["事件脉络", "跟进事件如何演化，让每个结论都能回到原始证据。"],
      watchlist: ["关注标的", "查看关注公司的事件进展与待核验线索。"],
      sources: ["来源资料库", "按来源类型查看材料，并核对证据的原始出处。"]
    };
    document.getElementById("pageTitle").textContent = titles[view][0];
    document.getElementById("crumbCurrent").textContent = titles[view][0];
    document.getElementById("pageSubtitle").textContent = titles[view][1];
    document.getElementById("listTitle").textContent = view === "sources" ? "材料样本" : (view === "watchlist" ? "关注公司事件" : "重点事件");
    if (view === "sources") setTab("timeline");
    else if (state.activeTab === "claims" && view !== "sources") setTab("timeline");
  }

  function bindEvents() {
    document.querySelectorAll(".nav-item").forEach(function (button) {
      button.addEventListener("click", function () { setView(button.dataset.view); });
    });
    document.querySelectorAll(".segment").forEach(function (button) {
      button.addEventListener("click", function () {
        document.querySelectorAll(".segment").forEach(function (item) { item.classList.remove("active"); });
        button.classList.add("active");
        state.activeFilter = button.dataset.filter;
        renderTimeline();
        var count = state.activeFilter === "watch"
          ? state.event.sources.filter(function (source) { return source.classification === "rumor" || source.needsReview; }).length
          : state.activeFilter === "official"
            ? state.event.sources.filter(function (source) { return (source.sourceAuthority === "official" || source.classification === "official") && !source.unverifiedInput; }).length
            : state.event.sources.length;
        document.getElementById("timelineHint").textContent = "按披露时间排序 · " + count + " 条材料";
      });
    });
    document.querySelectorAll(".detail-tab").forEach(function (button) {
      button.addEventListener("click", function () { setTab(button.dataset.tab); });
    });
    document.getElementById("watchButton").addEventListener("click", toggleWatch);
    document.getElementById("followStock").addEventListener("click", toggleWatch);
    document.getElementById("newMaterialButton").addEventListener("click", showModal);
    document.getElementById("importButton").addEventListener("click", showIntake);
    document.getElementById("importTextButton").addEventListener("click", showIntake);
    document.getElementById("intakeClose").addEventListener("click", closeIntake);
    document.getElementById("intakeBackdrop").addEventListener("click", function (event) {
      if (event.target === document.getElementById("intakeBackdrop")) closeIntake();
    });
    document.getElementById("intakeForm").addEventListener("submit", submitMaterial);
    document.getElementById("aiAdapterCheck").addEventListener("click", checkAiHealth);
    document.getElementById("addWatch").addEventListener("click", function () { if (!state.watched) toggleWatch(); else toast("当前案例已在关注列表中。"); });
    document.getElementById("modalClose").addEventListener("click", closeModal);
    modal.addEventListener("click", function (event) { if (event.target === modal) closeModal(); });
    document.querySelectorAll(".scenario-option").forEach(function (button) {
      button.addEventListener("click", function () {
        document.querySelectorAll(".scenario-option").forEach(function (item) { item.classList.remove("selected"); });
        button.classList.add("selected");
        state.selectedScenario = button.dataset.scenario;
        document.getElementById("applyScenario").disabled = false;
      });
    });
    document.getElementById("applyScenario").addEventListener("click", applyScenario);
    document.getElementById("exportButton").addEventListener("click", exportEvidence);
    document.getElementById("refreshButton").addEventListener("click", resetDemo);
    document.getElementById("notificationButton").addEventListener("click", function () {
      noticePanel.hidden = !noticePanel.hidden;
      if (!noticePanel.hidden) {
        state.notifications.forEach(function (item) { item.read = true; });
        saveState();
        renderNotifications();
      }
    });
    document.getElementById("noticeClose").addEventListener("click", function () { noticePanel.hidden = true; });
    document.getElementById("helpButton").addEventListener("click", function () {
      toast("先看来源时间线，再切换“说法与证据”或“版本记录”；紫色标识为公开材料，沙盒内容会单独标记。");
    });
    document.getElementById("weightHelp").addEventListener("click", function () {
      toast("原始4份材料来自同一发行人。权重考虑一手性、可追溯性、独立性与时效；份数不等于独立互证，也不是真实性概率。");
    });
    document.getElementById("showEvidenceButton").addEventListener("click", function () {
      setTab("claims");
      document.querySelector(".detail-card").scrollIntoView({ behavior: "smooth", block: "start" });
    });
    document.getElementById("timeFilter").addEventListener("click", function () {
      toast("时间线以披露时间排序；事件时间未知时明确保留“未披露”。");
    });
    document.getElementById("sortButton").addEventListener("click", function () {
      state.oldestFirst = !state.oldestFirst;
      this.innerHTML = (state.oldestFirst ? '披露正序' : '披露倒序') + ' <span>⇅</span>';
      setTab('timeline');
    });
    document.getElementById("globalSearch").addEventListener("input", function (event) {
      var query = event.target.value.trim().toLowerCase();
      var card = document.getElementById("selectedEventCard");
      var searchable = [seed.company.name, seed.company.code, state.event.title, "与辉同行", "股权交易"].concat(state.event.sources.map(function (source) { return source.title + ' ' + source.publisher; })).join(" ").toLowerCase();
      var found = !query || searchable.indexOf(query) !== -1;
      card.classList.toggle("hidden-item", !found);
      document.querySelector(".empty-event-card").classList.toggle("hidden-item", found);
      document.getElementById("resultCount").textContent = found ? "1" : "0";
      if (query && !found) document.getElementById("listTitle").textContent = "未找到匹配事件";
      else document.getElementById("listTitle").textContent = state.activeView === "sources" ? "材料样本" : "重点事件";
    });
    document.addEventListener("click", function (event) {
      var sourceAction = event.target.closest("[data-source-action]");
      var materialAction = event.target.closest("[data-material-action]");
      var tabLink = event.target.closest("[data-open-tab]");
      var sourceJump = event.target.closest('[data-source-jump]');
      if (sourceJump) {
        event.preventDefault();
        noticePanel.hidden = true;
        state.activeFilter = 'all';
        document.querySelectorAll('.segment').forEach(function (button) { button.classList.toggle('active', button.dataset.filter === 'all'); });
        setTab('timeline');
        var target = document.getElementById('source-' + sourceJump.dataset.sourceJump);
        if (target) { target.scrollIntoView({ behavior: 'smooth', block: 'center' }); target.classList.add('source-highlight'); window.setTimeout(function () { target.classList.remove('source-highlight'); }, 2500); }
      }
      if (sourceAction && sourceAction.dataset.sourceAction === "verify") {
        verifySource(sourceAction.dataset.sourceId);
      }
      if (materialAction && materialAction.dataset.materialAction === "attach") {
        linkUnlinkedMaterial(materialAction.dataset.materialId);
      } else if (materialAction && materialAction.dataset.materialAction === "dismiss") {
        dismissUnlinkedMaterial(materialAction.dataset.materialId);
      }
      if (tabLink) {
        event.preventDefault();
        setTab(tabLink.dataset.openTab);
      }
      if (!noticePanel.hidden && !event.target.closest("#noticePanel") && !event.target.closest("#notificationButton")) {
        noticePanel.hidden = true;
      }
    });
    document.addEventListener("keydown", function (event) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        document.getElementById("globalSearch").focus();
      }
      if (!modal.hidden) trapModalFocus(event, modal);
      if (!intakeBackdrop.hidden) trapModalFocus(event, intakeBackdrop);
      if (event.key === "Escape") {
        if (!intakeBackdrop.hidden) closeIntake();
        else if (!modal.hidden) closeModal();
        noticePanel.hidden = true;
      }
    });
  }

  bindEvents();
  renderAll();
}());
