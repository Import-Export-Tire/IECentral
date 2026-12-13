/**
 * Excel download for the current audit. Marks are this session only.
 * window.FedexWorkbook
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(root);
  } else {
    root.FedexWorkbook = factory(root);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  var HEADER_FILL = { fgColor: { rgb: "1B2A4A" } };
  var HEADER_FONT = { bold: true, color: { rgb: "FFFFFF" } };
  var HIGH_FILL = { fgColor: { rgb: "F8D7DA" } };
  var MED_FILL = { fgColor: { rgb: "FCE8C8" } };
  var LOW_FILL = { fgColor: { rgb: "FFF4CC" } };
  var VALID_FILL = { fgColor: { rgb: "D1FAE5" } };
  var SKIP_FILL = { fgColor: { rgb: "E5E7EB" } };
  var CURRENCY = '"$"#,##0.00';

  function xlsx() {
    return root.XLSX;
  }

  // MARK: - Row helpers

  function rowId(item) {
    return [item.trackingId || "", item.invoiceNumber || "", item.billToAccount || ""].join(
      "|"
    );
  }

  function verdictOf(item, verdicts) {
    return (verdicts && verdicts[rowId(item)]) || "check";
  }

  function verdictLabel(verdict) {
    if (verdict === "valid") return "Valid dispute";
    if (verdict === "skip") return "Not a dispute";
    return "To check";
  }

  function isFilingWorkbook(workbook) {
    var names = (workbook && workbook.SheetNames) || [];
    return (
      names.indexOf("File these") >= 0 ||
      names.indexOf("Valid dispute") >= 0 ||
      names.indexOf("How to file") >= 0
    );
  }

  function whyText(item) {
    return (item.flags || [])
      .map(function (flag) {
        return flag.reason;
      })
      .join(" ");
  }

  function joinParts(parts) {
    return (parts || []).filter(Boolean).join(", ");
  }

  function deliveredAddress(item) {
    return joinParts([
      item.recipientAddress1,
      item.recipientAddress2,
      item.recipientCity,
      item.recipientState,
      item.recipientZip,
    ]);
  }

  function originalAddress(item) {
    return joinParts([
      item.originalAddress1,
      item.originalCity,
      item.originalState,
      item.originalZip,
    ]);
  }

  function weightText(item) {
    var parts = [];
    if (item.actualWeight != null) parts.push("Actual " + item.actualWeight);
    if (item.ratedWeight != null) parts.push("Rated " + item.ratedWeight);
    return parts.join("; ");
  }

  function checkText(item) {
    return item.nextCheck || item.nextStep || whyText(item);
  }

  function fileHow(item) {
    var parts = [
      "FedEx Billing → invoice " +
        (item.invoiceNumber || "—") +
        " → tracking " +
        (item.trackingId || "—") +
        ".",
    ];
    if (item.fileHow) parts.push(item.fileHow);
    else if (item.nextStep) parts.push(item.nextStep);
    parts.push("Ask for $" + Number(item.disputeAmount || 0).toFixed(2) + " back.");
    return parts.join(" ");
  }

  function dims(shipment) {
    if (
      shipment.dimLength == null &&
      shipment.dimWidth == null &&
      shipment.dimHeight == null
    ) {
      return "";
    }
    return [shipment.dimLength, shipment.dimWidth, shipment.dimHeight].join(" x ");
  }

  function chargeText(shipment) {
    return (shipment.charges || [])
      .map(function (item) {
        return item.description + " $" + Number(item.amount || 0).toFixed(2);
      })
      .join("; ");
  }

  // MARK: - Sheet chrome

  function aoaToSheet(rows, options) {
    options = options || {};
    var XLSX = xlsx();
    var sheet = XLSX.utils.aoa_to_sheet(rows);
    var cols = [];
    var widths = options.widths || [];
    var headerCount = (rows[0] || []).length;
    for (var i = 0; i < headerCount; i += 1) {
      cols.push({ wch: widths[i] || 16 });
    }
    sheet["!cols"] = cols;
    if (!options.noFilter) {
      sheet["!autofilter"] = {
        ref: XLSX.utils.encode_range({
          s: { r: 0, c: 0 },
          e: { r: Math.max(rows.length - 1, 0), c: Math.max(headerCount - 1, 0) },
        }),
      };
    }
    sheet["!views"] = [
      {
        state: "frozen",
        xSplit: 0,
        ySplit: 1,
        topLeftCell: "A2",
        activeCell: "A2",
      },
    ];
    var range = XLSX.utils.decode_range(sheet["!ref"] || "A1");
    for (var c = range.s.c; c <= range.e.c; c += 1) {
      var headerCell = sheet[XLSX.utils.encode_cell({ r: 0, c: c })];
      if (headerCell) {
        headerCell.s = {
          fill: HEADER_FILL,
          font: HEADER_FONT,
          alignment: { wrapText: true, vertical: "center" },
        };
      }
    }
    var currencyCols = options.currencyCols || [];
    var wrapCols = options.wrapCols || [];
    var fillForRow = options.fillForRow;
    for (var r = 1; r <= range.e.r; r += 1) {
      var fill = fillForRow ? fillForRow(r) : null;
      for (var col = range.s.c; col <= range.e.c; col += 1) {
        var addr = XLSX.utils.encode_cell({ r: r, c: col });
        var cell = sheet[addr];
        if (!cell) continue;
        cell.s = cell.s || {};
        if (fill) cell.s.fill = fill;
        if (wrapCols.indexOf(col) >= 0) {
          cell.s.alignment = { wrapText: true, vertical: "top" };
        }
        if (currencyCols.indexOf(col) >= 0 && typeof cell.v === "number") {
          cell.z = CURRENCY;
          cell.t = "n";
        }
      }
    }
    return sheet;
  }

  function queueFill(queue) {
    if (queue === "dispute") return HIGH_FILL;
    if (queue === "review") return MED_FILL;
    if (queue === "cleanup") return LOW_FILL;
    return null;
  }

  var WORK_HEADER = [
    "Status",
    "How to file",
    "Recover $",
    "What to check",
    "Why",
    "Tracking ID",
    "Invoice",
    "Invoice date",
    "Account",
    "Service",
    "Shipment date",
    "Recipient",
    "Delivered address",
    "Original address",
    "Reference",
    "Catalog SKU",
    "Our carton",
    "Dims",
    "Length + Girth",
    "Weight",
    "Charges",
    "Package $",
  ];
  var WORK_WIDTHS = [
    16, 48, 12, 42, 48, 16, 14, 12, 12, 14, 12, 24, 36, 36, 22, 18, 16, 16, 14, 18, 40, 12,
  ];
  var WORK_WRAP = [1, 3, 4, 12, 13, 20];
  var WORK_MONEY = [2, 21];

  function workRow(item, verdict) {
    return [
      verdictLabel(verdict),
      fileHow(item),
      item.disputeAmount || 0,
      checkText(item),
      whyText(item),
      item.trackingId,
      item.invoiceNumber,
      item.invoiceDate,
      item.billToAccount,
      item.serviceType,
      item.shipmentDate,
      item.recipientName,
      deliveredAddress(item),
      originalAddress(item),
      item.customerReference,
      item.catalogRow ? item.catalogRow.seller + " " + item.catalogRow.itemId : "",
      item.catalogCarton
        ? [item.catalogCarton.dimLength, item.catalogCarton.dimWidth, item.catalogCarton.dimHeight].join(" × ")
        : "",
      dims(item),
      item.lengthPlusGirth || "",
      weightText(item),
      chargeText(item),
      item.netCharge || 0,
    ];
  }

  function workSheet(rows, fillForRow) {
    return aoaToSheet(rows, {
      widths: WORK_WIDTHS,
      currencyCols: WORK_MONEY,
      wrapCols: WORK_WRAP,
      fillForRow: fillForRow,
    });
  }

  // MARK: - Workbook

  function buildWorkbook(result, meta) {
    meta = meta || {};
    var XLSX = xlsx();
    var verdicts = meta.verdicts || {};
    var wb = XLSX.utils.book_new();
    var summary = result.summary;
    var flagged = result.shipments.filter(function (item) {
      return item.flags.length && (item.disputeAmount || 0) > 0;
    });
    var toFile = flagged.filter(function (item) {
      return verdictOf(item, verdicts) === "valid";
    });
    var toCheck = flagged.filter(function (item) {
      return verdictOf(item, verdicts) === "check";
    });
    var toSkip = flagged.filter(function (item) {
      return verdictOf(item, verdicts) === "skip";
    });
    wb.Workbook = { Views: [{ activeTab: toFile.length ? 0 : 1 }] };

    var fileRows = [WORK_HEADER];
    toFile.forEach(function (item) {
      fileRows.push(workRow(item, "valid"));
    });
    XLSX.utils.book_append_sheet(
      wb,
      workSheet(fileRows, function () {
        return VALID_FILL;
      }),
      "Valid dispute"
    );

    var checkRows = [WORK_HEADER];
    toCheck.forEach(function (item) {
      checkRows.push(workRow(item, "check"));
    });
    XLSX.utils.book_append_sheet(
      wb,
      workSheet(checkRows, function (r) {
        return queueFill(toCheck[r - 1] && toCheck[r - 1].queue);
      }),
      "To check"
    );

    var skipRows = [WORK_HEADER];
    toSkip.forEach(function (item) {
      skipRows.push(workRow(item, "skip"));
    });
    XLSX.utils.book_append_sheet(
      wb,
      workSheet(skipRows, function () {
        return SKIP_FILL;
      }),
      "Not a dispute"
    );

    var howRows = [
      ["Step", "What to do"],
      ["", "File only rows you marked Valid dispute. FedEx takes one tracking ID at a time."],
      ["1", "Open FedEx Billing Online."],
      ["2", "Search the invoice number or paste the tracking ID from the Valid dispute sheet."],
      ["3", "Open the tracking ID and click DISPUTE SHIPMENT."],
      [
        "4",
        "Dispute type: Incorrect charge. Reason: Incorrect Weight, or the dimension reason if the flag is size.",
      ],
      [
        "5",
        "Paste catalog weight for AHS-Weight, or L × W × H for Oversize / AHS-Dim. Ask for the Recover $ amount.",
      ],
      ["", ""],
      ["Work order", ""],
      ["1", "The table only lists Oversize, AHS-Dim, and AHS-Weight we can prove from the catalog."],
      ["2", "Mark Valid dispute or Not a dispute in the auditor. Download Excel to keep a copy; starting over clears marks."],
      ["3", "File the Valid dispute sheet in FedEx Billing. Leave To check until you have looked at it."],
    ];
    XLSX.utils.book_append_sheet(
      wb,
      aoaToSheet(howRows, {
        widths: [12, 92],
        wrapCols: [1],
        noFilter: true,
      }),
      "How to file"
    );

    var summaryRows = [
      ["FedEx Invoice Audit"],
      [
        "Valid dispute is what you file in FedEx Billing. Work the rest in the auditor first.",
      ],
      ["Created", meta.created],
      ["Source files", (meta.files || []).join(", ")],
      [],
      ["Metric", "Value"],
      ["Accounts", summary.accountCount || 0],
      ["Invoices", summary.invoiceCount],
      ["Packages billed", summary.packageCount],
      ["Packages to check", summary.flaggedCount],
      ["Total flags", summary.flagCount],
      ["Invoice net charges", summary.netCharge],
      ["Money to recover (possible)", summary.disputeAmount],
      ["Confirmed disputes", toFile.length],
      ["Confirmed to recover", toFile.reduce(function (sum, item) {
        return sum + (item.disputeAmount || 0);
      }, 0)],
      ["Still to check", toCheck.length],
      [],
      ["Bill-to account", "Packages", "To check", "Invoices", "Invoice total", "To recover"],
    ];
    (summary.accounts || []).forEach(function (account) {
      summaryRows.push([
        account.account || "(no account)",
        account.packageCount,
        account.flaggedCount,
        account.invoiceCount,
        account.netCharge,
        account.disputeAmount,
      ]);
    });
    summaryRows.push([], ["Flag", "Count", "To recover"]);
    summary.byRule.forEach(function (rule) {
      summaryRows.push([rule.title, rule.count, rule.disputeAmount]);
    });
    var summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
    summarySheet["!cols"] = [
      { wch: 64 },
      { wch: 18 },
      { wch: 14 },
      { wch: 12 },
      { wch: 16 },
      { wch: 14 },
    ];
    ["B12", "B13", "B15"].forEach(function (addr) {
      if (summarySheet[addr]) summarySheet[addr].z = CURRENCY;
    });
    XLSX.utils.book_append_sheet(wb, summarySheet, "Summary");

    var legend = [
      ["Queue / flag", "What it means", "What to do"],
      [
        "To check",
        "Catalog carton or weight beats billed Oversize, AHS-Dim, or AHS-Weight. Not filed yet.",
        "Look at it in the auditor. Download Excel to keep a copy.",
      ],
      [
        "Valid dispute",
        "You confirmed this extra should be disputed with FedEx.",
        "File these rows in FedEx Billing. One tracking ID at a time.",
      ],
      [
        "Not a dispute",
        "You decided this should not be filed.",
        "Leave it. It will not go on the Valid dispute sheet.",
      ],
      [
        "Oversize",
        "FedEx billed Oversize. Our catalog carton (OD × OD × width, or 2×width for a double) does not hit that rule.",
        "Dispute Oversize. Enter the catalog L × W × H under Dimensions.",
      ],
      [
        "Additional handling weight",
        "AHS-Weight billed when catalog weight is 50 lb or less (doubles use 2 × filed weight).",
        "Dispute AHS-Weight. Enter the catalog weight.",
      ],
      [
        "Additional handling dimension",
        "AHS-Dim billed when our catalog carton does not hit 48\" / 30\" / 105\" L+G / 10,368 in³. Doubles always list.",
        "Dispute AHS-Dim. Enter the catalog carton size.",
      ],
      [
        "Double / tire shift",
        "Two tires in one carton. Billed height can run taller than 2×section width after a shift.",
        "Dispute using the catalog pair carton, not the remeasured size.",
      ],
    ];
    XLSX.utils.book_append_sheet(
      wb,
      aoaToSheet(legend, { widths: [42, 70, 70], wrapCols: [1, 2] }),
      "Legend"
    );

    return wb;
  }

  function downloadWorkbook(result, meta) {
    var wb = buildWorkbook(result, meta);
    var filename =
      "FedEx-Audit-" +
      (meta.created || "").slice(0, 10).replace(/-/g, "") +
      ".xlsx";
    xlsx().writeFile(wb, filename);
    return filename;
  }

  return {
    buildWorkbook: buildWorkbook,
    downloadWorkbook: downloadWorkbook,
    rowId: rowId,
    isFilingWorkbook: isFilingWorkbook,
  };
});
