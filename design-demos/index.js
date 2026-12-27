      (function () {
        var stage = document.getElementById("stage");
        var ext = document.getElementById("ext");
        var buttons = Array.prototype.slice.call(document.querySelectorAll("button[data-src]"));

        function show(src) {
          stage.src = src;
          ext.href = src;
          buttons.forEach(function (b) {
            b.setAttribute("aria-pressed", String(b.getAttribute("data-src") === src));
          });
        }

        buttons.forEach(function (b) {
          b.addEventListener("click", function () { show(b.getAttribute("data-src")); });
        });

        document.addEventListener("keydown", function (e) {
          if (e.metaKey || e.ctrlKey || e.altKey) return;
          var map = { "1": 0, "2": 1, "3": 2 };
          if (e.key in map) {
            var b = buttons[map[e.key]];
            if (b) show(b.getAttribute("data-src"));
          }
        });
      })();
