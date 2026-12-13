/**
 * Flags dialog and File (FedEx Billing) walkthrough.
 */
window.FedexApp = window.FedexApp || { queue: [] };
FedexApp.queue.push(function (app) {
  "use strict";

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
      if (Math.abs(event.clientX - from.x) > 8 || Math.abs(event.clientY - from.y) > 8) {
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

  app.bindDialog = function (openId, closeId, dialogId) {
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
  };

  app.bindFileGuide = function () {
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
  };
});
