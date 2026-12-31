/**
 * Theme and seller catalog from the IECentral parent page.
 * window.FedexHost
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory(root);
  } else {
    root.FedexHost = factory(root);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (root) {
  "use strict";

  var SHELL_THEMES = { pipboy: true, amber: true, dracula: true, jmk: true };

  function applyTheme(theme, appearance) {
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

  function askParent(type) {
    if (root.parent && root.parent !== root) {
      root.parent.postMessage(
        { source: "fedex-audit", type: type },
        root.location.origin
      );
    }
  }

  function tellParent(payload) {
    if (!root.parent || root.parent === root) return;
    root.parent.postMessage(
      Object.assign({ source: "fedex-audit" }, payload),
      root.location.origin
    );
  }

  // React header Flags / File / start-over. Same buttons, just clicked from outside the iframe.
  function runCommand(action) {
    var ids = {
      flags: "exceptions-open",
      file: "file-guide-open",
      "start-over": "header-upload",
    };
    var el = document.getElementById(ids[action] || "");
    if (el) el.click();
  }

  function bootTheme() {
    var stored = readStoredTheme();
    applyTheme(stored.theme, stored.appearance);
    if (root.parent && root.parent !== root) {
      document.documentElement.classList.add("is-embed");
    }
    root.addEventListener("message", function (event) {
      if (event.origin !== root.location.origin) return;
      var data = event.data;
      if (!data || data.source !== "iecentral") return;
      if (data.type === "theme") applyTheme(data.theme, data.appearance);
      if (data.type === "command") runCommand(data.action);
    });
    askParent("theme-request");
  }

  function loadCatalog() {
    var Catalog = root.FedexCatalog;
    if (!Catalog) {
      return Promise.resolve(null);
    }
    return new Promise(function (resolve) {
      var settled = false;
      var timer = 0;
      function finish(payload, errorText) {
        if (settled) return;
        settled = true;
        if (timer) root.clearTimeout(timer);
        root.removeEventListener("message", onMessage);
        if (payload) {
          try {
            resolve({ index: Catalog.indexFromJson(payload), error: "" });
            return;
          } catch (error) {}
        }
        resolve({
          index: Catalog.emptyIndex(),
          error: errorText || "",
        });
      }
      function onMessage(event) {
        if (event.origin !== root.location.origin) return;
        var data = event.data;
        if (!data || data.source !== "iecentral" || data.type !== "catalog") return;
        finish(data.payload);
      }
      root.addEventListener("message", onMessage);
      if (root.parent && root.parent !== root) {
        askParent("catalog-request");
      } else {
        finish(null, "Open this from Tools → FedEx Audit.");
        return;
      }
      timer = root.setTimeout(function () {
        finish(null, "Could not load the seller catalog. Refresh the page.");
      }, 20000);
    });
  }

  return {
    applyTheme: applyTheme,
    bootTheme: bootTheme,
    loadCatalog: loadCatalog,
    tellParent: tellParent,
  };
});
