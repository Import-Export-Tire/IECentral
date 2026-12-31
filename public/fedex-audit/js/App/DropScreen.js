/**
 * Invoice drop, loader, parse, then Audit.
 */
window.FedexApp = window.FedexApp || { queue: [] };
FedexApp.queue.push(function (app) {
  "use strict";

  function setPhaseText(text) {
    var loaderText = app.els.loaderText;
    if (!loaderText) return;
    var next = text || "Finding fees to check";
    if (loaderText.textContent === next) return;
    loaderText.classList.remove("is-pop");
    loaderText.textContent = next;
    void loaderText.offsetWidth;
    loaderText.classList.add("is-pop");
  }

  app.showLoader = function (text) {
    var els = app.els;
    app.state.busy = true;
    els.results.classList.add("hidden");
    els.results.classList.remove("is-entering");
    els.drop.classList.remove("is-results", "is-hot");
    els.drop.classList.add("is-loading");
    els.drop.setAttribute("aria-busy", "true");
    els.loaderEl.setAttribute("aria-hidden", "false");
    if (els.mathFace) els.mathFace.setAttribute("aria-hidden", "true");
    if (els.headerUpload) els.headerUpload.hidden = true;
    setPhaseText(text);
  };

  app.hideLoader = function (mode) {
    var els = app.els;
    app.state.busy = false;
    els.drop.classList.remove("is-loading");
    els.drop.removeAttribute("aria-busy");
    els.loaderEl.setAttribute("aria-hidden", "true");
    if (mode === "results") {
      els.drop.classList.add("is-results");
      app.syncMixCollapsed();
      if (els.mathFace) els.mathFace.setAttribute("aria-hidden", "false");
      if (els.headerUpload) els.headerUpload.hidden = false;
    } else {
      els.drop.classList.remove("is-results");
      if (els.mathFace) els.mathFace.setAttribute("aria-hidden", "true");
      if (els.headerUpload) els.headerUpload.hidden = true;
    }
  };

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
      if (window.FedexWorkbook.isFilingWorkbook(workbook)) {
        throw new Error(
          "That Excel is a filing export from an older version of this tool. Drop a FedEx Billing CSV instead."
        );
      }
      return {
        kind: "invoice",
        shipments: window.FedexInvoice.parseWorkbook(workbook, name),
        files: [name],
      };
    }
    return {
      kind: "invoice",
      shipments: await window.FedexInvoice.readFile(file),
      files: [name],
    };
  }

  function filesFromEvent(event) {
    if (event.dataTransfer && event.dataTransfer.files) {
      return Array.prototype.slice.call(event.dataTransfer.files);
    }
    return Array.prototype.slice.call(app.els.fileInput.files || []);
  }

  async function processFiles(files) {
    var state = app.state;
    var els = app.els;
    if (!files.length || state.busy) return;
    app.setError("");
    var appending = !!(state.current && state.current.rawShipments && state.current.rawShipments.length);
    var prevCreated = appending ? state.current.created : "";
    var started = Date.now();
    app.showLoader(
      (appending ? "Adding invoices · " : "Reading invoices · ") +
        files.length +
        " file" +
        (files.length > 1 ? "s" : "") +
        "…"
    );
    els.results.classList.add("hidden");
    els.results.classList.remove("is-entering");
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
        state.current.rawShipments.forEach(function (row) {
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
        shipments = state.current.rawShipments.concat(invoiceShipments);
        fileNames = state.current.files.concat(fileNames);
      } else {
        shipments = invoiceShipments;
        state.verdicts = {};
      }
      if (!shipments.length) {
        throw new Error("No invoice rows were found in the dropped file.");
      }
      setPhaseText("Auditing " + shipments.length.toLocaleString() + " packages");
      var result = window.FedexAudit.audit(shipments, state.catalogIndex);
      state.current = {
        result: result,
        rawShipments: shipments,
        files: fileNames,
        created:
          (appending && prevCreated) ||
          new Date().toISOString().slice(0, 19).replace("T", " "),
      };
      state.listPage = 1;
      var remaining = 2000 - (Date.now() - started);
      if (remaining > 0) await app.wait(remaining);
      app.hideLoader("results");
      app.render(state.current);
      app.playResultsEnter();
      app.setStatus("");
      els.fileInput.value = "";
      if (window.FedexHost && window.FedexHost.tellParent) {
        window.FedexHost.tellParent({ type: "audit-open", open: true });
      }
    } catch (error) {
      var leftover = 2000 - (Date.now() - started);
      if (leftover > 0) await app.wait(leftover);
      app.hideLoader(state.current ? "results" : "drop");
      throw error;
    }
  }

  app.handleFiles = async function (files) {
    try {
      await processFiles(files);
    } catch (error) {
      app.setError(error.message || String(error));
      app.setStatus("");
    }
  };

  app.openPicker = function () {
    var els = app.els;
    if (app.state.busy || els.drop.classList.contains("is-loading") || els.drop.classList.contains("is-results")) {
      return;
    }
    els.fileInput.value = "";
    els.fileInput.click();
  };

  app.filesFromEvent = filesFromEvent;
});
