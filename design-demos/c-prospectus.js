      (function () {
        var btn = document.getElementById("audit-toggle");
        var audit = document.getElementById("audit");
        if (!btn || !audit) return;
        btn.addEventListener("click", function () {
          var open = audit.classList.toggle("is-open");
          btn.setAttribute("aria-expanded", String(open));
          btn.textContent = open
            ? "Hide the audit notes"
            : "Show what the numbers actually prove";
        });
      })();
