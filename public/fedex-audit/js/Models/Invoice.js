/**
 * FedEx Billing CSV / workbook → shipment rows.
 * window.FedexInvoice
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(root);
  } else {
    root.FedexInvoice = factory(root);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  // MARK: - Numbers

  function parseNumber(value) {
    if (value == null || value === "") return null;
    if (typeof value === "number") {
      return Number.isFinite(value) ? value : null;
    }
    var text = String(value).trim().replace(/[$,]/g, "");
    if (!text) return null;
    var number = Number(text);
    return Number.isFinite(number) ? number : null;
  }

  function formatDate(value) {
    var text = String(value || "").trim();
    if (/^\d{8}$/.test(text)) {
      return text.slice(0, 4) + "-" + text.slice(4, 6) + "-" + text.slice(6, 8);
    }
    return text;
  }

  // MARK: - Raw tables

  function parseCsv(text) {
    var rows = [];
    var row = [];
    var field = "";
    var inQuotes = false;
    var i = 0;
    if (text.charCodeAt(0) === 0xfeff) {
      i = 1;
    }
    while (i < text.length) {
      var ch = text[i];
      if (inQuotes) {
        if (ch === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i += 2;
            continue;
          }
          inQuotes = false;
          i += 1;
          continue;
        }
        field += ch;
        i += 1;
        continue;
      }
      if (ch === '"') {
        inQuotes = true;
        i += 1;
        continue;
      }
      if (ch === ",") {
        row.push(field);
        field = "";
        i += 1;
        continue;
      }
      if (ch === "\n") {
        row.push(field);
        rows.push(row);
        row = [];
        field = "";
        i += 1;
        continue;
      }
      if (ch === "\r") {
        i += 1;
        continue;
      }
      field += ch;
      i += 1;
    }
    if (field.length || row.length) {
      row.push(field);
      rows.push(row);
    }
    return rows.filter(function (item) {
      return item.some(function (cellValue) {
        return String(cellValue || "").trim() !== "";
      });
    });
  }

  function sheetToRows(sheet) {
    return root.XLSX.utils.sheet_to_json(sheet, {
      header: 1,
      raw: false,
      defval: "",
      blankrows: false,
    });
  }

  function xmlToRows(text) {
    var doc = new DOMParser().parseFromString(text, "text/xml");
    if (doc.querySelector("parsererror")) {
      throw new Error("The XML file could not be read.");
    }
    var tableRows = doc.querySelectorAll("Row, row");
    if (tableRows.length) {
      var rows = [];
      tableRows.forEach(function (xmlRow) {
        var cells = xmlRow.querySelectorAll("Cell Data, Cell > Data, data, td");
        if (!cells.length) cells = xmlRow.children;
        var row = [];
        Array.prototype.forEach.call(cells, function (cell) {
          row.push((cell.textContent || "").trim());
        });
        if (row.some(Boolean)) rows.push(row);
      });
      if (rows.length >= 2) return rows;
    }
    throw new Error(
      "This XML file is not a row/column export. Export the FedEx invoice as CSV instead."
    );
  }

  // MARK: - Headers

  var HEADER_NAMES = [
    "express or ground tracking id",
    "original customer reference",
    "bill to account number",
    "net charge amount",
    "invoice number",
    "tracking id charge description",
    "recipient name",
  ];

  function looksLikeHeader(row) {
    var cells = (row || []).map(function (value) {
      return String(value || "").trim().toLowerCase();
    });
    var hits = 0;
    HEADER_NAMES.forEach(function (name) {
      if (cells.indexOf(name) >= 0) hits += 1;
    });
    return hits >= 3;
  }

  function headerIndex(headers, names) {
    var wanted = names.map(function (name) {
      return name.toLowerCase();
    });
    for (var i = 0; i < headers.length; i += 1) {
      var header = String(headers[i] || "")
        .trim()
        .toLowerCase();
      if (wanted.indexOf(header) >= 0) return i;
    }
    return -1;
  }

  function cell(row, index) {
    if (index < 0) return "";
    return String(row[index] == null ? "" : row[index]).trim();
  }

  function rowHasValues(row) {
    return (row || []).some(function (value) {
      return String(value || "").trim() !== "";
    });
  }

  // MARK: - Charges and size

  function collectCharges(headers, row) {
    var charges = [];
    var totals = {};
    for (var i = 0; i < headers.length; i += 1) {
      var name = String(headers[i] || "").trim();
      if (name !== "Tracking ID Charge Description") continue;
      var description = cell(row, i);
      var amount = parseNumber(row[i + 1]);
      if (!description) continue;
      charges.push({
        description: description,
        amount: amount == null ? 0 : amount,
      });
      totals[description] = (totals[description] || 0) + (amount == null ? 0 : amount);
    }
    return { list: charges, totals: totals };
  }

  function normalizeChargeName(name) {
    return String(name || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
  }

  function chargeAmount(totals, names) {
    var wanted = {};
    names.forEach(function (name) {
      wanted[normalizeChargeName(name)] = true;
    });
    var sum = 0;
    var found = false;
    Object.keys(totals).forEach(function (name) {
      if (wanted[normalizeChargeName(name)]) {
        found = true;
        sum += totals[name];
      }
    });
    return found ? sum : 0;
  }

  function computeGirth(length, width, height) {
    var dims = [length, width, height].filter(function (value) {
      return value != null;
    });
    if (dims.length !== 3) {
      return { longest: null, girth: null, lengthPlusGirth: null };
    }
    dims.sort(function (a, b) {
      return b - a;
    });
    var longest = dims[0];
    var girth = 2 * dims[1] + 2 * dims[2];
    return {
      longest: longest,
      secondLongest: dims[1],
      girth: girth,
      lengthPlusGirth: longest + girth,
    };
  }

  // MARK: - One billing row

  function normalizeShipment(headers, row, sourceFile, rowNumber) {
    var charges = collectCharges(headers, row);
    var length = parseNumber(cell(row, headerIndex(headers, ["Dim Length"])));
    var width = parseNumber(cell(row, headerIndex(headers, ["Dim Width"])));
    var height = parseNumber(cell(row, headerIndex(headers, ["Dim Height"])));
    var size = computeGirth(length, width, height);
    var tracking = cell(row, headerIndex(headers, ["Express or Ground Tracking ID"]));
    var master = cell(row, headerIndex(headers, ["TDMasterTrackingID"])) || tracking;
    var reference = cell(row, headerIndex(headers, ["Original Customer Reference"]));
    var recipientName = cell(row, headerIndex(headers, ["Recipient Name"]));
    var recipientZip = cell(row, headerIndex(headers, ["Recipient Zip Code"]));
    var netCharge = parseNumber(cell(row, headerIndex(headers, ["Net Charge Amount"]))) || 0;

    return {
      sourceFile: sourceFile,
      rowNumber: rowNumber,
      billToAccount: cell(row, headerIndex(headers, ["Bill to Account Number"])),
      invoiceNumber: cell(row, headerIndex(headers, ["Invoice Number"])),
      invoiceDate: formatDate(cell(row, headerIndex(headers, ["Invoice Date"]))),
      shipmentDate: formatDate(cell(row, headerIndex(headers, ["Shipment Date"]))),
      deliveryDate: formatDate(cell(row, headerIndex(headers, ["POD Delivery Date"]))),
      trackingId: tracking,
      masterTrackingId: master,
      customerReference: reference,
      ref2: cell(row, headerIndex(headers, ["Original Ref#2"])),
      ref3: cell(row, headerIndex(headers, ["Original Ref#3/PO Number"])),
      serviceType: cell(row, headerIndex(headers, ["Service Type"])),
      recipientName: recipientName,
      recipientCompany: cell(row, headerIndex(headers, ["Recipient Company"])),
      recipientAddress1: cell(row, headerIndex(headers, ["Recipient Address Line 1"])),
      recipientAddress2: cell(row, headerIndex(headers, ["Recipient Address Line 2"])),
      recipientCity: cell(row, headerIndex(headers, ["Recipient City"])),
      recipientState: cell(row, headerIndex(headers, ["Recipient State"])),
      recipientZip: recipientZip,
      originalAddress1: cell(row, headerIndex(headers, ["Original Recipient Address Line 1"])),
      originalCity: cell(row, headerIndex(headers, ["Original Recipient City"])),
      originalState: cell(row, headerIndex(headers, ["Original Recipient State"])),
      originalZip: cell(row, headerIndex(headers, ["Original Recipient Zip Code"])),
      netCharge: netCharge,
      actualWeight: parseNumber(cell(row, headerIndex(headers, ["Actual Weight Amount"]))),
      ratedWeight: parseNumber(cell(row, headerIndex(headers, ["Rated Weight Amount"]))),
      dimLength: length,
      dimWidth: width,
      dimHeight: height,
      longestSide: size.longest,
      secondLongest: size.secondLongest,
      lengthPlusGirth: size.lengthPlusGirth,
      charges: charges.list,
      oversizeAmount: chargeAmount(charges.totals, ["Oversize Charge"]),
      additionalHandlingDimension: chargeAmount(charges.totals, [
        "Add'l Handling-Dimension",
        "AHS - Dimensions",
        "AHS-Dimensions",
      ]),
      additionalHandlingWeight: chargeAmount(charges.totals, [
        "Add'l Handling-Weight",
        "AHS - Weight",
        "AHS-Weight",
      ]),
      isPickup: Object.keys(charges.totals).some(function (name) {
        return /regularly scheduled pickup|on-call pickup|weekly pickup/i.test(name);
      }),
    };
  }

  function invoiceError(sourceFile) {
    return (
      sourceFile +
      " does not look like a FedEx invoice export. Use the CSV from FedEx Billing."
    );
  }

  function rowsToShipments(rows, sourceFile) {
    if (!rows.length) {
      throw new Error(sourceFile + " is empty.");
    }
    var shipments = [];
    var r = 0;
    while (r < rows.length) {
      while (r < rows.length && !looksLikeHeader(rows[r])) {
        r += 1;
      }
      if (r >= rows.length) break;
      var headers = rows[r].map(function (value) {
        return String(value || "").trim();
      });
      r += 1;
      if (
        headerIndex(headers, ["Express or Ground Tracking ID"]) < 0 &&
        headerIndex(headers, ["Net Charge Amount"]) < 0
      ) {
        continue;
      }
      while (r < rows.length && !looksLikeHeader(rows[r])) {
        var row = rows[r];
        var rowNumber = r + 1;
        r += 1;
        if (!rowHasValues(row)) continue;
        shipments.push(normalizeShipment(headers, row, sourceFile, rowNumber));
      }
    }
    if (!shipments.length) {
      throw new Error(invoiceError(sourceFile));
    }
    return shipments;
  }

  // MARK: - Public

  function parseTextFile(text, sourceFile) {
    var trimmed = text.replace(/^\uFEFF/, "").trim();
    if (!trimmed) throw new Error(sourceFile + " is empty.");
    if (trimmed.charAt(0) === "<") {
      return rowsToShipments(xmlToRows(trimmed), sourceFile);
    }
    return rowsToShipments(parseCsv(text), sourceFile);
  }

  function parseWorkbook(workbook, sourceFile) {
    var names = workbook.SheetNames || [];
    if (!names.length) throw new Error(sourceFile + " has no worksheets.");
    var shipments = [];
    names.forEach(function (name) {
      var rows = sheetToRows(workbook.Sheets[name]);
      if (!rows.length) return;
      try {
        var label = names.length > 1 ? sourceFile + " [" + name + "]" : sourceFile;
        shipments = shipments.concat(rowsToShipments(rows, label));
      } catch (error) {
        // Cover / summary sheets in a multi-account workbook are not invoice rows.
      }
    });
    if (!shipments.length) {
      throw new Error(invoiceError(sourceFile));
    }
    return shipments;
  }

  function readFile(file) {
    var name = file.name || "upload";
    var lower = name.toLowerCase();
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () {
        reject(new Error("Could not read " + name));
      };
      if (/\.xlsx?$/.test(lower)) {
        reader.onload = function () {
          try {
            var workbook = root.XLSX.read(reader.result, { type: "array" });
            resolve(parseWorkbook(workbook, name));
          } catch (error) {
            reject(error);
          }
        };
        reader.readAsArrayBuffer(file);
        return;
      }
      reader.onload = function () {
        try {
          resolve(parseTextFile(String(reader.result || ""), name));
        } catch (error) {
          reject(error);
        }
      };
      reader.readAsText(file);
    });
  }

  return {
    parseWorkbook: parseWorkbook,
    parseTextFile: parseTextFile,
    readFile: readFile,
  };
});
