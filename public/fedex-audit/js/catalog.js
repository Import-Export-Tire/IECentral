(function (root) {
  "use strict";

  // From Tire Size and Weight Calc.xlsx (Sheet1). Don't make up a DIM formula.
  // Height  E5 = ROUND(A5*(B5/50)/25.4 + C5, 1)   Section / Aspect / Rim → OD
  // Length  F5 = ROUND(A5*(B5/50)/25.4 + C5, 1)   same as Height (the other OD)
  // Width   G5 = ROUND(A5/25.4, 1)                Section mm → inches
  // Width Pair H5 = G5*2
  // Weight Single E8 = ROUND(E5*F5*G5/200, 0)
  // Weight Bundle E11 = ROUND(E5*F5*(G5*2)/200, 0)
  // Pair packs also use 2 × seller filed weight for the scale-weight extras.
  // Seller dumps already store Overall Diameter and Section Width in inches.
  // A tire is round: FedEx bills L and W as the two diameters and H as how
  // thick it sits (section width, or pair width). Excel named that thin side
  // "Width"; FedEx names it Height. Same three numbers, FedEx orientation.

  function compactId(value) {
    return String(value || "")
      .trim()
      .toUpperCase()
      .replace(/[\[\]]+$/g, "")
      .replace(/\s+/g, "")
      .replace(/_[ANT]$/, "");
  }

  function qtyFromReference(value) {
    var text = String(value || "").trim();
    var parens = text.match(/\((\d+)\)\s*$/);
    if (parens) return Number(parens[1]);
    return null;
  }

  function qtyFromLabel(value) {
    var match = String(value || "")
      .trim()
      .match(/^(\d+)\s*[-–]/);
    if (!match) return null;
    var qty = Number(match[1]);
    if (qty >= 1 && qty <= 8) return qty;
    return null;
  }

  function qtyFromShipment(shipment) {
    var fromLabel =
      qtyFromLabel(shipment && shipment.recipientCompany) ||
      qtyFromLabel(shipment && shipment.recipientName);
    if (fromLabel) return fromLabel;
    return qtyFromReference(shipment && shipment.customerReference);
  }

  function sortDesc3(a, b, c) {
    return [a, b, c].sort(function (x, y) {
      return y - x;
    });
  }

  function sidesDelta(a, b) {
    return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  }

  // One FedEx tracking ID is one carton. A double is two tires stacked
  // (OD × OD × 2×section width). Labels often print "2-BRAND SIZE". SKU
  // suffixes like -2 are part numbers, not pack qty. After a shift, billed
  // height runs taller than 2×SW while two sides still sit near OD.
  function billedSides(shipment) {
    if (
      !shipment ||
      shipment.dimLength == null ||
      shipment.dimWidth == null ||
      shipment.dimHeight == null
    ) {
      return null;
    }
    return sortDesc3(shipment.dimLength, shipment.dimWidth, shipment.dimHeight);
  }

  function odHits(shipment, row) {
    return [shipment.dimLength, shipment.dimWidth, shipment.dimHeight].filter(
      function (side) {
        return Math.abs(side - row.od) <= 2.5;
      }
    ).length;
  }

  function looksLikeSingle(shipment, row) {
    var billed = billedSides(shipment);
    if (!billed || !row || row.od == null || row.sw == null) return false;
    if (odHits(shipment, row) < 2) return false;
    return Math.abs(billed[2] - row.sw) <= 2.5;
  }

  function looksLikePair(shipment, row) {
    var billed = billedSides(shipment);
    if (!billed || !row || row.od == null || row.sw == null) return false;
    var pairHeight = row.sw * 2;
    if (pairHeight < row.sw + 3) return false;
    if (odHits(shipment, row) < 2) return false;
    var thin = billed[2];
    if (Math.abs(thin - pairHeight) > 2.5) return false;
    if (Math.abs(thin - row.sw) < 4) return false;
    return (
      sidesDelta(billed, sortDesc3(row.od, row.od, pairHeight)) <=
      sidesDelta(billed, sortDesc3(row.od, row.od, row.sw))
    );
  }

  function looksLikeShiftedPair(shipment, row) {
    if (looksLikePair(shipment, row)) return false;
    var billed = billedSides(shipment);
    if (!billed || !row || row.od == null || row.sw == null) return false;
    var pairHeight = row.sw * 2;
    if (pairHeight < row.sw + 3) return false;
    var thin = billed[2];
    if (thin < row.sw + 4) return false;
    if (odHits(shipment, row) < 1) return false;
    var dPair = sidesDelta(billed, sortDesc3(row.od, row.od, pairHeight));
    var dSingle = sidesDelta(billed, sortDesc3(row.od, row.od, row.sw));
    if (thin >= pairHeight + 2.5 && odHits(shipment, row) >= 2) return true;
    if (dPair + 3 <= dSingle && odHits(shipment, row) >= 2) return true;
    if (qtyFromShipment(shipment) === 2 && !looksLikeSingle(shipment, row) && dPair < dSingle) {
      return true;
    }
    return false;
  }

  function packQty(shipment, row) {
    if (looksLikePair(shipment, row) || looksLikeShiftedPair(shipment, row)) return 2;
    if (qtyFromShipment(shipment) === 2 && !looksLikeSingle(shipment, row)) return 2;
    return 1;
  }

  function stripQty(value) {
    return String(value || "")
      .trim()
      .replace(/\s*\(\d+\)\s*$/, "")
      .replace(/-\d+$/, "");
  }

  function joinKeysFromValue(value) {
    var keys = [];
    function add(raw) {
      var key = compactId(raw);
      if (key && keys.indexOf(key) < 0) keys.push(key);
    }
    var trimmed = String(value || "").trim();
    if (!trimmed) return keys;
    add(trimmed);
    add(stripQty(trimmed));
    var noQty = stripQty(trimmed);
    var parts = noQty.split(/\s+/);
    if (parts.length >= 2 && /^[A-Za-z]{1,3}$/.test(parts[0])) {
      add(parts.slice(1).join(" "));
    }
    if (parts.length) add(parts[parts.length - 1]);
    return keys;
  }

  function keysFromShipment(shipment) {
    var keys = [];
    function merge(list) {
      (list || []).forEach(function (key) {
        if (key && keys.indexOf(key) < 0) keys.push(key);
      });
    }
    merge(joinKeysFromValue(shipment && shipment.customerReference));
    merge(joinKeysFromValue(shipment && shipment.ref2));
    merge(joinKeysFromValue(shipment && shipment.ref3));
    return keys;
  }

  function cartonFromRow(row, qty) {
    if (!row || row.od == null || row.sw == null) return null;
    var pieces = qty && qty > 0 ? qty : 1;
    var pair = pieces >= 2;
    var length = row.od;
    var width = row.od;
    var height = pair ? row.sw * 2 : row.sw;
    var volume = length * width * height;
    var unitWeight = row.weight;
    return {
      dimLength: length,
      dimWidth: width,
      dimHeight: height,
      weight: unitWeight == null ? null : unitWeight * (pair ? 2 : 1),
      volume: volume,
      dimWeight: Math.round(volume / 200),
      pair: pair,
      qty: pair ? 2 : 1,
    };
  }

  function indexFromJson(payload) {
    var items = (payload && payload.items) || [];
    var byKey = {};
    items.forEach(function (row, index) {
      var rec = {
        key: row.k,
        itemId: row.id,
        seller: row.s,
        weight: row.w,
        od: row.od,
        sw: row.sw,
        conflict: !!row.c,
      };
      items[index] = rec;
      if (!byKey[rec.key]) byKey[rec.key] = [];
      byKey[rec.key].push(rec);
    });
    return {
      version: payload && payload.version,
      sources: (payload && payload.sources) || [],
      count: items.length,
      byKey: byKey,
      items: items,
    };
  }

  function lookup(index, shipment) {
    if (!index || !index.byKey) {
      return { status: "no_catalog", matches: [], keys: [] };
    }
    var keys = keysFromShipment(shipment);
    var matches = [];
    var seen = {};
    keys.forEach(function (key) {
      var hits = index.byKey[key] || [];
      hits.forEach(function (row) {
        var id = row.seller + "|" + row.itemId;
        if (seen[id]) return;
        seen[id] = true;
        matches.push(row);
      });
    });
    if (!keys.length) return { status: "no_reference", matches: [], keys: keys };
    if (!matches.length) return { status: "unmatched", matches: [], keys: keys };
    if (matches.length > 1 || (matches[0] && matches[0].conflict)) {
      return { status: "ambiguous", matches: matches, keys: keys };
    }
    return { status: "matched", matches: matches, keys: keys, row: matches[0] };
  }

  function emptyIndex() {
    return { version: 0, sources: [], count: 0, byKey: {}, items: [] };
  }

  root.FedexCatalog = {
    compactId: compactId,
    qtyFromReference: qtyFromReference,
    qtyFromLabel: qtyFromLabel,
    qtyFromShipment: qtyFromShipment,
    looksLikePair: looksLikePair,
    looksLikeShiftedPair: looksLikeShiftedPair,
    looksLikeSingle: looksLikeSingle,
    packQty: packQty,
    joinKeysFromValue: joinKeysFromValue,
    keysFromShipment: keysFromShipment,
    cartonFromRow: cartonFromRow,
    indexFromJson: indexFromJson,
    lookup: lookup,
    emptyIndex: emptyIndex,
  };
})(typeof window !== "undefined" ? window : globalThis);
