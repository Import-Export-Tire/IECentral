(function (root) {
  "use strict";

  var TIRE_SHIFT_INCHES = 3;
  var OVERSIZE_LENGTH = 96;
  var OVERSIZE_LENGTH_PLUS_GIRTH = 130;
  var OVERSIZE_VOLUME = 17280;
  var OVERSIZE_WEIGHT = 110;
  var AHS_LENGTH = 48;
  var AHS_SECOND = 30;
  var AHS_GIRTH = 105;
  var AHS_VOLUME = 10368;
  var AHS_WEIGHT = 50;

  var FLAG_GUIDANCE = {
    catalog_weight: {
      queue: "dispute",
      action: "Dispute Additional Handling-Weight. The seller catalog weight given to FedEx is 50 lb or less.",
      check: "Compare billed actual weight to the catalog weight we filed with FedEx.",
      file: "Dispute Add'l Handling-Weight or AHS - Weight. In FedEx Billing choose Weight and enter the catalog weight.",
    },
    catalog_dimension: {
      queue: "dispute",
      action: "Dispute Additional Handling-Dimension. Our catalog carton does not meet FedEx’s size rule.",
      check: "Compare billed L × W × H to our catalog carton (OD × OD × width).",
      file: "Dispute Add'l Handling-Dimension or AHS - Dimensions. In FedEx Billing choose Dimensions and enter the catalog carton size.",
    },
    catalog_double: {
      queue: "review",
      action: "Two tires in this carton. Dispute using the catalog double size if the extra should not have been billed.",
      check: "Confirm two tires were stacked (OD × OD × 2×width). Doubles can shift in transit, so check billed size against that pair.",
      file: "Dispute the size extra. In FedEx Billing choose Dimensions and enter the catalog double carton (two stacked tires).",
    },
    catalog_double_shift: {
      queue: "dispute",
      action: "Looks like a double pack that shifted in transit. Dispute using the catalog pair carton, not the remeasured size.",
      check: "Compare billed L × W × H to catalog OD × OD × 2×width. A taller or racked carton is a tire shift.",
      file: "Dispute the size extra. In FedEx Billing choose Dimensions and enter the catalog double carton (two stacked tires).",
    },
    catalog_oversize: {
      queue: "dispute",
      action: "Dispute Oversize. Our catalog carton is under FedEx’s oversize rule.",
      check: "Compare billed L × W × H to our catalog carton (OD × OD × width).",
      file: "Dispute Oversize. In FedEx Billing choose Dimensions and enter the catalog carton size.",
    },
  };

  function guidanceFor(id, disputeAmount) {
    var guide = FLAG_GUIDANCE[id] || {
      queue: "review",
      action: "Dispute this billed extra.",
      check: "Confirm this extra should not have been billed.",
      file: "Dispute this billed extra in FedEx Billing.",
    };
    var queue = guide.queue;
    if (disputeAmount > 0 && guide.queue !== "review") {
      queue = "dispute";
    }
    return {
      queue: queue,
      action: guide.action,
      check: guide.check || "Confirm this extra should not have been billed.",
      file: guide.file || "Dispute this billed extra in FedEx Billing.",
    };
  }

  function money(value) {
    return Math.round((value || 0) * 100) / 100;
  }

  function cubicVolume(shipment) {
    if (
      shipment.dimLength == null ||
      shipment.dimWidth == null ||
      shipment.dimHeight == null
    ) {
      return null;
    }
    return shipment.dimLength * shipment.dimWidth * shipment.dimHeight;
  }

  function oversizeHits(shipment) {
    var longest = shipment.longestSide;
    var girth = shipment.lengthPlusGirth;
    var volume = cubicVolume(shipment);
    var weight = shipment.actualWeight;
    var longestHit = longest != null && longest > OVERSIZE_LENGTH;
    var girthHit = girth != null && girth > OVERSIZE_LENGTH_PLUS_GIRTH;
    var volumeHit = volume != null && volume > OVERSIZE_VOLUME;
    var weightHit = weight != null && weight > OVERSIZE_WEIGHT;
    var qualifies = longestHit || girthHit || volumeHit || weightHit;
    return {
      longest: longest,
      girth: girth,
      volume: volume,
      weight: weight,
      longestHit: longestHit,
      girthHit: girthHit,
      volumeHit: volumeHit,
      weightHit: weightHit,
      qualifies: qualifies,
    };
  }

  function sortedSides(shipment) {
    var dims = [shipment.dimLength, shipment.dimWidth, shipment.dimHeight].filter(
      function (value) {
        return value != null;
      }
    );
    if (dims.length !== 3) {
      return { longest: shipment.longestSide, second: shipment.secondLongest };
    }
    dims.sort(function (a, b) {
      return b - a;
    });
    return { longest: dims[0], second: dims[1] };
  }

  function ahsHits(shipment) {
    var sides = sortedSides(shipment);
    var longest = sides.longest;
    var second = sides.second;
    var girth = shipment.lengthPlusGirth;
    var volume = cubicVolume(shipment);
    var longestHit = longest != null && longest > AHS_LENGTH;
    var secondHit = second != null && second > AHS_SECOND;
    var girthHit = girth != null && girth > AHS_GIRTH;
    var volumeHit = volume != null && volume > AHS_VOLUME;
    var qualifies = longestHit || secondHit || girthHit || volumeHit;
    return {
      longest: longest,
      second: second,
      girth: girth,
      volume: volume,
      longestHit: longestHit,
      secondHit: secondHit,
      girthHit: girthHit,
      volumeHit: volumeHit,
      qualifies: qualifies,
    };
  }

  function flag(shipment, spec) {
    var guide = guidanceFor(spec.id, spec.disputeAmount || 0);
    var queue = spec.queue || guide.queue;
    if (spec.proof === "missing") queue = "review";
    return {
      id: spec.id,
      severity: spec.severity,
      title: spec.title,
      reason: spec.reason,
      action: spec.action || guide.action,
      check: spec.check || guide.check,
      file: spec.file || guide.file,
      queue: queue,
      proof: spec.proof || (queue === "review" ? "missing" : "invoice"),
      disputeAmount: money(spec.disputeAmount || 0),
      trackingId: shipment.trackingId,
      customerReference: shipment.customerReference,
      recipientName: shipment.recipientName,
      invoiceNumber: shipment.invoiceNumber,
      billToAccount: shipment.billToAccount,
      netCharge: shipment.netCharge,
      catalog: spec.catalog || null,
      compare: spec.compare || null,
    };
  }

  function dimTuple(shipment) {
    if (
      shipment.dimLength == null ||
      shipment.dimWidth == null ||
      shipment.dimHeight == null
    ) {
      return null;
    }
    return [shipment.dimLength, shipment.dimWidth, shipment.dimHeight];
  }

  function sortedDesc(tuple) {
    return tuple.slice().sort(function (a, b) {
      return b - a;
    });
  }

  function maxDimDelta(a, b) {
    return Math.max(
      Math.abs(a[0] - b[0]),
      Math.abs(a[1] - b[1]),
      Math.abs(a[2] - b[2])
    );
  }

  function compareTable(shipment, carton, row) {
    return {
      fedex: {
        length: shipment.dimLength,
        width: shipment.dimWidth,
        height: shipment.dimHeight,
        actualWeight: shipment.actualWeight,
        ratedWeight: shipment.ratedWeight,
        longest: shipment.longestSide,
        girth: shipment.lengthPlusGirth,
      },
      ours: carton
        ? {
            length: carton.dimLength,
            width: carton.dimWidth,
            height: carton.dimHeight,
            weight: carton.weight,
            dimWeight: carton.dimWeight,
            seller: row && row.seller,
            itemId: row && row.itemId,
            od: row && row.od,
            sw: row && row.sw,
            pair: !!carton.pair,
            shifted: !!carton.shifted,
            meetsDimension: !!carton.meetsDimension,
            meetsOversize: !!carton.meetsOversize,
          }
        : null,
    };
  }

  function catalogQty(shipment, row) {
    if (root.FedexCatalog && root.FedexCatalog.packQty) {
      return root.FedexCatalog.packQty(shipment, row);
    }
    return 1;
  }

  function shipFromCarton(carton) {
    var ourShip = {
      dimLength: carton.dimLength,
      dimWidth: carton.dimWidth,
      dimHeight: carton.dimHeight,
      longestSide: Math.max(carton.dimLength, carton.dimWidth, carton.dimHeight),
      lengthPlusGirth:
        Math.max(carton.dimLength, carton.dimWidth, carton.dimHeight) +
        2 *
          (carton.dimLength + carton.dimWidth + carton.dimHeight -
            Math.max(carton.dimLength, carton.dimWidth, carton.dimHeight)),
      actualWeight: carton.weight,
    };
    var sides = [ourShip.dimLength, ourShip.dimWidth, ourShip.dimHeight].sort(
      function (a, b) {
        return b - a;
      }
    );
    ourShip.secondLongest = sides[1];
    ourShip.longestSide = sides[0];
    return ourShip;
  }

  function audit(shipments, catalogIndex) {
    var flagsByRow = shipments.map(function () {
      return [];
    });
    var catalog =
      catalogIndex ||
      (root.FedexCatalog && root.FedexCatalog.emptyIndex
        ? root.FedexCatalog.emptyIndex()
        : { byKey: {} });

    function add(index, spec) {
      flagsByRow[index].push(flag(shipments[index], spec));
    }

    if (catalog && catalog.count) {
      shipments.forEach(function (shipment, index) {
        if (shipment.isPickup) return;
        var sizeExtra =
          (shipment.oversizeAmount || 0) +
          (shipment.additionalHandlingDimension || 0) +
          (shipment.additionalHandlingWeight || 0);
        if (!(sizeExtra > 0)) return;
        var found = root.FedexCatalog
          ? root.FedexCatalog.lookup(catalog, shipment)
          : { status: "no_catalog", matches: [], keys: [] };
        shipment.catalogLookup = found;
        if (found.status !== "matched" || !found.row) return;
        var qty = catalogQty(shipment, found.row);
        var carton = root.FedexCatalog.cartonFromRow(found.row, qty);
        if (!carton) return;
        var ourShip = shipFromCarton(carton);
        var displayAhs = ahsHits(ourShip);
        var displayOs = oversizeHits(ourShip);
        var billed = dimTuple(shipment);
        var pairSides = sortedDesc([
          carton.dimLength,
          carton.dimWidth,
          carton.dimHeight,
        ]);
        var shifted =
          !!carton.pair &&
          !!billed &&
          maxDimDelta(sortedDesc(billed), pairSides) > TIRE_SHIFT_INCHES;
        carton.meetsDimension = !!displayAhs.qualifies;
        carton.meetsOversize = !!displayOs.qualifies;
        carton.shifted = shifted;
        shipment.catalogCarton = carton;
        shipment.catalogRow = found.row;
        shipment.packType = carton.pair ? "double" : "single";
        shipment.packShifted = shifted;
        var compare = compareTable(shipment, carton, found.row);
        if (
          (shipment.additionalHandlingWeight || 0) > 0 &&
          carton.weight != null &&
          carton.weight <= AHS_WEIGHT
        ) {
          add(index, {
            id: "catalog_weight",
            severity: "high",
            title: "Catalog weight under Additional Handling-Weight rule",
            reason:
              "Add'l Handling-Weight $" +
              shipment.additionalHandlingWeight.toFixed(2) +
              " was billed. Seller " +
              found.row.seller +
              " Item ID " +
              found.row.itemId +
              " was filed with FedEx at " +
              carton.weight +
              " lb" +
              (carton.pair ? " (double, 2 tires)" : "") +
              " (50 lb rule). Billed actual weight is " +
              (shipment.actualWeight != null ? shipment.actualWeight + " lb" : "not listed") +
              ".",
            disputeAmount: shipment.additionalHandlingWeight,
            proof: "catalog",
            catalog: found.row,
            compare: compare,
          });
        }
        if ((shipment.oversizeAmount || 0) > 0 && (!displayOs.qualifies || carton.pair)) {
          add(index, {
            id: "catalog_oversize",
            severity: "high",
            title: "Catalog carton under Oversize rule",
            reason:
              "Oversize $" +
              shipment.oversizeAmount.toFixed(2) +
              " was billed. Our catalog carton " +
              carton.dimLength +
              " × " +
              carton.dimWidth +
              " × " +
              carton.dimHeight +
              " in" +
              (carton.pair ? " (double, 2 tires)" : "") +
              (shifted ? ". Billed size is larger than that pair." : "") +
              ".",
            disputeAmount: shipment.oversizeAmount,
            proof: "catalog",
            catalog: found.row,
            compare: compare,
          });
        }
        if (
          (shipment.additionalHandlingDimension || 0) > 0 &&
          (!displayAhs.qualifies || carton.pair)
        ) {
          add(index, {
            id: "catalog_dimension",
            severity: "high",
            title: "Catalog carton under Additional Handling-Dimension rule",
            reason:
              "Add'l Handling-Dimension $" +
              shipment.additionalHandlingDimension.toFixed(2) +
              " was billed. Our catalog carton " +
              carton.dimLength +
              " × " +
              carton.dimWidth +
              " × " +
              carton.dimHeight +
              " in" +
              (carton.pair ? " (double, 2 tires)" : "") +
              (shifted ? ". Billed size is larger than that pair." : "") +
              ".",
            disputeAmount: shipment.additionalHandlingDimension,
            proof: "catalog",
            catalog: found.row,
            compare: compare,
          });
        }
      });
    }

    var flaggedShipments = [];
    var allFlags = [];
    shipments.forEach(function (shipment, index) {
      var flags = uniqueFlags(flagsByRow[index]).filter(function (item) {
        return (item.disputeAmount || 0) > 0 && item.proof === "catalog";
      });
      flags.forEach(function (item) {
        allFlags.push(item);
      });
      var proven = flags.filter(function (item) {
        return item.proof === "catalog";
      });
      var disputeAmount = proven.reduce(function (sum, item) {
        return sum + (item.disputeAmount || 0);
      }, 0);
      var primary = primaryFlag(flags);
      var queue = shipmentQueue(flags);
      flaggedShipments.push(
        Object.assign({}, shipment, {
          flags: flags,
          catalogRow: shipment.catalogRow || (flags[0] && flags[0].catalog) || null,
          catalogCarton: shipment.catalogCarton || null,
          catalogLookup: shipment.catalogLookup || null,
          packType: shipment.packType || "",
          packShifted: !!shipment.packShifted,
          flagLabels: flags
            .map(function (item) {
              return item.title;
            })
            .join(" | "),
          flagIds: flags
            .map(function (item) {
              return item.id;
            })
            .filter(function (value, i, list) {
              return list.indexOf(value) === i;
            }),
          highestSeverity: highestSeverity(flags),
          disputeAmount: money(disputeAmount),
          proof: proven.length ? "proven" : "",
          queue: queue,
          nextStep: primary ? primary.action : "",
          nextCheck: flags
            .map(function (item) {
              return item.check;
            })
            .filter(Boolean)
            .filter(function (value, i, list) {
              return list.indexOf(value) === i;
            })
            .join(" "),
          fileHow: flags
            .filter(function (item) {
              return (item.disputeAmount || 0) > 0 && item.queue !== "cleanup";
            })
            .map(function (item) {
              return item.file;
            })
            .filter(Boolean)
            .filter(function (value, i, list) {
              return list.indexOf(value) === i;
            })
            .join(" "),
        })
      );
    });

    flaggedShipments.sort(compareShipments);
    allFlags.sort(compareFlags);

    return {
      shipments: flaggedShipments,
      flags: allFlags,
      summary: buildSummary(flaggedShipments, allFlags),
    };
  }

  function uniqueFlags(flags) {
    var seen = {};
    return flags.filter(function (item) {
      var key = item.id + "|" + item.reason;
      if (seen[key]) return false;
      seen[key] = true;
      return true;
    });
  }

  function severityRank(severity) {
    if (severity === "high") return 0;
    if (severity === "medium") return 1;
    if (severity === "low") return 2;
    return 3;
  }

  function queueRank(queue) {
    if (queue === "dispute") return 0;
    if (queue === "review") return 1;
    return 2;
  }

  function primaryFlag(flags) {
    return flags.slice().sort(compareFlags)[0] || null;
  }

  function shipmentQueue(flags) {
    if (flags.some(function (item) { return item.queue === "dispute"; })) {
      return "dispute";
    }
    if (flags.some(function (item) { return item.queue === "review"; })) {
      return "review";
    }
    return flags.length ? "cleanup" : "";
  }

  function compareFlags(a, b) {
    if (queueRank(a.queue) !== queueRank(b.queue)) {
      return queueRank(a.queue) - queueRank(b.queue);
    }
    if (b.disputeAmount !== a.disputeAmount) return b.disputeAmount - a.disputeAmount;
    if (severityRank(a.severity) !== severityRank(b.severity)) {
      return severityRank(a.severity) - severityRank(b.severity);
    }
    return String(a.trackingId || "").localeCompare(String(b.trackingId || ""));
  }

  function compareShipments(a, b) {
    var aFlagged = a.flags && a.flags.length ? 0 : 1;
    var bFlagged = b.flags && b.flags.length ? 0 : 1;
    if (aFlagged !== bFlagged) return aFlagged - bFlagged;
    if (queueRank(a.queue) !== queueRank(b.queue)) {
      return queueRank(a.queue) - queueRank(b.queue);
    }
    if (b.disputeAmount !== a.disputeAmount) return b.disputeAmount - a.disputeAmount;
    if (severityRank(a.highestSeverity) !== severityRank(b.highestSeverity)) {
      return severityRank(a.highestSeverity) - severityRank(b.highestSeverity);
    }
    var masterA = a.masterTrackingId || a.trackingId || "";
    var masterB = b.masterTrackingId || b.trackingId || "";
    if (masterA !== masterB) return String(masterA).localeCompare(String(masterB));
    return String(a.trackingId || "").localeCompare(String(b.trackingId || ""));
  }

  function highestSeverity(flags) {
    if (flags.some(function (item) {
      return item.severity === "high";
    })) {
      return "high";
    }
    if (flags.some(function (item) {
      return item.severity === "medium";
    })) {
      return "medium";
    }
    if (flags.length) return "low";
    return "";
  }

  function buildSummary(shipments, flags) {
    var flagged = shipments.filter(function (item) {
      return item.flags.length;
    });
    var byRule = {};
    flags.forEach(function (item) {
      if (!byRule[item.id]) {
        byRule[item.id] = {
          id: item.id,
          title: item.title,
          count: 0,
          disputeAmount: 0,
        };
      }
      byRule[item.id].count += 1;
      byRule[item.id].disputeAmount = money(
        byRule[item.id].disputeAmount + item.disputeAmount
      );
    });
    var sizeExtraCount = 0;
    var catalogMatched = 0;
    var extrasStand = 0;
    var joinMiss = 0;
    var refuteSingle = 0;
    var refuteDouble = 0;
    shipments.forEach(function (item) {
      if (item.isPickup) return;
      var sizeExtra =
        (item.oversizeAmount || 0) +
        (item.additionalHandlingDimension || 0) +
        (item.additionalHandlingWeight || 0);
      if (!(sizeExtra > 0)) return;
      sizeExtraCount += 1;
      var status = item.catalogLookup && item.catalogLookup.status;
      if (status === "matched") {
        catalogMatched += 1;
        var listed =
          item.flags &&
          item.flags.length &&
          ((item.disputeAmount || 0) > 0 || item.packType === "double");
        if (listed) {
          if (item.packType === "double") refuteDouble += 1;
          else refuteSingle += 1;
        } else {
          extrasStand += 1;
        }
      } else {
        joinMiss += 1;
      }
    });
    var net = shipments.reduce(function (sum, item) {
      return sum + (item.netCharge || 0);
    }, 0);
    var invoices = {};
    var accounts = {};
    shipments.forEach(function (item) {
      if (item.invoiceNumber) invoices[item.invoiceNumber] = true;
      var accountKey = item.billToAccount || "(no account)";
      if (!accounts[accountKey]) {
        accounts[accountKey] = {
          account: item.billToAccount || "",
          packageCount: 0,
          flaggedCount: 0,
          invoiceCount: 0,
          invoices: {},
          netCharge: 0,
          disputeAmount: 0,
        };
      }
      var account = accounts[accountKey];
      account.packageCount += 1;
      account.netCharge = money(account.netCharge + (item.netCharge || 0));
      if (item.invoiceNumber) account.invoices[item.invoiceNumber] = true;
      if (item.flags && item.flags.length) {
        account.flaggedCount += 1;
        account.disputeAmount = money(
          account.disputeAmount + (item.disputeAmount || 0)
        );
      }
    });
    var accountList = Object.keys(accounts)
      .map(function (key) {
        var account = accounts[key];
        account.invoiceCount = Object.keys(account.invoices).length;
        delete account.invoices;
        return account;
      })
      .sort(function (a, b) {
        return b.packageCount - a.packageCount;
      });
    return {
      packageCount: shipments.length,
      sizeExtraCount: sizeExtraCount,
      catalogMatched: catalogMatched,
      extrasStand: extrasStand,
      joinMiss: joinMiss,
      refuteSingle: refuteSingle,
      refuteDouble: refuteDouble,
      flaggedCount: flagged.length,
      flagCount: flags.length,
      invoiceCount: Object.keys(invoices).length,
      accountCount: accountList.length,
      accounts: accountList,
      netCharge: money(net),
      disputeAmount: money(
        flags
          .filter(function (item) {
            return item.proof === "catalog";
          })
          .reduce(function (sum, item) {
            return sum + item.disputeAmount;
          }, 0)
      ),
      byRule: Object.keys(byRule)
        .map(function (id) {
          return byRule[id];
        })
        .sort(function (a, b) {
          return b.disputeAmount - a.disputeAmount || b.count - a.count;
        }),
    };
  }

  root.FedexAudit = {
    audit: audit,
  };
})(typeof window !== "undefined" ? window : globalThis);
