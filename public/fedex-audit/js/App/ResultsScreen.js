/**
 * Mix chart, filters, table, pager.
 */
window.FedexApp = window.FedexApp || { queue: [] };
FedexApp.queue.push(function (app) {
  "use strict";

  function rowHaystack(item) {
    return [
      item.invoiceNumber,
      item.trackingId,
      app.extrasLabel(item),
      app.skuLabel(item),
      app.verdictLabel(app.getVerdict(item)),
      item.packType === "double" ? "double pair shift" : "single",
    ]
      .join(" ")
      .toLowerCase();
  }

  function filteredRows() {
    var needle = app.state.query.trim().toLowerCase();
    var filterMode = app.state.filterMode;
    return app.flaggedRows().filter(function (item) {
      var verdict = app.getVerdict(item);
      if (filterMode === "double") {
        if (item.packType !== "double") return false;
      } else if (filterMode === "single") {
        if (item.packType === "double") return false;
      } else if (filterMode !== "all" && verdict !== filterMode) {
        return false;
      }
      if (needle && rowHaystack(item).indexOf(needle) < 0) return false;
      return true;
    });
  }

  function sortValue(item, key) {
    if (key === "status") return app.VERDICT_RANK[app.getVerdict(item)] || 0;
    if (key === "recover") return item.disputeAmount || 0;
    if (key === "invoice") return item.invoiceNumber || "";
    if (key === "tracking") return item.trackingId || "";
    if (key === "extra") return app.extrasLabel(item);
    if (key === "sku") return app.skuLabel(item);
    return "";
  }

  function compareRows(a, b) {
    var sortDir = app.state.sortDir;
    var sortKey = app.state.sortKey;
    if (!sortDir || !sortKey) return 0;
    var av = sortValue(a, sortKey);
    var bv = sortValue(b, sortKey);
    var cmp =
      typeof av === "number" && typeof bv === "number"
        ? av - bv
        : String(av).localeCompare(String(bv), undefined, { numeric: true, sensitivity: "base" });
    return cmp * sortDir;
  }

  function pageSizeCount() {
    if (app.state.pageSizeMode === "all") return 100000;
    return Number(app.state.pageSizeMode) || 25;
  }

  app.applyFilter = function (mode) {
    app.state.filterMode = mode || "all";
    app.setSeg(app.els.filterSeg, "data-filter", app.state.filterMode);
    app.state.listPage = 1;
    app.renderTable();
  };

  function polar(cx, cy, r, angle) {
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  }

  function donutSlice(cx, cy, rIn, rOut, start, end) {
    var sweep = end - start;
    if (sweep <= 0.0008) return "";
    var large = sweep > Math.PI ? 1 : 0;
    var p0 = polar(cx, cy, rOut, start);
    var p1 = polar(cx, cy, rOut, end);
    var p2 = polar(cx, cy, rIn, end);
    var p3 = polar(cx, cy, rIn, start);
    return (
      "M" +
      p0[0].toFixed(3) +
      "," +
      p0[1].toFixed(3) +
      " A" +
      rOut +
      "," +
      rOut +
      " 0 " +
      large +
      " 1 " +
      p1[0].toFixed(3) +
      "," +
      p1[1].toFixed(3) +
      " L" +
      p2[0].toFixed(3) +
      "," +
      p2[1].toFixed(3) +
      " A" +
      rIn +
      "," +
      rIn +
      " 0 " +
      large +
      " 0 " +
      p3[0].toFixed(3) +
      "," +
      p3[1].toFixed(3) +
      " Z"
    );
  }

  function fullRing(cx, cy, rIn, rOut) {
    return (
      "M " +
      (cx + rOut) +
      "," +
      cy +
      " A " +
      rOut +
      "," +
      rOut +
      " 0 1 1 " +
      (cx - rOut) +
      "," +
      cy +
      " A " +
      rOut +
      "," +
      rOut +
      " 0 1 1 " +
      (cx + rOut) +
      "," +
      cy +
      " M " +
      (cx + rIn) +
      "," +
      cy +
      " A " +
      rIn +
      "," +
      rIn +
      " 0 1 0 " +
      (cx - rIn) +
      "," +
      cy +
      " A " +
      rIn +
      "," +
      rIn +
      " 0 1 0 " +
      (cx + rIn) +
      "," +
      cy +
      " Z"
    );
  }

  app.setMixHot = function (key) {
    var els = app.els;
    if (!els.mixRoot || !els.mixSlices) return;
    els.mixRoot.classList.toggle("is-hot", !!key);
    els.mixSlices.querySelectorAll("path").forEach(function (path) {
      path.classList.toggle("is-hot", !!key && path.getAttribute("data-filter") === key);
    });
    if (els.mixLegend) {
      els.mixLegend.querySelectorAll(".mix-item").forEach(function (item) {
        item.classList.toggle("is-hot", !!key && item.getAttribute("data-filter") === key);
      });
    }
  };

  function paintMixChart() {
    var els = app.els;
    var counts = app.state.current
      ? app.stageCounts(app.state.current)
      : { check: 0, valid: 0, skip: 0 };
    if (els.mixCheck) els.mixCheck.textContent = counts.check.toLocaleString();
    if (els.mixValid) els.mixValid.textContent = counts.valid.toLocaleString();
    if (els.mixSkip) els.mixSkip.textContent = counts.skip.toLocaleString();
    if (els.mixLegend) {
      els.mixLegend.querySelectorAll(".mix-item").forEach(function (item) {
        item.classList.toggle("is-on", item.getAttribute("data-filter") === app.state.filterMode);
      });
    }
    if (!els.mixSlices) return;
    var parts = [
      { key: "check", value: counts.check, fill: "url(#mix-check-g)" },
      { key: "valid", value: counts.valid, fill: "url(#mix-valid-g)" },
      { key: "skip", value: counts.skip, fill: "url(#mix-skip-g)" },
    ].filter(function (part) {
      return part.value > 0;
    });
    var total = parts.reduce(function (sum, part) {
      return sum + part.value;
    }, 0);
    var html = [];
    var TAU = Math.PI * 2;
    var start0 = -Math.PI / 2;
    var rOut = 48.2;
    var rIn = 32.6;
    var gap = parts.length > 1 ? 0.055 : 0;
    var cursor = start0;
    if (!total) {
      html.push('<circle cx="60" cy="60" r="40.5" fill="none" stroke="#ececf1" stroke-width="15.5" />');
    } else if (parts.length === 1) {
      html.push(
        '<path fill="' +
          parts[0].fill +
          '" fill-rule="evenodd" data-filter="' +
          parts[0].key +
          '" d="' +
          fullRing(60, 60, rIn, rOut) +
          '"></path>'
      );
    } else {
      parts.forEach(function (part) {
        var sweep = (part.value / total) * TAU - gap;
        if (sweep < 0.012) sweep = 0.012;
        var end = cursor + sweep;
        html.push(
          '<path fill="' +
            part.fill +
            '" data-filter="' +
            part.key +
            '" d="' +
            donutSlice(60, 60, rIn, rOut, cursor + gap / 2, end + gap / 2) +
            '"></path>'
        );
        cursor += (part.value / total) * TAU;
      });
    }
    els.mixSlices.innerHTML = html.join("");
    if (els.mixLabel) {
      els.mixLabel.textContent =
        counts.check.toLocaleString() +
        " to check, " +
        counts.valid.toLocaleString() +
        " valid, " +
        counts.skip.toLocaleString() +
        " not a dispute.";
    }
  }

  function paintSortHeaders() {
    document.querySelectorAll(".audit-table th[aria-sort]").forEach(function (th) {
      var btn = th.querySelector(".sort-btn");
      var key = btn && btn.getAttribute("data-sort");
      var on = app.state.sortUser && key === app.state.sortKey && app.state.sortDir;
      th.setAttribute(
        "aria-sort",
        on ? (app.state.sortDir > 0 ? "ascending" : "descending") : "none"
      );
    });
  }

  function mixStat(label, value, sub, title, extraClass) {
    return (
      '<div class="mix-stat' +
      (extraClass ? " " + extraClass : "") +
      '">' +
      '<p class="mix-stat-label">' +
      app.escapeHtml(label) +
      "</p>" +
      '<p class="mix-stat-value"' +
      (title ? ' title="' + app.escapeHtml(title) + '"' : "") +
      ">" +
      app.escapeHtml(value) +
      (sub ? "<small>" + app.escapeHtml(sub) + "</small>" : "") +
      "</p>" +
      "</div>"
    );
  }

  function paintMixStats(auditState) {
    var el = app.els.mixStats;
    if (!el) return;
    if (!auditState || !auditState.result) {
      el.innerHTML = "";
      return;
    }
    var summary = auditState.result.summary;
    var packages = summary.packageCount || 0;
    var rows = app.listedRows(auditState);
    var nDouble = rows.filter(function (item) {
      return item.packType === "double";
    }).length;
    var nSingle = rows.length - nDouble;
    var stand = summary.extrasStand || 0;
    var invoices = {};
    (auditState.result.shipments || []).forEach(function (item) {
      if (item.invoiceNumber) invoices[item.invoiceNumber] = true;
    });
    var invoiceIds = Object.keys(invoices);
    var invoiceLabel = invoiceIds.length === 1 ? "Invoice" : "Invoices";
    var invoiceValue =
      invoiceIds.length === 1
        ? invoiceIds[0]
        : invoiceIds.length
          ? invoiceIds.length.toLocaleString()
          : "—";
    var flaggedSub =
      rows.length === 0
        ? ""
        : nSingle.toLocaleString() +
          " single · " +
          nDouble.toLocaleString() +
          " double";
    var html = [
      mixStat(invoiceLabel, invoiceValue, "", invoiceIds.length === 1 ? invoiceIds[0] : ""),
      mixStat("Packages", packages.toLocaleString()),
      mixStat("Flagged", rows.length.toLocaleString(), flaggedSub),
      mixStat("Billed", app.money.format(summary.netCharge || 0)),
      mixStat("Recover", app.money.format(summary.disputeAmount || 0), "", "", "is-recover"),
    ];
    if (stand > 0) html.push(mixStat("Stand", stand.toLocaleString(), "extras still qualify"));
    el.innerHTML = html.join("");
    if (app.els.mixHeadCopy) {
      app.els.mixHeadCopy.textContent =
        rows.length.toLocaleString() +
        " flagged · " +
        app.money.format(summary.disputeAmount || 0) +
        " recover";
    }
  }

  app.render = function (auditState) {
    paintMixStats(auditState);
    paintMixChart();
    app.renderTable();
    app.els.results.classList.remove("hidden");
  };

  app.renderTable = function (options) {
    if (!app.state.current) return;
    var els = app.els;
    var state = app.state;
    options = options || {};
    if (options.resetPage) state.listPage = 1;
    var allFlagged = app.flaggedRows();
    var rows = filteredRows().slice().sort(compareRows);
    var size = pageSizeCount();
    var pageCount = Math.max(1, Math.ceil(rows.length / size));
    if (state.listPage > pageCount) state.listPage = pageCount;
    if (state.listPage < 1) state.listPage = 1;
    var start = rows.length ? (state.listPage - 1) * size : 0;
    var pageRows = rows.slice(start, start + size);

    if (els.sheetStatus) {
      if (state.query.trim()) {
        els.sheetStatus.hidden = false;
        els.sheetStatus.textContent =
          rows.length.toLocaleString() +
          " match" +
          (rows.length === 1 ? "" : "es") +
          " · " +
          allFlagged.length.toLocaleString() +
          " flagged";
      } else {
        els.sheetStatus.hidden = true;
        els.sheetStatus.textContent = "";
      }
    }

    paintMixChart();
    paintSortHeaders();

    if (!allFlagged.length) {
      els.listEl.innerHTML =
        '<tr><td colspan="5" class="flag-empty">No extras we can prove on this invoice.</td></tr>';
      els.pagerEl.hidden = true;
      return;
    }
    if (!rows.length) {
      els.listEl.innerHTML =
        '<tr><td colspan="5" class="flag-empty">Nothing in this filter.</td></tr>';
      els.pagerEl.hidden = true;
      return;
    }

    var html = "";
    pageRows.forEach(function (item) {
      var verdict = app.getVerdict(item);
      var id = app.rowId(item);
      var open = !!state.openRows[id];
      html +=
        '<tr class="ship-head' +
        (open ? " is-open" : "") +
        (verdict === "valid" ? " is-valid" : "") +
        (verdict === "skip" ? " is-skip" : "") +
        '" data-id="' +
        app.escapeHtml(id) +
        '" tabindex="0">' +
        "<td><span class=\"chip " +
        app.verdictChipClass(verdict) +
        '">' +
        app.escapeHtml(app.verdictLabel(verdict)) +
        "</span>" +
        (item.packType === "double"
          ? '<span class="chip chip-double">' +
            (item.packShifted ? "Double shift" : "Double") +
            "</span>"
          : "") +
        "</td>" +
        '<td class="num">' +
        app.money.format(item.disputeAmount || 0) +
        "</td>" +
        '<td class="mono">' +
        app.escapeHtml(item.trackingId || "—") +
        "</td>" +
        "<td>" +
        app.escapeHtml(app.extrasLabel(item) || "—") +
        "</td>" +
        "<td>" +
        app.escapeHtml(app.skuLabel(item) || "—") +
        "</td></tr>" +
        '<tr class="ship-detail"' +
        (open ? "" : " hidden") +
        ' data-detail="' +
        app.escapeHtml(id) +
        '"><td colspan="5">' +
        '<div class="flag-card-body">' +
        (item.invoiceNumber
          ? '<p class="flag-meta">Invoice ' + app.escapeHtml(item.invoiceNumber) + "</p>"
          : "") +
        app.validateBlocksHtml(item) +
        '<div class="verdict-bar" role="group" aria-label="Mark this dispute">' +
        '<button type="button" class="verdict-btn' +
        (verdict === "check" ? " is-on" : "") +
        '" data-id="' +
        app.escapeHtml(id) +
        '" data-verdict="check">To check</button>' +
        '<button type="button" class="verdict-btn verdict-valid' +
        (verdict === "valid" ? " is-on" : "") +
        '" data-id="' +
        app.escapeHtml(id) +
        '" data-verdict="valid">Valid dispute</button>' +
        '<button type="button" class="verdict-btn' +
        (verdict === "skip" ? " is-on" : "") +
        '" data-id="' +
        app.escapeHtml(id) +
        '" data-verdict="skip">Not a dispute</button>' +
        "</div></div></td></tr>";
    });
    els.listEl.innerHTML = html;
    els.pagerEl.hidden = !rows.length;
    els.pageStatus.textContent =
      "Page " + state.listPage.toLocaleString() + " of " + pageCount.toLocaleString();
    els.pagePrev.disabled = state.listPage <= 1;
    els.pageNext.disabled = state.listPage >= pageCount;
  };

  app.playResultsEnter = function () {
    var els = app.els;
    els.results.classList.remove("is-entering");
    els.listEl.classList.remove("is-leaving");
    void els.results.offsetWidth;
    els.results.classList.add("is-entering");
    els.listEl.classList.add("is-entering");
    window.setTimeout(function () {
      els.results.classList.remove("is-entering");
      els.listEl.classList.remove("is-entering");
    }, 900);
  };
});
