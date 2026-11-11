(function () {
  "use strict";

  var SHELL_THEMES = { pipboy: true, amber: true, dracula: true, jmk: true };

  function applyIeTheme(theme, appearance) {
    var html = document.documentElement;
    var mode = theme === "dark" ? "dark" : "light";
    var shell = SHELL_THEMES[appearance] ? appearance : "";
    html.classList.remove("dark", "light", "pipboy", "amber", "dracula", "jmk");
    html.classList.add(mode);
    if (shell) html.classList.add(shell);
    html.setAttribute("data-theme", mode);
    if (shell) html.setAttribute("data-shell", shell);
    else html.removeAttribute("data-shell");
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      var bg = getComputedStyle(html).getPropertyValue("--bg").trim() || "#f2f2f7";
      meta.setAttribute("content", bg);
    }
  }

  function readStoredTheme() {
    var theme = "light";
    var appearance = "modern";
    try {
      if (localStorage.getItem("theme-v2") === "dark") theme = "dark";
      appearance = localStorage.getItem("appearance") || "modern";
    } catch (error) {}
    return { theme: theme, appearance: appearance };
  }

  function syncThemeFromParent() {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage(
        { source: "fedex-audit", type: "theme-request" },
        window.location.origin
      );
    }
  }

  (function bootTheme() {
    var stored = readStoredTheme();
    applyIeTheme(stored.theme, stored.appearance);
    window.addEventListener("message", function (event) {
      if (event.origin !== window.location.origin) return;
      var data = event.data;
      if (!data || data.source !== "iecentral" || data.type !== "theme") return;
      applyIeTheme(data.theme, data.appearance);
    });
    syncThemeFromParent();
  })();

  var drop = document.getElementById("drop");
  var fileInput = document.getElementById("file-input");
  var browse = document.getElementById("browse");
  var headerUpload = document.getElementById("header-upload");
  var mathFace = document.getElementById("math-face");
  var mixRoot = document.getElementById("totals");
  var mixSlices = document.getElementById("mix-slices");
  var mixLegend = document.getElementById("mix-legend");
  var mixLabel = document.getElementById("mix-label");
  var mixCheck = document.getElementById("mix-check");
  var mixValid = document.getElementById("mix-valid");
  var mixSkip = document.getElementById("mix-skip");
  var statusEl = document.getElementById("status");
  var errorEl = document.getElementById("error");
  var results = document.getElementById("results");
  var listEl = document.getElementById("rows");
  var pagerEl = document.getElementById("pager");
  var pageStatus = document.getElementById("page-status");
  var pagePrev = document.getElementById("page-prev");
  var pageNext = document.getElementById("page-next");
  var pageSizeSeg = document.getElementById("page-size-seg");
  var downloadBtn = document.getElementById("download");
  var searchEl = document.getElementById("search");
  var filterSeg = document.getElementById("filter-seg");
  var sheetStatus = document.getElementById("sheet-status");
  var LEGACY_VERDICT_KEY = "fedex-audit-verdicts";
  var verdicts = {};

  var current = null;
  var catalogIndex = null;
  var listPage = 1;
  var pageSizeMode = "25";
  var filterMode = "all";
  var query = "";
  var sortKey = "recover";
  var sortDir = -1;
  var openRows = {};
  var listAnimTimer = 0;
  var money = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  });

  var loaderEl = document.getElementById("loader");
  var loaderText = document.getElementById("loader-text");
  var busy = false;
  var VERDICT_RANK = { check: 0, valid: 1, skip: 2 };

  function loadLegacyVerdicts() {
    try {
      return JSON.parse(localStorage.getItem(LEGACY_VERDICT_KEY) || "{}") || {};
    } catch (error) {
      return {};
    }
  }

  function rowId(item) {
    return window.FedexExcel.rowId(item);
  }

  function getVerdict(item) {
    return verdicts[rowId(item)] || "check";
  }

  function setVerdict(id, value) {
    if (value === "check") delete verdicts[id];
    else verdicts[id] = value;
  }

  async function closeAudit() {
    current = null;
    verdicts = {};
    filterMode = "all";
    query = "";
    sortKey = "recover";
    sortDir = -1;
    openRows = {};
    listPage = 1;
    pageSizeMode = "25";
    fileInput.value = "";
    if (searchEl) searchEl.value = "";
    setSeg(filterSeg, "data-filter", "all");
    setSeg(pageSizeSeg, "data-size", "25");
    hideLoader("drop");
    results.classList.add("hidden");
    results.classList.remove("is-entering");
    if (listEl) listEl.innerHTML = "";
    setStatus("");
  }

  function applyLegacyVerdicts(shipments) {
    var legacy = loadLegacyVerdicts();
    var ids = {};
    (shipments || []).forEach(function (item) {
      ids[rowId(item)] = true;
    });
    Object.keys(legacy).forEach(function (id) {
      if (ids[id] && !verdicts[id] && legacy[id]) verdicts[id] = legacy[id];
    });
  }

  function readWorkbook(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () {
        reject(new Error("Could not read " + (file.name || "upload")));
      };
      reader.onload = function () {
        try {
          resolve(window.XLSX.read(reader.result, { type: "array" }));
        } catch (error) {
          reject(error);
        }
      };
      reader.readAsArrayBuffer(file);
    });
  }

  async function loadUpload(file) {
    var name = file.name || "upload";
    var lower = name.toLowerCase();
    if (/\.xlsx?$/.test(lower)) {
      var workbook = await readWorkbook(file);
      if (window.FedexExcel.isFilingWorkbook && window.FedexExcel.isFilingWorkbook(workbook)) {
        throw new Error(
          "That Excel is a filing export from an older version of this tool. Drop a FedEx Billing CSV instead."
        );
      }
      return {
        kind: "invoice",
        shipments: window.FedexParse.parseWorkbook(workbook, name),
        files: [name],
      };
    }
    return {
      kind: "invoice",
      shipments: await window.FedexParse.readFile(file),
      files: [name],
    };
  }

  function verdictLabel(verdict) {
    if (verdict === "valid") return "Valid";
    if (verdict === "skip") return "Not a dispute";
    return "To check";
  }

  function verdictChipClass(verdict) {
    if (verdict === "valid") return "chip-ok";
    if (verdict === "skip") return "chip-muted";
    return "chip-warn";
  }

  function metaHtml(label, value, extra) {
    return (
      "<div><dt>" +
      escapeHtml(label) +
      "</dt><dd>" +
      escapeHtml(value || "—") +
      (extra || "") +
      "</dd></div>"
    );
  }

  function chargeFocus(description, flagIds) {
    var text = String(description || "");
    if (flagIds.indexOf("catalog_oversize") >= 0 && /oversize/i.test(text)) return true;
    if (flagIds.indexOf("catalog_weight") >= 0 && /handling-weight|ahs - weight|ahs-weight/i.test(text)) {
      return true;
    }
    if (
      (flagIds.indexOf("catalog_dimension") >= 0 ||
        flagIds.indexOf("catalog_double") >= 0 ||
        flagIds.indexOf("catalog_double_shift") >= 0) &&
      /handling-dimension|ahs - dimensions|ahs-dimensions|oversize/i.test(text)
    ) {
      return true;
    }
    return false;
  }

  function chargeListHtml(item) {
    var charges = item.charges || [];
    var flagIds = item.flagIds || [];
    if (!charges.length) return "<p class=\"charge-empty\">No charge lines on this row.</p>";
    return (
      '<ul class="charge-list">' +
      charges
        .map(function (charge) {
          return (
            '<li class="' +
            (chargeFocus(charge.description, flagIds) ? "is-focus" : "") +
            '"><span>' +
            escapeHtml(charge.description) +
            "</span><span>" +
            money.format(charge.amount || 0) +
            "</span></li>"
          );
        })
        .join("") +
      "</ul>"
    );
  }

  function factRowsHtml(rows) {
    return (
      '<dl class="validate-facts">' +
      rows
        .filter(function (row) {
          return row && row[1] != null && row[1] !== "";
        })
        .map(function (row) {
          return (
            "<div><dt>" +
            escapeHtml(row[0]) +
            "</dt><dd>" +
            escapeHtml(String(row[1])) +
            "</dd></div>"
          );
        })
        .join("") +
      "</dl>"
    );
  }

  function proofCell(value, unit) {
    if (value == null || value === "") return "—";
    return String(value) + " " + unit;
  }

  function fedexListedWeight(fedex, item) {
    function pick(obj) {
      if (!obj) return null;
      if (obj.actualWeight != null && obj.actualWeight !== "") return obj.actualWeight;
      if (obj.ratedWeight != null && obj.ratedWeight !== "") return obj.ratedWeight;
      return null;
    }
    var fromCompare = pick(fedex);
    if (fromCompare != null) return fromCompare;
    return pick(item);
  }

  function extraFilingLabel(id) {
    if (id === "catalog_weight") return "Additional Handling-Weight";
    if (id === "catalog_oversize") return "Oversize";
    return "Additional Handling-Dimension";
  }

  function packedCarton(ours) {
    if (!ours || ours.length == null || ours.width == null || ours.height == null) {
      return "";
    }
    return ours.length + " × " + ours.width + " × " + ours.height;
  }

  function fboValuesToFile(flag, ours) {
    if (flag.id === "catalog_weight") {
      return ours.weight == null || ours.weight === "" ? "" : String(ours.weight);
    }
    return packedCarton(ours);
  }

  function fboNotesToPaste(flag, ours) {
    var extra = extraFilingLabel(flag.id);
    if (flag.id === "catalog_weight") {
      if (ours.weight == null || ours.weight === "") return "";
      return (
        "Catalog weight" +
        (ours.pair ? " (double, 2 tires)" : "") +
        " is " +
        ours.weight +
        " lb. " +
        extra +
        " applies only when actual scale weight is over 50 lb. Please remove the " +
        extra +
        " extra."
      );
    }
    var carton = packedCarton(ours);
    if (!carton) return "";
    var pack = ours.pair ? " (double, 2 tires)" : "";
    var extraName =
      flag.id === "catalog_oversize" ? "Oversize" : extra;
    if (ours.shifted) {
      return (
        "Catalog packed carton" +
        pack +
        " is " +
        carton +
        " in. Please rerate from this original packed pair and remove the " +
        extraName +
        " extra."
      );
    }
    if (ours.pair) {
      return (
        "Catalog packed carton" +
        pack +
        " is " +
        carton +
        " in. Please remove the " +
        extraName +
        " extra."
      );
    }
    if (flag.id === "catalog_oversize") {
      return (
        "Catalog packed carton is " +
        carton +
        " in. That carton does not meet Oversize (over 96 in longest side, 130 in length + girth, 17,280 in³, or 110 lb). Please remove the Oversize extra."
      );
    }
    return (
      "Catalog packed carton is " +
      carton +
      " in. That carton does not meet Additional Handling-Dimension (over 48 in longest side, 30 in second-longest, 105 in length + girth, or 10,368 in³). Please remove the Additional Handling-Dimension extra."
    );
  }

  function fboField(label, value) {
    if (value == null || value === "") return "";
    return (
      '<label class="proof-fbo-line"><span class="proof-fbo-label">' +
      escapeHtml(label) +
      '</span><input class="proof-fbo-value" type="text" readonly value="' +
      escapeHtml(String(value)) +
      '" /></label>'
    );
  }

  function fboNotesField(value) {
    if (!value) return "";
    return (
      '<label class="proof-fbo-line"><span class="proof-fbo-label">Notes to paste</span>' +
      '<textarea class="proof-fbo-value proof-fbo-notes" readonly rows="3">' +
      escapeHtml(value) +
      "</textarea></label>"
    );
  }

  function fboCopyHtml(flag, ours) {
    var type = extraFilingLabel(flag.id);
    var values = fboValuesToFile(flag, ours);
    var notes = fboNotesToPaste(flag, ours);
    var lines = fboField("Dispute type", type) + fboField("Values to file", values) + fboNotesField(notes);
    if (!lines) return "";
    return '<div class="proof-fbo">' + lines + "</div>";
  }

  function catalogProofHtml(flag, item) {
    var id = flag.id;
    var ours = (flag.compare && flag.compare.ours) || {};
    var fedex = (flag.compare && flag.compare.fedex) || {};
    var extraName = extraFilingLabel(id);
    var pairNote = ours.shifted
      ? "Packed as a double (2 tires). Billed size is bigger than catalog pair. Possible tire shift. "
      : ours.pair
        ? "Packed as a double (2 tires). Catalog height and weight are × 2. "
        : "";
    var rule =
      id === "catalog_weight"
        ? "Rule: Additional Handling-Weight applies only over 50 lb actual scale weight."
        : id === "catalog_oversize"
          ? "Rule: Oversize applies over 96 in longest side, 130 in length + girth, 17,280 in³, or 110 lb."
          : "Rule: Additional Handling-Dimension applies over 48 in longest side, 30 in second-longest, 105 in length + girth, or 10,368 in³.";
    rule = pairNote + rule;
    var rows = [
      ["Weight (lb)", proofCell(fedexListedWeight(fedex, item), "lb"), proofCell(ours.weight, "lb")],
      ["Length (in)", proofCell(fedex.length, "in"), proofCell(ours.length, "in")],
      ["Width (in)", proofCell(fedex.width, "in"), proofCell(ours.width, "in")],
      ["Height (in)", proofCell(fedex.height, "in"), proofCell(ours.height, "in")],
    ];
    return (
      '<article class="proof">' +
      '<p class="proof-extra">They billed ' +
      escapeHtml(extraName) +
      " " +
      escapeHtml(money.format(flag.disputeAmount || item.disputeAmount || 0)) +
      "</p>" +
      '<table class="proof-table"><caption>' +
      escapeHtml(rule) +
      "</caption><thead><tr>" +
      '<th scope="col">Measure</th>' +
      '<th scope="col" class="proof-col-theirs">FedEx (theirs)</th>' +
      '<th scope="col" class="proof-col-ours">Ours</th>' +
      "</tr></thead><tbody>" +
      rows
        .map(function (cells) {
          return (
            '<tr><th scope="row">' +
            escapeHtml(cells[0]) +
            '</th><td class="proof-theirs">' +
            escapeHtml(cells[1]) +
            '</td><td class="proof-ours">' +
            escapeHtml(cells[2]) +
            "</td></tr>"
          );
        })
        .join("") +
      "</tbody></table>" +
      fboCopyHtml(flag, ours) +
      "</article>"
    );
  }

  function decideHtml(spec) {
    var rules = spec.rules || [];
    var facts = spec.facts || [];
    return (
      '<article class="decide">' +
      (spec.question
        ? '<p class="decide-q">' + escapeHtml(spec.question) + "</p>"
        : "") +
      '<p class="decide-call is-' +
      escapeHtml(spec.kind || "check") +
      '">' +
      escapeHtml(spec.call) +
      "</p>" +
      (rules.length
        ? '<table class="decide-rules"><thead><tr><th>FedEx rule</th><th>This package</th><th></th></tr></thead><tbody>' +
          rules
            .map(function (row) {
              return (
                "<tr><th>" +
                escapeHtml(row.label) +
                "</th><td>" +
                escapeHtml(row.value) +
                "</td><td>" +
                escapeHtml(row.note) +
                "</td></tr>"
              );
            })
            .join("") +
          "</tbody></table>"
        : "") +
      (facts.length ? factRowsHtml(facts) : "") +
      (spec.need
        ? '<p class="decide-need">' + escapeHtml(spec.need) + "</p>"
        : "") +
      "</article>"
    );
  }

  function validateFlagHtml(flag, item) {
    var id = flag.id;
    if (
      id === "catalog_weight" ||
      id === "catalog_dimension" ||
      id === "catalog_oversize" ||
      id === "catalog_double" ||
      id === "catalog_double_shift"
    ) {
      return catalogProofHtml(flag, item);
    }
    return decideHtml({
      question: "Should this extra have been billed?",
      kind: "check",
      call: flag.check || "If this extra should not have been billed, mark Valid.",
      facts: [
        ["Tracking", item.trackingId],
        ["Amount", money.format(flag.disputeAmount || item.disputeAmount || 0)],
      ],
    });
  }

  function validateBlocksHtml(item) {
    var seen = {};
    return (item.flags || [])
      .filter(function (flag) {
        if (seen[flag.id]) return false;
        seen[flag.id] = true;
        return true;
      })
      .map(function (flag) {
        return validateFlagHtml(flag, item);
      })
      .join("");
  }

  function dimsText(item) {
    if (
      item.dimLength == null &&
      item.dimWidth == null &&
      item.dimHeight == null
    ) {
      return "—";
    }
    return [item.dimLength, item.dimWidth, item.dimHeight].join(" × ");
  }

  function listedRows(state) {
    if (!state || !state.result) return [];
    return state.result.shipments.filter(function (item) {
      if (!(item.flags && item.flags.length) || item.proof !== "proven") return false;
      return (item.disputeAmount || 0) > 0 || item.packType === "double";
    });
  }

  function stageCounts(state) {
    var counts = { check: 0, valid: 0, skip: 0, validAmount: 0, checkAmount: 0 };
    listedRows(state).forEach(function (item) {
      var verdict = getVerdict(item);
      counts[verdict] += 1;
      if (verdict === "valid") counts.validAmount += item.disputeAmount || 0;
      if (verdict === "check") counts.checkAmount += item.disputeAmount || 0;
    });
    return counts;
  }

  function paintQuickLook(state) {
    var el = document.getElementById("quick-look");
    if (!el || !state || !state.result) return;
    var summary = state.result.summary;
    var packages = summary.packageCount || 0;
    var rows = listedRows(state);
    var nDouble = rows.filter(function (item) {
      return item.packType === "double";
    }).length;
    var nSingle = rows.length - nDouble;
    var stand = summary.extrasStand || 0;
    var invoices = {};
    (state.result.shipments || []).forEach(function (item) {
      if (item.invoiceNumber) invoices[item.invoiceNumber] = true;
    });
    var invoiceIds = Object.keys(invoices);
    var invoiceBit =
      invoiceIds.length === 1
        ? "Invoice " + invoiceIds[0] + " · "
        : invoiceIds.length > 1
          ? invoiceIds.length.toLocaleString() + " invoices · "
          : "";
    var packBit =
      rows.length === 0
        ? "0 flagged"
        : rows.length.toLocaleString() +
          " flagged (" +
          nSingle.toLocaleString() +
          " single · " +
          nDouble.toLocaleString() +
          " double)";
    var standBit =
      stand > 0 ? " · " + stand.toLocaleString() + " extras stand" : "";
    el.textContent =
      invoiceBit +
      packages.toLocaleString() +
      (packages === 1 ? " package · " : " packages · ") +
      packBit +
      standBit +
      " · " +
      money.format(summary.netCharge || 0) +
      " billed · " +
      money.format(summary.disputeAmount || 0) +
      " to recover";
  }

  function wait(ms) {
    return new Promise(function (resolve) {
      window.setTimeout(resolve, ms);
    });
  }

  function reducedMotion() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function setPhaseText(text) {
    if (!loaderText) return;
    var next = text || "Finding fees to check";
    if (loaderText.textContent === next) return;
    loaderText.classList.remove("is-pop");
    loaderText.textContent = next;
    void loaderText.offsetWidth;
    loaderText.classList.add("is-pop");
  }

  function showLoader(text) {
    busy = true;
    results.classList.add("hidden");
    results.classList.remove("is-entering");
    drop.classList.remove("is-results", "is-hot");
    drop.classList.add("is-loading");
    drop.setAttribute("aria-busy", "true");
    loaderEl.setAttribute("aria-hidden", "false");
    if (mathFace) mathFace.setAttribute("aria-hidden", "true");
    if (headerUpload) headerUpload.hidden = true;
    setPhaseText(text);
  }

  function hideLoader(mode) {
    busy = false;
    drop.classList.remove("is-loading");
    drop.removeAttribute("aria-busy");
    loaderEl.setAttribute("aria-hidden", "true");
    if (mode === "results") {
      drop.classList.add("is-results");
      if (mathFace) mathFace.setAttribute("aria-hidden", "false");
      if (headerUpload) headerUpload.hidden = false;
    } else {
      drop.classList.remove("is-results");
      if (mathFace) mathFace.setAttribute("aria-hidden", "true");
      if (headerUpload) headerUpload.hidden = true;
    }
  }

  function setStatus(text) {
    statusEl.textContent = text || "";
    statusEl.hidden = !text;
  }

  function setError(text) {
    if (!text) {
      errorEl.classList.add("hidden");
      errorEl.textContent = "";
      return;
    }
    errorEl.classList.remove("hidden");
    errorEl.textContent = text;
  }

  function filesFromEvent(event) {
    if (event.dataTransfer && event.dataTransfer.files) {
      return Array.prototype.slice.call(event.dataTransfer.files);
    }
    return Array.prototype.slice.call(fileInput.files || []);
  }

  async function processFiles(files) {
    if (!files.length || busy) return;
    setError("");
    var appending = !!(current && current.rawShipments && current.rawShipments.length);
    var prevCreated = appending ? current.created : "";
    var started = Date.now();
    showLoader(
      (appending ? "Adding invoices · " : "Reading invoices · ") +
        files.length +
        " file" +
        (files.length > 1 ? "s" : "") +
        "…"
    );
    results.classList.add("hidden");
    results.classList.remove("is-entering");
    try {
      var invoiceShipments = [];
      var fileNames = [];
      for (var i = 0; i < files.length; i += 1) {
        var loaded = await loadUpload(files[i]);
        if (loaded.shipments && loaded.shipments.length) {
          invoiceShipments = invoiceShipments.concat(loaded.shipments);
          fileNames.push(files[i].name);
        }
      }
      var shipments;
      if (appending) {
        var haveInvoice = {};
        current.rawShipments.forEach(function (row) {
          if (row.invoiceNumber) haveInvoice[row.invoiceNumber] = true;
        });
        invoiceShipments = invoiceShipments.filter(function (row) {
          return !row.invoiceNumber || !haveInvoice[row.invoiceNumber];
        });
        if (!invoiceShipments.length) {
          throw new Error(
            "Those invoices are already on this audit. Close it and start a new one, or drop a file with different invoice numbers."
          );
        }
        shipments = current.rawShipments.concat(invoiceShipments);
        fileNames = current.files.concat(fileNames);
      } else {
        shipments = invoiceShipments;
        verdicts = {};
      }
      if (!shipments.length) {
        throw new Error("No invoice rows were found in the dropped file.");
      }
      if (!appending) applyLegacyVerdicts(shipments);
      setPhaseText("Auditing " + shipments.length.toLocaleString() + " packages");
      var result = window.FedexAudit.audit(shipments, catalogIndex);
      current = {
        result: result,
        rawShipments: shipments,
        files: fileNames,
        created:
          (appending && prevCreated) ||
          new Date().toISOString().slice(0, 19).replace("T", " "),
      };
      listPage = 1;
      var remaining = 2000 - (Date.now() - started);
      if (remaining > 0) await wait(remaining);
      hideLoader("results");
      render(current);
      playResultsEnter();
      setStatus("");
      fileInput.value = "";
    } catch (error) {
      var leftover = 2000 - (Date.now() - started);
      if (leftover > 0) await wait(leftover);
      hideLoader(current ? "results" : "drop");
      throw error;
    }
  }

  function extrasLabel(item) {
    var seen = {};
    return (item.flags || [])
      .map(function (flag) {
        return extraFilingLabel(flag.id);
      })
      .filter(function (label) {
        if (!label || seen[label]) return false;
        seen[label] = true;
        return true;
      })
      .join(", ");
  }

  function skuLabel(item) {
    var row = item.catalogRow;
    if (!row) return "";
    return [row.seller, row.itemId].filter(Boolean).join(" ");
  }

  function setSeg(root, attr, value) {
    if (!root) return;
    root.querySelectorAll(".seg-btn").forEach(function (btn) {
      btn.classList.toggle("is-on", btn.getAttribute(attr) === String(value));
    });
  }

  function flaggedRows() {
    return listedRows(current);
  }

  function rowHaystack(item) {
    return [
      item.invoiceNumber,
      item.trackingId,
      extrasLabel(item),
      skuLabel(item),
      verdictLabel(getVerdict(item)),
      item.packType === "double" ? "double pair shift" : "single",
    ]
      .join(" ")
      .toLowerCase();
  }

  function filteredRows() {
    var needle = query.trim().toLowerCase();
    return flaggedRows().filter(function (item) {
      var verdict = getVerdict(item);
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
    if (key === "status") return VERDICT_RANK[getVerdict(item)] || 0;
    if (key === "recover") return item.disputeAmount || 0;
    if (key === "invoice") return item.invoiceNumber || "";
    if (key === "tracking") return item.trackingId || "";
    if (key === "extra") return extrasLabel(item);
    if (key === "sku") return skuLabel(item);
    return "";
  }

  function compareRows(a, b) {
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
    if (pageSizeMode === "all") return 100000;
    return Number(pageSizeMode) || 25;
  }

  function applyFilter(mode) {
    filterMode = mode || "all";
    setSeg(filterSeg, "data-filter", filterMode);
    listPage = 1;
    renderTable();
  }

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

  function setMixHot(key) {
    if (!mixRoot || !mixSlices) return;
    mixRoot.classList.toggle("is-hot", !!key);
    mixSlices.querySelectorAll("path").forEach(function (path) {
      path.classList.toggle("is-hot", !!key && path.getAttribute("data-filter") === key);
    });
    if (mixLegend) {
      mixLegend.querySelectorAll(".mix-item").forEach(function (item) {
        item.classList.toggle("is-hot", !!key && item.getAttribute("data-filter") === key);
      });
    }
  }

  function paintMixChart() {
    var counts = current ? stageCounts(current) : { check: 0, valid: 0, skip: 0 };
    if (mixCheck) mixCheck.textContent = counts.check.toLocaleString();
    if (mixValid) mixValid.textContent = counts.valid.toLocaleString();
    if (mixSkip) mixSkip.textContent = counts.skip.toLocaleString();
    if (mixLegend) {
      mixLegend.querySelectorAll(".mix-item").forEach(function (item) {
        item.classList.toggle("is-on", item.getAttribute("data-filter") === filterMode);
      });
    }
    if (!mixSlices) return;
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
    mixSlices.innerHTML = html.join("");
    if (mixLabel) {
      mixLabel.textContent =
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
      th.setAttribute("aria-sort", key === sortKey ? (sortDir > 0 ? "ascending" : "descending") : "none");
    });
  }

  function render(state) {
    paintQuickLook(state);
    paintMixChart();
    renderTable();
    results.classList.remove("hidden");
  }

  function renderTable(options) {
    if (!current) return;
    options = options || {};
    if (options.resetPage) listPage = 1;
    var allFlagged = flaggedRows();
    var rows = filteredRows().slice().sort(compareRows);
    var size = pageSizeCount();
    var pageCount = Math.max(1, Math.ceil(rows.length / size));
    if (listPage > pageCount) listPage = pageCount;
    if (listPage < 1) listPage = 1;
    var start = rows.length ? (listPage - 1) * size : 0;
    var pageRows = rows.slice(start, start + size);

    if (sheetStatus) {
      if (query.trim()) {
        sheetStatus.hidden = false;
        sheetStatus.textContent =
          rows.length.toLocaleString() +
          " match" +
          (rows.length === 1 ? "" : "es") +
          " · " +
          allFlagged.length.toLocaleString() +
          " flagged";
      } else {
        sheetStatus.hidden = true;
        sheetStatus.textContent = "";
      }
    }

    paintMixChart();
    paintSortHeaders();

    if (!allFlagged.length) {
      listEl.innerHTML =
        '<tr><td colspan="5" class="flag-empty">No extras we can prove on this invoice.</td></tr>';
      pagerEl.hidden = true;
      return;
    }
    if (!rows.length) {
      listEl.innerHTML =
        '<tr><td colspan="5" class="flag-empty">Nothing in this filter.</td></tr>';
      pagerEl.hidden = true;
      return;
    }

    var html = "";
    pageRows.forEach(function (item) {
      var verdict = getVerdict(item);
      var id = rowId(item);
      var open = !!openRows[id];
      html +=
        '<tr class="ship-head' +
        (open ? " is-open" : "") +
        (verdict === "valid" ? " is-valid" : "") +
        (verdict === "skip" ? " is-skip" : "") +
        '" data-id="' +
        escapeHtml(id) +
        '" tabindex="0">' +
        "<td><span class=\"chip " +
        verdictChipClass(verdict) +
        '">' +
        escapeHtml(verdictLabel(verdict)) +
        "</span>" +
        (item.packType === "double"
          ? '<span class="chip chip-double">' +
            (item.packShifted ? "Double shift" : "Double") +
            "</span>"
          : "") +
        "</td>" +
        '<td class="num">' +
        money.format(item.disputeAmount || 0) +
        "</td>" +
        '<td class="mono">' +
        escapeHtml(item.trackingId || "—") +
        "</td>" +
        "<td>" +
        escapeHtml(extrasLabel(item) || "—") +
        "</td>" +
        "<td>" +
        escapeHtml(skuLabel(item) || "—") +
        "</td></tr>" +
        '<tr class="ship-detail"' +
        (open ? "" : " hidden") +
        ' data-detail="' +
        escapeHtml(id) +
        '"><td colspan="5">' +
        '<div class="flag-card-body">' +
        (item.invoiceNumber
          ? '<p class="flag-meta">Invoice ' + escapeHtml(item.invoiceNumber) + "</p>"
          : "") +
        validateBlocksHtml(item) +
        '<div class="verdict-bar" role="group" aria-label="Mark this dispute">' +
        '<button type="button" class="verdict-btn' +
        (verdict === "check" ? " is-on" : "") +
        '" data-id="' +
        escapeHtml(id) +
        '" data-verdict="check">To check</button>' +
        '<button type="button" class="verdict-btn verdict-valid' +
        (verdict === "valid" ? " is-on" : "") +
        '" data-id="' +
        escapeHtml(id) +
        '" data-verdict="valid">Valid dispute</button>' +
        '<button type="button" class="verdict-btn' +
        (verdict === "skip" ? " is-on" : "") +
        '" data-id="' +
        escapeHtml(id) +
        '" data-verdict="skip">Not a dispute</button>' +
        "</div></div></td></tr>";
    });
    listEl.innerHTML = html;
    pagerEl.hidden = !rows.length;
    pageStatus.textContent =
      "Page " + listPage.toLocaleString() + " of " + pageCount.toLocaleString();
    pagePrev.disabled = listPage <= 1;
    pageNext.disabled = listPage >= pageCount;
  }

  function playResultsEnter() {
    results.classList.remove("is-entering");
    listEl.classList.remove("is-leaving");
    void results.offsetWidth;
    results.classList.add("is-entering");
    listEl.classList.add("is-entering");
    window.setTimeout(function () {
      results.classList.remove("is-entering");
      listEl.classList.remove("is-entering");
    }, 900);
  }

  function toggleCard(card) {
    if (!card) return;
    var opening = !card.classList.contains("is-open");
    var panel = card.querySelector(".flag-card-panel");
    if (reducedMotion() || !panel) {
      card.classList.toggle("is-open", opening);
      card.open = opening;
      return;
    }
    if (opening) {
      card.open = true;
      void card.offsetWidth;
      card.classList.add("is-open");
      return;
    }
    card.classList.remove("is-open");
    var finish = function (event) {
      if (event && event.target !== panel) return;
      card.open = false;
      panel.removeEventListener("transitionend", finish);
    };
    panel.addEventListener("transitionend", finish);
    window.setTimeout(function () {
      if (!card.classList.contains("is-open")) card.open = false;
    }, 420);
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  async function handleFiles(files) {
    try {
      await processFiles(files);
    } catch (error) {
      setError(error.message || String(error));
      setStatus("");
    }
  }

  function openPicker() {
    if (busy || drop.classList.contains("is-loading") || drop.classList.contains("is-results")) return;
    fileInput.value = "";
    fileInput.click();
  }

  drop.addEventListener(
    "dragover",
    function (event) {
      event.preventDefault();
      if (busy || drop.classList.contains("is-loading") || drop.classList.contains("is-results")) return;
      drop.classList.add("is-hot");
    },
    true
  );
  drop.addEventListener("dragleave", function () {
    drop.classList.remove("is-hot");
  });
  drop.addEventListener(
    "drop",
    function (event) {
      event.preventDefault();
      drop.classList.remove("is-hot");
      handleFiles(filesFromEvent(event));
    },
    true
  );
  browse.addEventListener("click", function (event) {
    event.preventDefault();
    event.stopPropagation();
    openPicker();
  });
  fileInput.addEventListener("change", function () {
    handleFiles(filesFromEvent({}));
    fileInput.value = "";
  });
  pagePrev.addEventListener("click", function () {
    if (listPage <= 1) return;
    listPage -= 1;
    renderTable();
  });
  pageNext.addEventListener("click", function () {
    listPage += 1;
    renderTable();
  });
  if (pageSizeSeg) {
    pageSizeSeg.addEventListener("click", function (event) {
      var btn = event.target.closest("[data-size]");
      if (!btn) return;
      pageSizeMode = btn.getAttribute("data-size") || "25";
      setSeg(pageSizeSeg, "data-size", pageSizeMode);
      renderTable({ resetPage: true });
    });
  }
  if (filterSeg) {
    filterSeg.addEventListener("click", function (event) {
      var btn = event.target.closest("[data-filter]");
      if (!btn) return;
      applyFilter(btn.getAttribute("data-filter") || "all");
    });
  }
  if (searchEl) {
    searchEl.addEventListener("input", function () {
      query = searchEl.value || "";
      renderTable({ resetPage: true });
    });
  }
  document.querySelectorAll(".audit-table .sort-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var key = btn.getAttribute("data-sort");
      if (sortKey === key) sortDir = sortDir === 1 ? -1 : 1;
      else {
        sortKey = key;
        sortDir = key === "recover" ? -1 : 1;
      }
      renderTable({ resetPage: true });
    });
  });
  if (mixLegend) {
    mixLegend.addEventListener("click", function (event) {
      var btn = event.target.closest("[data-filter]");
      if (!btn) return;
      applyFilter(btn.getAttribute("data-filter"));
    });
    mixLegend.addEventListener("mouseover", function (event) {
      var btn = event.target.closest("[data-filter]");
      if (btn) setMixHot(btn.getAttribute("data-filter"));
    });
    mixLegend.addEventListener("mouseout", function () {
      setMixHot("");
    });
  }
  if (mixSlices) {
    mixSlices.addEventListener("click", function (event) {
      var path = event.target.closest("[data-filter]");
      if (!path) return;
      applyFilter(path.getAttribute("data-filter"));
    });
    mixSlices.addEventListener("mouseover", function (event) {
      var path = event.target.closest("[data-filter]");
      if (path) setMixHot(path.getAttribute("data-filter"));
    });
    mixSlices.addEventListener("mouseout", function () {
      setMixHot("");
    });
  }
  if (downloadBtn) {
    downloadBtn.addEventListener("click", function () {
      if (!current || !window.FedexExcel) return;
      window.FedexExcel.downloadWorkbook(current.result, {
        created: current.created,
        files: current.files,
        verdicts: verdicts,
      });
    });
  }
  if (headerUpload) {
    headerUpload.addEventListener("click", function () {
      closeAudit();
    });
  }

  var cardPointer = null;
  listEl.addEventListener("pointerdown", function (event) {
    cardPointer = { x: event.clientX, y: event.clientY };
  });
  listEl.addEventListener("click", function (event) {
    var mark = event.target.closest("[data-verdict]");
    if (mark && listEl.contains(mark)) {
      event.preventDefault();
      event.stopPropagation();
      setVerdict(mark.getAttribute("data-id"), mark.getAttribute("data-verdict"));
      renderTable();
      return;
    }
    if (event.target.closest(".proof-fbo")) {
      if (event.target.classList.contains("proof-fbo-value")) event.target.select();
      return;
    }
    var head = event.target.closest("tr.ship-head");
    if (!head || !listEl.contains(head)) return;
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
    openRows[id] = !openRows[id];
    var detail = Array.prototype.find.call(listEl.querySelectorAll("tr.ship-detail"), function (row) {
      return row.getAttribute("data-detail") === id;
    });
    head.classList.toggle("is-open", !!openRows[id]);
    if (detail) detail.hidden = !openRows[id];
  });
  listEl.addEventListener("focusin", function (event) {
    if (event.target.classList.contains("proof-fbo-value")) event.target.select();
  });
  listEl.addEventListener(
    "toggle",
    function (event) {
      var card = event.target;
      if (!card || !card.classList.contains("flag-card")) return;
      if (card.classList.contains("is-open")) card.open = true;
    },
    true
  );
  listEl.addEventListener("keydown", function (event) {
    if (event.key !== "Enter" && event.key !== " ") return;
    var head = event.target.closest("tr.ship-head");
    if (!head || !listEl.contains(head)) return;
    event.preventDefault();
    head.click();
  });

  function dismissOnBackdropClick(dialog) {
    var start = null;
    dialog.addEventListener("pointerdown", function (event) {
      start = {
        x: event.clientX,
        y: event.clientY,
        onChrome: event.target === dialog,
      };
    });
    dialog.addEventListener("click", function (event) {
      var from = start;
      start = null;
      if (event.target !== dialog || !from || !from.onChrome) return;
      if (
        Math.abs(event.clientX - from.x) > 8 ||
        Math.abs(event.clientY - from.y) > 8
      ) {
        return;
      }
      dialog.close();
    });
    dialog.addEventListener(
      "wheel",
      function (event) {
        if (event.target === dialog) event.preventDefault();
      },
      { passive: false }
    );
  }

  function selectedOptionLabel(select) {
    var opt = select.options[select.selectedIndex];
    return opt ? opt.textContent : "";
  }

  function paintSelectMenu(select) {
    if (!select) return;
    var wrap = select.closest(".select-wrap");
    if (!wrap) return;
    var btn = wrap.querySelector(".select-btn");
    var menu = wrap.querySelector(".select-menu");
    if (btn) btn.textContent = selectedOptionLabel(select);
    if (!menu) return;
    menu.innerHTML = "";
    Array.prototype.forEach.call(select.options, function (opt, index) {
      var item = document.createElement("button");
      item.type = "button";
      item.className = "select-option" + (opt.selected ? " is-on" : "");
      item.setAttribute("role", "option");
      item.setAttribute("data-index", String(index));
      item.textContent = opt.textContent;
      menu.appendChild(item);
    });
  }

  function closeSelectMenu(wrap) {
    if (!wrap) return;
    wrap.classList.remove("is-open");
    var btn = wrap.querySelector(".select-btn");
    var menu = wrap.querySelector(".select-menu");
    if (btn) btn.setAttribute("aria-expanded", "false");
    if (menu) menu.hidden = true;
  }

  function closeAllSelectMenus(except) {
    document.querySelectorAll(".select-wrap.is-open").forEach(function (wrap) {
      if (wrap === except) return;
      closeSelectMenu(wrap);
    });
  }

  function enhanceSelect(select) {
    if (!select || select.closest(".select-wrap")) return;
    var wrap = document.createElement("div");
    wrap.className = "select-wrap";
    select.parentNode.insertBefore(wrap, select);
    wrap.appendChild(select);
    select.classList.add("select-native", "visually-hidden");
    select.tabIndex = -1;
    select.setAttribute("aria-hidden", "true");
    var btn = document.createElement("button");
    btn.type = "button";
    btn.className = "select-btn filter";
    btn.setAttribute("aria-haspopup", "listbox");
    btn.setAttribute("aria-expanded", "false");
    var menu = document.createElement("div");
    menu.className = "select-menu";
    menu.setAttribute("role", "listbox");
    menu.hidden = true;
    wrap.appendChild(btn);
    wrap.appendChild(menu);
    paintSelectMenu(select);
    btn.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      var open = !wrap.classList.contains("is-open");
      closeAllSelectMenus(open ? wrap : null);
      wrap.classList.toggle("is-open", open);
      btn.setAttribute("aria-expanded", open ? "true" : "false");
      menu.hidden = !open;
    });
    menu.addEventListener("click", function (event) {
      var item = event.target.closest(".select-option");
      if (!item || !menu.contains(item)) return;
      var index = Number(item.getAttribute("data-index"));
      if (select.selectedIndex !== index) {
        select.selectedIndex = index;
        select.dispatchEvent(new Event("change", { bubbles: true }));
      }
      paintSelectMenu(select);
      closeSelectMenu(wrap);
    });
    menu.addEventListener(
      "wheel",
      function (event) {
        event.stopPropagation();
      },
      { passive: true }
    );
  }

  document.addEventListener("pointerdown", function (event) {
    if (event.target.closest(".select-wrap")) return;
    closeAllSelectMenus();
  });
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") closeAllSelectMenus();
  });

  function bindDialog(openId, closeId, dialogId) {
    var openBtn = document.getElementById(openId);
    var closeBtn = document.getElementById(closeId);
    var dialog = document.getElementById(dialogId);
    openBtn.addEventListener("click", function () {
      dialog.showModal();
    });
    closeBtn.addEventListener("click", function () {
      dialog.close();
    });
    dismissOnBackdropClick(dialog);
  }

  function bindReportTour() {
    var dialog = document.getElementById("report-dialog");
    var openBtn = document.getElementById("report-open");
    var closeBtn = document.getElementById("report-close");
    var prevBtn = document.getElementById("tour-prev");
    var nextBtn = document.getElementById("tour-next");
    var statusEl = document.getElementById("tour-status");
    var pages = dialog.querySelectorAll(".tour-page");
    var tabs = dialog.querySelectorAll(".tour-tab");
    var total = pages.length;
    var step = 0;

    function drawTourLines() {
      var page = pages[step];
      if (!page) return;
      var visual = page.querySelector(".tour-visual");
      if (!visual) return;
      var svg = visual.querySelector(".tour-lines");
      if (!svg) {
        svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        svg.setAttribute("class", "tour-lines");
        svg.setAttribute("aria-hidden", "true");
        visual.appendChild(svg);
      }
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      if (window.matchMedia("(max-width: 639px)").matches) return;
      var vr = visual.getBoundingClientRect();
      if (!vr.width || !vr.height) return;
      svg.setAttribute("viewBox", "0 0 " + vr.width + " " + vr.height);
      svg.setAttribute("width", String(vr.width));
      svg.setAttribute("height", String(vr.height));
        var table = page.querySelector(".xl-window");
        if (!table) return;
        var tr = table.getBoundingClientRect();
        var tableRight = tr.right - vr.left;
        var notes = page.querySelectorAll(".tour-notes .xl-pin");
        var seen = {};
        page.querySelectorAll(".xl-grid .xl-pin").forEach(function (pin) {
          var n = pin.textContent.trim();
          if (seen[n]) return;
          seen[n] = true;
          var note = Array.prototype.find.call(notes, function (el) {
            return el.textContent.trim() === n;
          });
          if (!note) return;
          var a = pin.getBoundingClientRect();
          var b = note.getBoundingClientRect();
          var x1 = a.right - vr.left + 3;
          var y1 = a.top + a.height / 2 - vr.top;
          var x2 = b.left - vr.left - 4;
          var y2 = b.top + b.height / 2 - vr.top;
          if (x2 - x1 < 6 && Math.abs(y2 - y1) < 8) return;
          var nNum = Number(n) || 1;
          var xElbow = tableRight + 10 + (nNum - 1) * 8;
          if (xElbow > x2 - 10) xElbow = Math.max(x1 + 6, x2 - 10);
          var pinInHeader = a.top - tr.top < 56;
          var d;
          if (pinInHeader) {
            var yRoute = 8 + (nNum - 1) * 4;
            d =
              "M " +
              x1 +
              " " +
              y1 +
              " L " +
              x1 +
              " " +
              yRoute +
              " L " +
              xElbow +
              " " +
              yRoute +
              " L " +
              xElbow +
              " " +
              y2 +
              " L " +
              x2 +
              " " +
              y2;
          } else {
            d =
              "M " +
              x1 +
              " " +
              y1 +
              " L " +
              xElbow +
              " " +
              y1 +
              " L " +
              xElbow +
              " " +
              y2 +
              " L " +
              x2 +
              " " +
              y2;
          }
          function addPath(stroke, width) {
            var path = document.createElementNS("http://www.w3.org/2000/svg", "path");
            path.setAttribute("d", d);
            path.setAttribute("fill", "none");
            path.setAttribute("stroke", stroke);
            path.setAttribute("stroke-width", width);
            path.setAttribute("stroke-linecap", "round");
            path.setAttribute("stroke-linejoin", "round");
            svg.appendChild(path);
          }
          addPath("var(--panel)", "4");
          addPath("var(--red)", "2");
        });
    }

    function go(index) {
      step = Math.max(0, Math.min(total - 1, index));
      pages.forEach(function (page, i) {
        page.hidden = i !== step;
      });
      tabs.forEach(function (tab, i) {
        var on = i === step;
        if (on) tab.setAttribute("aria-current", "true");
        else tab.removeAttribute("aria-current");
        tab.setAttribute("aria-selected", on ? "true" : "false");
        tab.tabIndex = on ? 0 : -1;
      });
      statusEl.textContent = step + 1 + " of " + total;
      prevBtn.disabled = step === 0;
      nextBtn.textContent = step === total - 1 ? "Done" : "Next";
      var pagesWrap = dialog.querySelector(".tour-pages");
      if (pagesWrap) pagesWrap.scrollTop = 0;
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(drawTourLines);
      });
    }

    openBtn.addEventListener("click", function () {
      go(0);
      dialog.showModal();
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(drawTourLines);
      });
    });
    closeBtn.addEventListener("click", function () {
      dialog.close();
    });
    dismissOnBackdropClick(dialog);
    prevBtn.addEventListener("click", function () {
      go(step - 1);
    });
    nextBtn.addEventListener("click", function () {
      if (step === total - 1) {
        dialog.close();
        return;
      }
      go(step + 1);
    });
    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        go(Number(tab.getAttribute("data-tour-tab")));
      });
    });
    dialog.querySelectorAll(".xl-sheets").forEach(function (bar) {
      Array.prototype.forEach.call(bar.children, function (sheet, i) {
        sheet.addEventListener("click", function () {
          go(i);
        });
      });
    });
    window.addEventListener("resize", function () {
      if (dialog.open) drawTourLines();
    });
    go(0);
  }

  bindDialog("exceptions-open", "exceptions-close", "exceptions-dialog");
  bindFileGuide();
  if (document.getElementById("report-dialog")) bindReportTour();

  function bindFileGuide() {
    var dialog = document.getElementById("file-guide-dialog");
    var openBtn = document.getElementById("file-guide-open");
    var closeBtn = document.getElementById("file-guide-close");
    var prevBtn = document.getElementById("file-guide-prev");
    var nextBtn = document.getElementById("file-guide-next");
    var statusEl = document.getElementById("file-guide-status");
    if (!dialog || !openBtn) return;
    var pages = dialog.querySelectorAll(".tour-page");
    var tabs = dialog.querySelectorAll("[data-file-tab]");
    var total = pages.length;
    var step = 0;

    function go(index) {
      step = Math.max(0, Math.min(total - 1, index));
      pages.forEach(function (page, i) {
        page.hidden = i !== step;
      });
      tabs.forEach(function (tab, i) {
        var on = i === step;
        tab.setAttribute("aria-selected", on ? "true" : "false");
        if (on) tab.setAttribute("aria-current", "true");
        else tab.removeAttribute("aria-current");
      });
      statusEl.textContent = step + 1 + " of " + total;
      prevBtn.disabled = step === 0;
      nextBtn.textContent = step === total - 1 ? "Done" : "Next";
      var pagesWrap = dialog.querySelector(".tour-pages");
      if (pagesWrap) pagesWrap.scrollTop = 0;
    }

    openBtn.addEventListener("click", function () {
      go(0);
      dialog.showModal();
    });
    closeBtn.addEventListener("click", function () {
      dialog.close();
    });
    dismissOnBackdropClick(dialog);
    prevBtn.addEventListener("click", function () {
      go(step - 1);
    });
    nextBtn.addEventListener("click", function () {
      if (step === total - 1) {
        dialog.close();
        return;
      }
      go(step + 1);
    });
    tabs.forEach(function (tab) {
      tab.addEventListener("click", function () {
        go(Number(tab.getAttribute("data-file-tab")));
      });
    });
    go(0);
  }

  function loadCatalog() {
    if (!window.FedexCatalog) {
      catalogIndex = null;
      return Promise.resolve();
    }
    return new Promise(function (resolve) {
      var settled = false;
      var timer = 0;
      function finish(payload, errorText) {
        if (settled) return;
        settled = true;
        if (timer) window.clearTimeout(timer);
        window.removeEventListener("message", onMessage);
        if (payload) {
          try {
            catalogIndex = window.FedexCatalog.indexFromJson(payload);
            resolve();
            return;
          } catch (error) {
            /* fall through */
          }
        }
        catalogIndex = window.FedexCatalog.emptyIndex();
        if (errorText) setError(errorText);
        resolve();
      }
      function onMessage(event) {
        if (event.origin !== window.location.origin) return;
        var data = event.data;
        if (!data || data.source !== "iecentral" || data.type !== "catalog") return;
        finish(data.payload);
      }
      window.addEventListener("message", onMessage);
      if (window.parent && window.parent !== window) {
        window.parent.postMessage(
          { source: "fedex-audit", type: "catalog-request" },
          window.location.origin
        );
      } else {
        finish(null, "Open this from Tools → FedEx Audit.");
        return;
      }
      timer = window.setTimeout(function () {
        finish(null, "Could not load the seller catalog. Refresh the page.");
      }, 20000);
    });
  }

  loadCatalog().catch(function (error) {
    setError(error.message || String(error));
  });
})();
