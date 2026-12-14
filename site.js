/* Shared by every page: the bulb (light/dark theme) and the mobile menu.
   The theme itself is set before first paint by the inline script in each
   page's <head>; this file only handles switching. */
(function () {
  "use strict";
  var root = document.documentElement;
  var KEY = "wo-theme";
  var darkMq = window.matchMedia("(prefers-color-scheme: dark)");
  var reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");

  /* ---------------- theme ---------------- */

  function current() {
    return root.getAttribute("data-theme") === "dark" ? "dark" : "light";
  }

  function stored() {
    try {
      return localStorage.getItem(KEY);
    } catch (e) {
      return null;
    }
  }

  function paint(theme) {
    root.setAttribute("data-theme", theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", theme === "dark" ? "#090d0b" : "#2f8f5b");
    var bulbs = document.querySelectorAll("[data-theme-toggle]");
    for (var i = 0; i < bulbs.length; i++) {
      bulbs[i].setAttribute("aria-pressed", theme === "dark" ? "true" : "false");
    }
  }

  function switchTo(theme, bulb) {
    if (theme === current()) return;
    if (!document.startViewTransition) {
      root.classList.add("theme-fading");
      paint(theme);
      setTimeout(function () {
        root.classList.remove("theme-fading");
      }, 450);
      return;
    }
    // Reduced motion keeps the browser's default short cross-fade.
    var reveal = bulb && !reduceMq.matches;
    var x, y, r;
    if (reveal) {
      var box = bulb.getBoundingClientRect();
      x = box.left + box.width / 2;
      y = box.top + box.height / 2;
      r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      root.classList.add("vt-reveal");
    }
    var vt = document.startViewTransition(function () {
      paint(theme);
    });
    if (reveal) {
      vt.ready.then(function () {
        root.animate(
          { clipPath: ["circle(0px at " + x + "px " + y + "px)", "circle(" + r + "px at " + x + "px " + y + "px)"] },
          { duration: 700, easing: "cubic-bezier(0.16, 1, 0.3, 1)", pseudoElement: "::view-transition-new(root)" }
        );
      }).catch(function () {});
      vt.finished.finally(function () {
        root.classList.remove("vt-reveal");
      });
    }
  }

  paint(current());

  document.addEventListener("click", function (e) {
    var bulb = e.target.closest && e.target.closest("[data-theme-toggle]");
    if (!bulb) return;
    var next = current() === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(KEY, next);
    } catch (err) {}
    bulb.classList.remove("is-swinging");
    void bulb.offsetWidth; // restart the swing on quick repeat taps
    bulb.classList.add("is-swinging");
    // Light on: one flash of the glow before it settles.
    bulb.classList.toggle("is-lighting", next === "light");
    switchTo(next, bulb);
  });

  document.addEventListener("animationend", function (e) {
    if (e.animationName === "bulb-flash") e.target.classList.remove("is-lighting");
    if (e.animationName === "bulb-swing") {
      var bulb = e.target.closest("[data-theme-toggle]");
      if (bulb) bulb.classList.remove("is-swinging");
    }
  });

  /* ---------------- reveals, magnet, spotlight ---------------- */

  // [data-reveal] blocks rise in once when they reach the viewport. The
  // hidden state only applies under .reveal-armed, so without script (or
  // with reduced motion) everything is simply shown.
  var revealEls = document.querySelectorAll("[data-reveal]");
  if (revealEls.length && "IntersectionObserver" in window && !reduceMq.matches) {
    root.classList.add("reveal-armed");
    var io = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (en) {
          if (!en.isIntersecting) return;
          en.target.classList.add("is-in");
          io.unobserve(en.target);
        });
      },
      { rootMargin: "0px 0px -12% 0px" }
    );
    for (var r = 0; r < revealEls.length; r++) io.observe(revealEls[r]);
  }

  var finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
  if (finePointer.matches) {
    // The main buttons lean up to 6px toward the cursor (CSS `translate`,
    // so the press scale on `transform` still works).
    var MAX = 6;
    document.addEventListener("pointermove", function (e) {
      var btn = e.target.closest && e.target.closest(".hero-ctas .btn-primary");
      if (btn && !reduceMq.matches) {
        var b = btn.getBoundingClientRect();
        var dx = (e.clientX - (b.left + b.width / 2)) / (b.width / 2);
        var dy = (e.clientY - (b.top + b.height / 2)) / (b.height / 2);
        btn.classList.add("is-magnet");
        btn.style.setProperty("--mgx", (dx * MAX).toFixed(1) + "px");
        btn.style.setProperty("--mgy", (dy * MAX * 0.6).toFixed(1) + "px");
      }
      var card = e.target.closest && e.target.closest(".prx-tile, .ix-card");
      if (card) {
        var c = card.getBoundingClientRect();
        card.style.setProperty("--sx", e.clientX - c.left + "px");
        card.style.setProperty("--sy", e.clientY - c.top + "px");
      }
    }, { passive: true });
    document.addEventListener("pointerout", function (e) {
      var btn = e.target.closest && e.target.closest(".hero-ctas .btn-primary");
      if (btn && !btn.contains(e.relatedTarget)) {
        btn.classList.remove("is-magnet");
        btn.style.removeProperty("--mgx");
        btn.style.removeProperty("--mgy");
      }
    });
  }

  // Follow the system appearance until the visitor picks one.
  if (darkMq.addEventListener) {
    darkMq.addEventListener("change", function (e) {
      if (!stored()) switchTo(e.matches ? "dark" : "light", null);
    });
  }

  /* ---------------- mobile menu ---------------- */

  var nav = document.querySelector(".nav");
  var burger = nav && nav.querySelector(".nav-burger");
  var sheet = nav && nav.querySelector(".nav-links");
  if (!burger || !sheet) return;
  var small = window.matchMedia("(max-width: 1140px)");

  function isOpen() {
    return nav.classList.contains("is-open");
  }

  function setOpen(open, returnFocus) {
    if (open === isOpen()) return;
    nav.classList.toggle("is-open", open);
    nav.classList.remove("is-hidden");
    burger.setAttribute("aria-expanded", open ? "true" : "false");
    root.classList.toggle("nav-locked", open);
    if (window.__lenis) open ? window.__lenis.stop() : window.__lenis.start();
    if (open) {
      var first = sheet.querySelector("a");
      if (first) first.focus({ preventScroll: true });
    } else if (returnFocus) {
      burger.focus({ preventScroll: true });
    }
  }

  burger.addEventListener("click", function () {
    setOpen(!isOpen(), false);
  });

  // Capture phase: close (and restart smooth scroll) before the page's own
  // anchor handler scrolls to the section.
  sheet.addEventListener(
    "click",
    function (e) {
      if (e.target.closest("a")) setOpen(false, false);
    },
    true
  );

  document.addEventListener("click", function (e) {
    if (isOpen() && !sheet.contains(e.target) && !burger.contains(e.target)) setOpen(false, false);
  });

  document.addEventListener("keydown", function (e) {
    if (!isOpen()) return;
    if (e.key === "Escape") {
      setOpen(false, true);
    } else if (e.key === "Tab") {
      // Keep focus inside the open menu: its links, then the close button.
      var items = Array.prototype.slice.call(sheet.querySelectorAll("a"));
      items.push(burger);
      var i = items.indexOf(document.activeElement);
      var next = i < 0 ? 0 : (i + (e.shiftKey ? -1 : 1) + items.length) % items.length;
      e.preventDefault();
      items[next].focus();
    }
  });

  var onBreakpoint = function (e) {
    if (!e.matches) setOpen(false, false);
  };
  if (small.addEventListener) small.addEventListener("change", onBreakpoint);
})();
