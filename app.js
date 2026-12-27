/* Verityn Recovery Group — shared UI behaviour
   Sidebar toggle, panel switching, FAQ filter, contact form prop.
   Portal authentication and dashboard rendering live in portal.js. */

(function () {
  "use strict";

  var reduceMotion =
    window.matchMedia &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function scrollToEl(el) {
    if (!el) return;
    el.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "start",
    });
  }

  function focusEl(el) {
    if (!el) return;
    if (!el.hasAttribute("tabindex")) el.setAttribute("tabindex", "-1");
    el.focus({ preventScroll: true });
  }

  /* ---------- Portal sidebar toggle ---------- */

  var hamburger = document.getElementById("portal-hamburger");
  var sidebar = document.getElementById("portal-sidebar");
  var overlay = document.getElementById("portal-overlay");

  if (hamburger && sidebar && overlay) {
    hamburger.addEventListener("click", function () {
      var closed = sidebar.classList.toggle("closed");
      overlay.classList.toggle("show", !closed);
    });
    overlay.addEventListener("click", function () {
      sidebar.classList.add("closed");
      overlay.classList.remove("show");
    });
  }

  /* ---------- Portal sidebar panels ---------- */

  var panelLinks = document.querySelectorAll("[data-portal-panel]");
  var panels = document.querySelectorAll(".portal-panel");

  function setPanel(name, moveFocus) {
    var activeHeading = null;

    Array.prototype.forEach.call(panels, function (panel) {
      var active = panel.getAttribute("data-panel") === name;
      panel.hidden = !active;
      if (active && panel.querySelector) {
        activeHeading = panel.querySelector("h2");
      }
    });

    Array.prototype.forEach.call(panelLinks, function (link) {
      link.classList.toggle(
        "sb-link--active",
        link.getAttribute("data-portal-panel") === name
      );
    });

    if (moveFocus && activeHeading) focusEl(activeHeading);
  }

  Array.prototype.forEach.call(panelLinks, function (link) {
    link.addEventListener("click", function (event) {
      event.preventDefault();
      setPanel(link.getAttribute("data-portal-panel"), true);
      if (sidebar && overlay) {
        sidebar.classList.add("closed");
        overlay.classList.remove("show");
      }
      scrollToEl(document.getElementById("portal-main"));
    });
  });

  /* ---------- Audit reveal ("show what the numbers prove") ---------- */

  var auditToggles = document.querySelectorAll("[data-audit-toggle]");

  Array.prototype.forEach.call(auditToggles, function (button) {
    var targetId = button.getAttribute("aria-controls");
    var target = targetId ? document.getElementById(targetId) : null;
    if (!target) return;

    button.addEventListener("click", function () {
      var open = target.classList.toggle("is-open");
      button.setAttribute("aria-expanded", String(open));
      button.textContent = open
        ? button.getAttribute("data-label-open") ||
          "Hide the audit notes"
        : button.getAttribute("data-label-closed") ||
          "Show the audit notes";
    });
  });

  /* ---------- Contact form: submit reveals the STOP panel ---------- */

  var contactForm = document.getElementById("contact-form");
  var contactSubmit = document.getElementById("contact-submit");
  var contactWrap = document.getElementById("contact-form-wrap");
  var contactStop = document.getElementById("contact-stop");
  var contactReset = document.getElementById("contact-reset");

  if (contactSubmit && contactStop) {
    contactSubmit.addEventListener("click", function (event) {
      event.preventDefault();
      // The field values are never read. No request, no storage, no inbox.
      if (contactWrap) contactWrap.hidden = true;
      contactStop.hidden = false;
      scrollToEl(contactStop);
      focusEl(contactStop);
    });
  }

  if (contactReset && contactStop && contactWrap) {
    contactReset.addEventListener("click", function () {
      contactStop.hidden = true;
      contactWrap.hidden = false;
      scrollToEl(contactWrap);
      focusEl(contactForm);
    });
  }

  /* ---------- FAQ search filter (client-side only) ---------- */

  var faqSearch = document.getElementById("faq-search");
  var faqItems = document.querySelectorAll("[data-faq]");
  var faqEmpty = document.getElementById("faq-empty");
  var faqCount = document.getElementById("faq-count");

  if (faqSearch && faqItems.length) {
    var filterFaq = function () {
      var q = faqSearch.value.trim().toLowerCase();
      var shown = 0;

      Array.prototype.forEach.call(faqItems, function (item) {
        var text = item.textContent.toLowerCase();
        var match = !q || text.indexOf(q) !== -1;
        item.hidden = !match;
        if (match) shown += 1;
      });

      if (faqEmpty) faqEmpty.hidden = shown !== 0;
      if (faqCount) {
        faqCount.textContent = q
          ? shown + " of " + faqItems.length + " questions match \u201c" + q + "\u201d"
          : "";
      }
    };

    faqSearch.addEventListener("input", filterFaq);
  }
})();
