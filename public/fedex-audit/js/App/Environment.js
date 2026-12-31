/**
 * Session state, DOM handles, row identity.
 */
window.FedexApp = window.FedexApp || { queue: [] };
FedexApp.queue.push(function (app) {
  "use strict";

  // MARK: - DOM

  app.els = {
    drop: document.getElementById("drop"),
    fileInput: document.getElementById("file-input"),
    browse: document.getElementById("browse"),
    headerUpload: document.getElementById("header-upload"),
    mathFace: document.getElementById("math-face"),
    mixRoot: document.getElementById("totals"),
    mixSlices: document.getElementById("mix-slices"),
    mixLegend: document.getElementById("mix-legend"),
    mixLabel: document.getElementById("mix-label"),
    mixCheck: document.getElementById("mix-check"),
    mixValid: document.getElementById("mix-valid"),
    mixSkip: document.getElementById("mix-skip"),
    mixToggle: document.getElementById("mix-toggle"),
    mixHeadCopy: document.getElementById("mix-head-copy"),
    statusEl: document.getElementById("status"),
    errorEl: document.getElementById("error"),
    results: document.getElementById("results"),
    listEl: document.getElementById("rows"),
    pagerEl: document.getElementById("pager"),
    pageStatus: document.getElementById("page-status"),
    pagePrev: document.getElementById("page-prev"),
    pageNext: document.getElementById("page-next"),
    pageSizeSeg: document.getElementById("page-size-seg"),
    downloadBtn: document.getElementById("download"),
    searchEl: document.getElementById("search"),
    filterSeg: document.getElementById("filter-seg"),
    sheetStatus: document.getElementById("sheet-status"),
    loaderEl: document.getElementById("loader"),
    loaderText: document.getElementById("loader-text"),
    mixStats: document.getElementById("mix-stats"),
  };

  // MARK: - Session

  app.state = {
    current: null,
    catalogIndex: null,
    verdicts: {},
    listPage: 1,
    pageSizeMode: "25",
    filterMode: "all",
    query: "",
    sortKey: "recover",
    sortDir: -1,
    sortUser: false, // false = default recover desc, no arrow on the headers
    openRows: {},
    busy: false,
    mixCollapsed: false,
  };

  try {
    app.state.mixCollapsed = localStorage.getItem("fedex-mix-collapsed") === "1";
  } catch (error) {}

  app.VERDICT_RANK = { check: 0, valid: 1, skip: 2 };

  app.money = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  });

  app.escapeHtml = function (value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  };

  app.wait = function (ms) {
    return new Promise(function (resolve) {
      window.setTimeout(resolve, ms);
    });
  };

  app.rowId = function (item) {
    return window.FedexWorkbook.rowId(item);
  };

  app.getVerdict = function (item) {
    return app.state.verdicts[app.rowId(item)] || "check";
  };

  app.setVerdict = function (id, value) {
    if (value === "check") delete app.state.verdicts[id];
    else app.state.verdicts[id] = value;
  };

  app.listedRows = function (auditState) {
    if (!auditState || !auditState.result) return [];
    return auditState.result.shipments.filter(window.FedexAudit.listed);
  };

  app.flaggedRows = function () {
    return app.listedRows(app.state.current);
  };

  app.stageCounts = function (auditState) {
    var counts = { check: 0, valid: 0, skip: 0, validAmount: 0, checkAmount: 0 };
    app.listedRows(auditState).forEach(function (item) {
      var verdict = app.getVerdict(item);
      counts[verdict] += 1;
      if (verdict === "valid") counts.validAmount += item.disputeAmount || 0;
      if (verdict === "check") counts.checkAmount += item.disputeAmount || 0;
    });
    return counts;
  };

  app.verdictLabel = function (verdict) {
    if (verdict === "valid") return "Valid";
    if (verdict === "skip") return "Not a dispute";
    return "To check";
  };

  app.verdictChipClass = function (verdict) {
    if (verdict === "valid") return "chip-ok";
    if (verdict === "skip") return "chip-muted";
    return "chip-warn";
  };

  app.extraFilingLabel = function (id) {
    if (id === "catalog_weight") return "Additional Handling-Weight";
    if (id === "catalog_oversize") return "Oversize";
    return "Additional Handling-Dimension";
  };

  app.extrasLabel = function (item) {
    var seen = {};
    return (item.flags || [])
      .map(function (flag) {
        return app.extraFilingLabel(flag.id);
      })
      .filter(function (label) {
        if (!label || seen[label]) return false;
        seen[label] = true;
        return true;
      })
      .join(", ");
  };

  app.skuLabel = function (item) {
    var row = item.catalogRow;
    if (!row) return "";
    return [row.seller, row.itemId].filter(Boolean).join(" ");
  };

  app.setSeg = function (rootEl, attr, value) {
    if (!rootEl) return;
    rootEl.querySelectorAll(".seg-btn").forEach(function (btn) {
      btn.classList.toggle("is-on", btn.getAttribute(attr) === String(value));
    });
  };

  app.setStatus = function (text) {
    var el = app.els.statusEl;
    el.textContent = text || "";
    el.hidden = !text;
  };

  app.setError = function (text) {
    var el = app.els.errorEl;
    if (!text) {
      el.classList.add("hidden");
      el.textContent = "";
      return;
    }
    el.classList.remove("hidden");
    el.textContent = text;
  };

  app.syncMixCollapsed = function () {
    var collapsed = !!app.state.mixCollapsed;
    app.els.drop.classList.toggle("is-mix-collapsed", collapsed);
    if (!app.els.mixToggle) return;
    app.els.mixToggle.setAttribute("aria-expanded", collapsed ? "false" : "true");
    app.els.mixToggle.setAttribute("aria-label", collapsed ? "Show summary" : "Hide summary");
  };

  app.toggleMixCollapsed = function () {
    app.state.mixCollapsed = !app.state.mixCollapsed;
    try {
      localStorage.setItem("fedex-mix-collapsed", app.state.mixCollapsed ? "1" : "0");
    } catch (error) {}
    app.syncMixCollapsed();
  };

  app.closeAudit = function () {
    var els = app.els;
    var state = app.state;
    state.current = null;
    state.verdicts = {};
    state.filterMode = "all";
    state.query = "";
    state.sortKey = "recover";
    state.sortDir = -1;
    state.sortUser = false;
    state.openRows = {};
    state.listPage = 1;
    state.pageSizeMode = "25";
    els.fileInput.value = "";
    if (els.searchEl) els.searchEl.value = "";
    app.setSeg(els.filterSeg, "data-filter", "all");
    app.setSeg(els.pageSizeSeg, "data-size", "25");
    app.hideLoader("drop");
    els.results.classList.add("hidden");
    els.results.classList.remove("is-entering");
    if (els.listEl) els.listEl.innerHTML = "";
    if (els.mixStats) els.mixStats.innerHTML = "";
    app.setStatus("");
    if (window.FedexHost && window.FedexHost.tellParent) {
      window.FedexHost.tellParent({ type: "audit-open", open: false });
    }
  };
});
