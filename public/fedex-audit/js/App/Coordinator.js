/**
 * Events and boot.
 */
window.FedexApp = window.FedexApp || { queue: [] };
FedexApp.queue.push(function (app) {
  "use strict";

  var els = app.els;
  var state = app.state;
  var cardPointer = null;

  // MARK: - Drop

  els.drop.addEventListener(
    "dragover",
    function (event) {
      event.preventDefault();
      if (state.busy || els.drop.classList.contains("is-loading") || els.drop.classList.contains("is-results")) {
        return;
      }
      els.drop.classList.add("is-hot");
    },
    true
  );
  els.drop.addEventListener("dragleave", function () {
    els.drop.classList.remove("is-hot");
  });
  els.drop.addEventListener(
    "drop",
    function (event) {
      event.preventDefault();
      els.drop.classList.remove("is-hot");
      app.handleFiles(app.filesFromEvent(event));
    },
    true
  );
  els.browse.addEventListener("click", function (event) {
    event.preventDefault();
    event.stopPropagation();
    app.openPicker();
  });
  els.fileInput.addEventListener("change", function () {
    app.handleFiles(app.filesFromEvent({}));
    els.fileInput.value = "";
  });

  // MARK: - Table chrome

  els.pagePrev.addEventListener("click", function () {
    if (state.listPage <= 1) return;
    state.listPage -= 1;
    app.renderTable();
  });
  els.pageNext.addEventListener("click", function () {
    state.listPage += 1;
    app.renderTable();
  });
  if (els.pageSizeSeg) {
    els.pageSizeSeg.addEventListener("click", function (event) {
      var btn = event.target.closest("[data-size]");
      if (!btn) return;
      state.pageSizeMode = btn.getAttribute("data-size") || "25";
      app.setSeg(els.pageSizeSeg, "data-size", state.pageSizeMode);
      app.renderTable({ resetPage: true });
    });
  }
  if (els.filterSeg) {
    els.filterSeg.addEventListener("click", function (event) {
      var btn = event.target.closest("[data-filter]");
      if (!btn) return;
      app.applyFilter(btn.getAttribute("data-filter") || "all");
    });
  }
  if (els.searchEl) {
    els.searchEl.addEventListener("input", function () {
      state.query = els.searchEl.value || "";
      app.renderTable({ resetPage: true });
    });
  }
  function firstSortDir(key) {
    return key === "recover" ? -1 : 1;
  }

  // Column click: first direction, opposite, then back to default recover high-to-low.
  document.querySelectorAll(".audit-table .sort-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var key = btn.getAttribute("data-sort");
      if (state.sortUser && state.sortKey === key) {
        if (state.sortDir === firstSortDir(key)) {
          state.sortDir = -firstSortDir(key);
        } else {
          state.sortKey = "recover";
          state.sortDir = -1;
          state.sortUser = false;
        }
      } else {
        state.sortKey = key;
        state.sortDir = firstSortDir(key);
        state.sortUser = true;
      }
      app.renderTable({ resetPage: true });
    });
  });

  if (els.mixToggle) {
    els.mixToggle.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      app.toggleMixCollapsed();
    });
  }
  app.syncMixCollapsed();

  if (els.mixLegend) {
    els.mixLegend.addEventListener("click", function (event) {
      var btn = event.target.closest("[data-filter]");
      if (!btn) return;
      app.applyFilter(btn.getAttribute("data-filter"));
    });
    els.mixLegend.addEventListener("mouseover", function (event) {
      var btn = event.target.closest("[data-filter]");
      if (btn) app.setMixHot(btn.getAttribute("data-filter"));
    });
    els.mixLegend.addEventListener("mouseout", function () {
      app.setMixHot("");
    });
  }
  if (els.mixSlices) {
    els.mixSlices.addEventListener("click", function (event) {
      var path = event.target.closest("[data-filter]");
      if (!path) return;
      app.applyFilter(path.getAttribute("data-filter"));
    });
    els.mixSlices.addEventListener("mouseover", function (event) {
      var path = event.target.closest("[data-filter]");
      if (path) app.setMixHot(path.getAttribute("data-filter"));
    });
    els.mixSlices.addEventListener("mouseout", function () {
      app.setMixHot("");
    });
  }

  if (els.downloadBtn) {
    els.downloadBtn.addEventListener("click", function () {
      if (!state.current || !window.FedexWorkbook) return;
      window.FedexWorkbook.downloadWorkbook(state.current.result, {
        created: state.current.created,
        files: state.current.files,
        verdicts: state.verdicts,
      });
    });
  }
  if (els.headerUpload) {
    els.headerUpload.addEventListener("click", function () {
      app.closeAudit();
    });
  }

  // MARK: - Row open / mark

  els.listEl.addEventListener("pointerdown", function (event) {
    cardPointer = { x: event.clientX, y: event.clientY };
  });
  els.listEl.addEventListener("click", function (event) {
    var mark = event.target.closest("[data-verdict]");
    if (mark && els.listEl.contains(mark)) {
      event.preventDefault();
      event.stopPropagation();
      app.setVerdict(mark.getAttribute("data-id"), mark.getAttribute("data-verdict"));
      app.renderTable();
      return;
    }
    if (event.target.closest(".proof-fbo")) {
      if (event.target.classList.contains("proof-fbo-value")) event.target.select();
      return;
    }
    var head = event.target.closest("tr.ship-head");
    if (!head || !els.listEl.contains(head)) return;
    if (
      cardPointer &&
      (Math.abs(event.clientX - cardPointer.x) > 8 ||
        Math.abs(event.clientY - cardPointer.y) > 8)
    ) {
      cardPointer = null;
      return;
    }
    cardPointer = null;
    var id = head.getAttribute("data-id");
    state.openRows[id] = !state.openRows[id];
    var detail = Array.prototype.find.call(els.listEl.querySelectorAll("tr.ship-detail"), function (row) {
      return row.getAttribute("data-detail") === id;
    });
    head.classList.toggle("is-open", !!state.openRows[id]);
    if (detail) detail.hidden = !state.openRows[id];
  });
  els.listEl.addEventListener("focusin", function (event) {
    if (event.target.classList.contains("proof-fbo-value")) event.target.select();
  });
  els.listEl.addEventListener("keydown", function (event) {
    if (event.key !== "Enter" && event.key !== " ") return;
    var head = event.target.closest("tr.ship-head");
    if (!head || !els.listEl.contains(head)) return;
    event.preventDefault();
    head.click();
  });

  // MARK: - Dialogs + catalog

  app.bindDialog("exceptions-open", "exceptions-close", "exceptions-dialog");
  app.bindFileGuide();

  window.FedexHost.loadCatalog().then(function (loaded) {
    if (!loaded) return;
    state.catalogIndex = loaded.index;
    if (loaded.error) app.setError(loaded.error);
  });
});

// MARK: - Start

(function () {
  "use strict";
  window.FedexHost.bootTheme();
  var app = {};
  (window.FedexApp.queue || []).forEach(function (run) {
    run(app);
  });
})();
