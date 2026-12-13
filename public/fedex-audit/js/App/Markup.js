/**
 * Expanded-row HTML: proof table and FedEx Billing paste fields.
 */
window.FedexApp = window.FedexApp || { queue: [] };
FedexApp.queue.push(function (app) {
  "use strict";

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
    var extra = app.extraFilingLabel(flag.id);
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
    var extraName = flag.id === "catalog_oversize" ? "Oversize" : extra;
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
      app.escapeHtml(label) +
      '</span><input class="proof-fbo-value" type="text" readonly value="' +
      app.escapeHtml(String(value)) +
      '" /></label>'
    );
  }

  function fboNotesField(value) {
    if (!value) return "";
    return (
      '<label class="proof-fbo-line"><span class="proof-fbo-label">Notes to paste</span>' +
      '<textarea class="proof-fbo-value proof-fbo-notes" readonly rows="3">' +
      app.escapeHtml(value) +
      "</textarea></label>"
    );
  }

  function fboCopyHtml(flag, ours) {
    var type = app.extraFilingLabel(flag.id);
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
    var extraName = app.extraFilingLabel(id);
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
      app.escapeHtml(extraName) +
      " " +
      app.escapeHtml(app.money.format(flag.disputeAmount || item.disputeAmount || 0)) +
      "</p>" +
      '<table class="proof-table"><caption>' +
      app.escapeHtml(rule) +
      "</caption><thead><tr>" +
      '<th scope="col">Measure</th>' +
      '<th scope="col" class="proof-col-theirs">FedEx (theirs)</th>' +
      '<th scope="col" class="proof-col-ours">Ours</th>' +
      "</tr></thead><tbody>" +
      rows
        .map(function (cells) {
          return (
            '<tr><th scope="row">' +
            app.escapeHtml(cells[0]) +
            '</th><td class="proof-theirs">' +
            app.escapeHtml(cells[1]) +
            '</td><td class="proof-ours">' +
            app.escapeHtml(cells[2]) +
            "</td></tr>"
          );
        })
        .join("") +
      "</tbody></table>" +
      fboCopyHtml(flag, ours) +
      "</article>"
    );
  }

  function validateFlagHtml(flag, item) {
    if (
      flag.id === "catalog_weight" ||
      flag.id === "catalog_dimension" ||
      flag.id === "catalog_oversize"
    ) {
      return catalogProofHtml(flag, item);
    }
    return (
      '<article class="decide">' +
      '<p class="decide-call is-check">' +
      app.escapeHtml(flag.check || "If this extra should not have been billed, mark Valid.") +
      "</p></article>"
    );
  }

  app.validateBlocksHtml = function (item) {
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
  };
});
