(function () {
  "use strict";

  var script = document.currentScript;
  var BASE = new URL("../../", script.src);
  var link = function (p) { return new URL(p, BASE).href; };
  var page = document.body.getAttribute("data-page") || "";

  window.Site = { base: BASE, link: link };

  /* ---------- Nav ---------- */

  var NAV = [
    { id: "home", href: "index.html", label: "Home", icon: "fa-house" },
    { id: "journey", href: "journey.html", label: "Journey", icon: "fa-route" },
    { id: "research", href: "research.html", label: "Research", icon: "fa-flask" },
    { id: "achievements", href: "achievements.html", label: "Achievements", icon: "fa-trophy" },
    { id: "arcade", href: "arcade.html", label: "Arcade", icon: "fa-gamepad", cls: "arcade-link" },
    { id: "contact", href: "contact.html", label: "Contact", icon: "fa-satellite-dish" }
  ];

  var nav = document.createElement("header");
  nav.className = "topbar";
  nav.innerHTML =
    '<a class="brand" href="' + link("index.html") + '"><span class="brand-badge">NI</span>' +
    '<span class="brand-name">niful<span>.</span>islam</span></a>' +
    '<button class="nav-toggle" aria-label="Menu"><i class="fa-solid fa-bars"></i></button>' +
    '<ul class="nav-links">' +
    NAV.map(function (n) {
      var active = n.id === page || (page.indexOf("game-") === 0 && n.id === "arcade");
      return '<li><a class="' + (active ? "active " : "") + (n.cls || "") + '" href="' + link(n.href) + '">' +
        '<i class="fa-solid ' + n.icon + '"></i>' + n.label + "</a></li>";
    }).join("") +
    "</ul>";
  document.body.prepend(nav);

  var links = nav.querySelector(".nav-links");
  nav.querySelector(".nav-toggle").addEventListener("click", function () {
    links.classList.toggle("open");
  });

  /* ---------- Footer ---------- */

  if (!document.body.hasAttribute("data-no-footer")) {
    var footer = document.createElement("footer");
    footer.className = "site-footer";
    footer.innerHTML =
      "<div>&copy; " + new Date().getFullYear() + " Niful Islam. All rights reserved.</div>" +
      (document.body.hasAttribute("data-no-blaster") ? "" : '<div class="hint">TIP: CLICK THE ROBOT IN THE CORNER</div>') +
      '<div class="soc">' +
      '<a href="https://scholar.google.com/citations?user=Wd78nMUAAAAJ&hl=en&oi=ao" aria-label="Google Scholar"><i class="fa-solid fa-graduation-cap"></i></a>' +
      '<a href="https://www.linkedin.com/in/nifulislam/" aria-label="LinkedIn"><i class="fa-brands fa-linkedin"></i></a>' +
      '<a href="https://github.com/NifulIslam" aria-label="GitHub"><i class="fa-brands fa-github"></i></a>' +
      '<a href="https://www.kaggle.com/naifislam" aria-label="Kaggle"><i class="fa-brands fa-kaggle"></i></a>' +
      '<a href="mailto:nislamjadid@gmail.com" aria-label="Email"><i class="fa-solid fa-envelope"></i></a>' +
      "</div>";
    document.body.appendChild(footer);
  }

  /* ---------- Background: neural particle field ---------- */

  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var bg = document.createElement("canvas");
  bg.id = "bg-canvas";
  document.body.prepend(bg);
  var ctx = bg.getContext("2d");
  var W, H, DPR, nodes = [], mouse = { x: -999, y: -999 };

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = window.innerWidth;
    H = window.innerHeight;
    bg.width = W * DPR;
    bg.height = H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    var count = Math.round(Math.min(90, (W * H) / 16000));
    nodes = [];
    for (var i = 0; i < count; i++) {
      nodes.push({
        x: Math.random() * W,
        y: Math.random() * H,
        vx: (Math.random() - 0.5) * 0.25,
        vy: (Math.random() - 0.5) * 0.25,
        r: Math.random() * 1.6 + 0.6,
        hue: Math.random() < 0.5 ? "34,230,255" : (Math.random() < 0.5 ? "255,61,242" : "139,92,255")
      });
    }
  }
  resize();
  window.addEventListener("resize", resize);
  window.addEventListener("pointermove", function (e) { mouse.x = e.clientX; mouse.y = e.clientY; });

  function drawBg() {
    ctx.clearRect(0, 0, W, H);
    var LINK = 130;
    for (var i = 0; i < nodes.length; i++) {
      var n = nodes[i];
      n.x += n.vx; n.y += n.vy;
      if (n.x < 0 || n.x > W) n.vx *= -1;
      if (n.y < 0 || n.y > H) n.vy *= -1;
      var dxm = n.x - mouse.x, dym = n.y - mouse.y, dm = Math.sqrt(dxm * dxm + dym * dym);
      if (dm < 140 && dm > 0) { n.x += (dxm / dm) * 0.9; n.y += (dym / dm) * 0.9; }
      for (var j = i + 1; j < nodes.length; j++) {
        var m = nodes[j], dx = n.x - m.x, dy = n.y - m.y, d = dx * dx + dy * dy;
        if (d < LINK * LINK) {
          ctx.strokeStyle = "rgba(" + n.hue + "," + (0.14 * (1 - Math.sqrt(d) / LINK)) + ")";
          ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(n.x, n.y); ctx.lineTo(m.x, m.y); ctx.stroke();
        }
      }
      ctx.fillStyle = "rgba(" + n.hue + ",0.85)";
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2); ctx.fill();
    }
    if (!reduced) requestAnimationFrame(drawBg);
  }
  drawBg();

  /* ---------- Reveal on scroll ---------- */

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); }
    });
  }, { threshold: 0.12 });
  document.querySelectorAll(".reveal").forEach(function (el, i) {
    el.style.transitionDelay = (el.dataset.delay || 0) + "ms";
    io.observe(el);
  });

  /* ---------- Typed line ---------- */

  var typed = document.querySelector("[data-typed]");
  if (typed) {
    var words = JSON.parse(typed.getAttribute("data-typed"));
    var wi = 0, ci = 0, del = false;
    (function tick() {
      var w = words[wi];
      typed.textContent = w.slice(0, ci);
      if (!del && ci === w.length) { del = true; return setTimeout(tick, 1800); }
      if (del && ci === 0) { del = false; wi = (wi + 1) % words.length; }
      ci += del ? -1 : 1;
      setTimeout(tick, del ? 28 : 55);
    })();
  }

  /* ---------- Count-up numbers ---------- */

  var cio = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (!e.isIntersecting) return;
      cio.unobserve(e.target);
      var el = e.target, to = parseFloat(el.dataset.count), suffix = el.dataset.suffix || "", t0 = performance.now();
      (function step(t) {
        var p = Math.min(1, (t - t0) / 1400), v = Math.round(to * (1 - Math.pow(1 - p, 3)));
        el.textContent = v.toLocaleString() + suffix;
        if (p < 1) requestAnimationFrame(step);
      })(t0);
    });
  });
  document.querySelectorAll("[data-count]").forEach(function (el) { cio.observe(el); });

  /* ---------- 3D tilt cards ---------- */

  document.querySelectorAll("[data-tilt]").forEach(function (card) {
    card.addEventListener("pointermove", function (e) {
      if (document.body.classList.contains("blaster-on")) return;
      var r = card.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      card.style.transform = "perspective(900px) rotateY(" + px * 8 + "deg) rotateX(" + -py * 8 + "deg) translateY(-4px)";
    });
    card.addEventListener("pointerleave", function () { card.style.transform = ""; });
  });

  /* ---------- Toast ---------- */

  window.Site.toast = function (label, text, icon) {
    var t = document.createElement("div");
    t.className = "toast";
    t.innerHTML = '<div class="ticon"><i class="fa-solid ' + (icon || "fa-trophy") + '"></i></div>' +
      '<div><div class="pixel">' + label + '</div><div class="t">' + text + "</div></div>";
    document.body.appendChild(t);
    requestAnimationFrame(function () { requestAnimationFrame(function () { t.classList.add("show"); }); });
    setTimeout(function () { t.classList.remove("show"); setTimeout(function () { t.remove(); }, 600); }, 4200);
  };
})();
