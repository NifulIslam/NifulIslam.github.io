(function () {
  "use strict";

  var MODES = [
    { id: "throw", icon: "fa-hand", label: "Throw", hint: "Drag and fling it around. Scroll to resize, double-click to reset." },
    { id: "tilt", icon: "fa-cube", label: "Holo Tilt", hint: "Move your pointer to tilt the holographic card." },
    { id: "fold", icon: "fa-scroll", label: "Fold", hint: "Drag left/right (or use the slider) to fold it like paper." },
    { id: "puzzle", icon: "fa-puzzle-piece", label: "Slide Puzzle", hint: "Click tiles next to the gap to restore the picture." },
    { id: "liquid", icon: "fa-water", label: "Liquid", hint: "Move fast over the image to make it ripple." },
    { id: "pixel", icon: "fa-border-all", label: "Pixelate", hint: "Your pointer is a lens that sees through the pixels." }
  ];

  var lab = document.createElement("div");
  lab.className = "lab";
  lab.setAttribute("role", "dialog");
  lab.setAttribute("aria-label", "Image playground");
  lab.innerHTML =
    '<div class="lab-head"><div><span class="pixel">IMAGE LAB</span><span class="hint"></span></div>' +
    '<button class="lab-close" aria-label="Close"><i class="fa-solid fa-xmark"></i></button></div>' +
    '<div class="lab-stage"></div>' +
    '<div class="lab-tools">' + MODES.map(function (m) {
      return '<button class="lab-tool" data-mode="' + m.id + '"><i class="fa-solid ' + m.icon + '"></i>' + m.label + "</button>";
    }).join("") + "</div>" +
    '<svg width="0" height="0" style="position:absolute"><filter id="lab-liquid" x="-10%" y="-10%" width="120%" height="120%">' +
    '<feTurbulence type="fractalNoise" baseFrequency="0.012 0.018" numOctaves="2" seed="7" result="noise"/>' +
    '<feDisplacementMap in="SourceGraphic" in2="noise" scale="0" xChannelSelector="R" yChannelSelector="G"/></filter></svg>';
  document.body.appendChild(lab);

  var stage = lab.querySelector(".lab-stage");
  var hintEl = lab.querySelector(".hint");
  var turb = lab.querySelector("feTurbulence");
  var disp = lab.querySelector("feDisplacementMap");

  var cur = null;        // { src, nw, nh, w, h }
  var cleanup = null;
  var raf = 0;

  function markImages() {
    document.querySelectorAll("img").forEach(function (img) {
      if (!img.closest(".lab") && !img.hasAttribute("data-nolab")) img.classList.add("lab-img");
    });
  }
  markImages();

  document.addEventListener("click", function (e) {
    var img = e.target.closest && e.target.closest("img.lab-img");
    if (!img || (window.Blaster && window.Blaster.isActive())) return;
    e.preventDefault();
    open(img);
  });

  lab.querySelector(".lab-close").addEventListener("click", close);
  addEventListener("keydown", function (e) { if (e.key === "Escape" && lab.classList.contains("open")) close(); });
  lab.querySelectorAll(".lab-tool").forEach(function (b) {
    b.addEventListener("click", function () { setMode(b.dataset.mode); });
  });

  function open(img) {
    var src = img.currentSrc || img.src;
    cur = { src: src, nw: img.naturalWidth || 800, nh: img.naturalHeight || 600, alt: img.alt || "" };
    lab.classList.add("open");
    document.documentElement.style.overflow = "hidden";
    requestAnimationFrame(function () { setMode("throw"); });
  }

  function close() {
    teardown();
    lab.classList.remove("open");
    document.documentElement.style.overflow = "";
  }

  function teardown() {
    if (cleanup) cleanup();
    cleanup = null;
    cancelAnimationFrame(raf);
    stage.innerHTML = "";
  }

  function fit(maxWf, maxHf) {
    var r = stage.getBoundingClientRect();
    var s = Math.min((r.width * maxWf) / cur.nw, (r.height * maxHf) / cur.nh);
    cur.w = Math.round(cur.nw * s);
    cur.h = Math.round(cur.nh * s);
    return r;
  }

  function setMode(id) {
    teardown();
    lab.querySelectorAll(".lab-tool").forEach(function (b) { b.classList.toggle("on", b.dataset.mode === id); });
    var m = MODES.filter(function (x) { return x.id === id; })[0];
    hintEl.textContent = m.hint;
    cleanup = ({ throw: modeThrow, tilt: modeTilt, fold: modeFold, puzzle: modePuzzle, liquid: modeLiquid, pixel: modePixel })[id]();
  }

  function el(tag, cls, parent) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    (parent || stage).appendChild(e);
    return e;
  }

  function imgObj() {
    var obj = el("div", "lab-obj");
    obj.style.width = cur.w + "px";
    obj.style.height = cur.h + "px";
    var im = el("img", "", obj);
    im.src = cur.src;
    im.alt = cur.alt;
    im.draggable = false;
    return obj;
  }

  /* ---------- Throw ---------- */

  function modeThrow() {
    var r = fit(0.5, 0.62);
    var obj = imgObj();
    obj.classList.add("grab");
    var S = { x: r.width / 2, y: r.height / 2, vx: 0, vy: 0, rot: 0, vr: 0, scale: 1, jx: 1, jy: 1, jvx: 0, jvy: 0 };
    var drag = null, hist = [], last = performance.now();

    function local(e) { var b = stage.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; }

    function down(e) {
      var p = local(e);
      drag = { ox: p.x - S.x, oy: p.y - S.y, moved: 0 };
      hist = [{ x: p.x, y: p.y, t: performance.now() }];
      obj.classList.add("grabbing");
      obj.setPointerCapture(e.pointerId);
    }
    function move(e) {
      if (!drag) return;
      var p = local(e);
      drag.moved += Math.abs(p.x - drag.ox - S.x) + Math.abs(p.y - drag.oy - S.y);
      S.x = p.x - drag.ox; S.y = p.y - drag.oy;
      hist.push({ x: p.x, y: p.y, t: performance.now() });
      if (hist.length > 6) hist.shift();
    }
    function up() {
      if (!drag) return;
      var a = hist[0], b = hist[hist.length - 1], dt = Math.max(16, b.t - a.t) / 1000;
      S.vx = (b.x - a.x) / dt; S.vy = (b.y - a.y) / dt;
      S.vr = S.vx * 0.004;
      if (drag.moved < 4) { S.jx = 1.25; S.jy = 0.8; }
      drag = null;
      obj.classList.remove("grabbing");
    }
    function wheel(e) {
      e.preventDefault();
      S.scale = Math.max(0.25, Math.min(3, S.scale * (1 - e.deltaY * 0.0012)));
    }
    function dbl() { S.x = r.width / 2; S.y = r.height / 2; S.vx = S.vy = S.vr = 0; S.rot = 0; S.scale = 1; }

    obj.addEventListener("pointerdown", down);
    obj.addEventListener("pointermove", move);
    obj.addEventListener("pointerup", up);
    obj.addEventListener("pointercancel", up);
    obj.addEventListener("dblclick", dbl);
    stage.addEventListener("wheel", wheel, { passive: false });

    (function tick(now) {
      var dt = Math.min(0.033, (now - last) / 1000 || 0.016);
      last = now;
      var sr = stage.getBoundingClientRect();
      if (!drag) {
        S.x += S.vx * dt; S.y += S.vy * dt; S.rot += S.vr * dt;
        var fr = Math.pow(0.35, dt);
        S.vx *= fr; S.vy *= fr; S.vr *= Math.pow(0.5, dt);
        var c = Math.abs(Math.cos(S.rot)), s = Math.abs(Math.sin(S.rot));
        var hw = ((cur.w * c + cur.h * s) / 2) * S.scale, hh = ((cur.w * s + cur.h * c) / 2) * S.scale;
        if (S.x - hw < 0 && S.vx < 0) { S.x = hw; squash(S.vx, "x"); S.vx *= -0.75; S.vr *= -1; }
        if (S.x + hw > sr.width && S.vx > 0) { S.x = sr.width - hw; squash(S.vx, "x"); S.vx *= -0.75; S.vr *= -1; }
        if (S.y - hh < 0 && S.vy < 0) { S.y = hh; squash(S.vy, "y"); S.vy *= -0.75; }
        if (S.y + hh > sr.height && S.vy > 0) { S.y = sr.height - hh; squash(S.vy, "y"); S.vy *= -0.75; }
      }
      S.jvx += (1 - S.jx) * 600 * dt; S.jvx *= Math.pow(0.02, dt); S.jx += S.jvx * dt;
      S.jvy += (1 - S.jy) * 600 * dt; S.jvy *= Math.pow(0.02, dt); S.jy += S.jvy * dt;
      obj.style.transform = "translate(" + (S.x - cur.w / 2) + "px," + (S.y - cur.h / 2) + "px) rotate(" + S.rot + "rad) scale(" + S.scale * S.jx + "," + S.scale * S.jy + ")";
      raf = requestAnimationFrame(tick);
    })(performance.now());

    function squash(v, axis) {
      var k = Math.min(0.35, Math.abs(v) / 3500);
      if (axis === "x") { S.jx = 1 - k; S.jy = 1 + k / 2; } else { S.jy = 1 - k; S.jx = 1 + k / 2; }
    }

    return function () { stage.removeEventListener("wheel", wheel); };
  }

  /* ---------- Holo tilt ---------- */

  function modeTilt() {
    var r = fit(0.5, 0.66);
    var obj = imgObj();
    var glare = el("div", "lab-glare", obj);
    var x0 = (r.width - cur.w) / 2, y0 = (r.height - cur.h) / 2;
    obj.style.transition = "transform .12s ease-out";
    obj.style.transform = "translate(" + x0 + "px," + y0 + "px)";

    function move(e) {
      var b = obj.getBoundingClientRect(), sb = stage.getBoundingClientRect();
      var px = (e.clientX - sb.left) / sb.width, py = (e.clientY - sb.top) / sb.height;
      var gx = ((e.clientX - b.left) / b.width) * 100, gy = ((e.clientY - b.top) / b.height) * 100;
      obj.style.transform = "translate(" + x0 + "px," + y0 + "px) rotateY(" + (px - 0.5) * 50 + "deg) rotateX(" + (0.5 - py) * 50 + "deg) scale(1.04)";
      glare.style.background =
        "radial-gradient(circle at " + gx + "% " + gy + "%, rgba(255,255,255,.55), transparent 45%)," +
        "linear-gradient(" + (px * 180 + 60) + "deg, transparent 20%, rgba(34,230,255,.35) 40%, rgba(255,61,242,.35) 55%, rgba(255,210,63,.3) 70%, transparent 85%)";
    }
    function leave() { obj.style.transform = "translate(" + x0 + "px," + y0 + "px)"; glare.style.background = ""; }
    stage.addEventListener("pointermove", move);
    stage.addEventListener("pointerleave", leave);
    return function () { stage.removeEventListener("pointermove", move); stage.removeEventListener("pointerleave", leave); };
  }

  /* ---------- Paper fold ---------- */

  function modeFold() {
    var r = fit(0.6, 0.66);
    var N = 6, sw = cur.w / N;
    var obj = el("div", "lab-obj");
    obj.style.transformStyle = "preserve-3d";
    obj.style.width = cur.w + "px";
    obj.style.height = cur.h + "px";
    var strips = [], parent = obj;
    for (var i = 0; i < N; i++) {
      var s = el("div", "lab-strip", parent);
      s.style.width = sw + "px";
      s.style.left = i === 0 ? "0" : "100%";
      s.style.backgroundImage = 'url("' + cur.src + '")';
      s.style.backgroundSize = cur.w + "px " + cur.h + "px";
      s.style.backgroundPosition = -i * sw + "px 0";
      if (i === 0) { s.style.borderRadius = "10px 0 0 10px"; }
      if (i === N - 1) { s.style.borderRadius = "0 10px 10px 0"; }
      s.shade = el("div", "shade", s);
      strips.push(s);
      parent = s;
    }

    var ctl = el("div", "lab-slider");
    ctl.innerHTML = '<span>flat</span><input type="range" min="0" max="88" value="0"><span>folded</span>' +
      '<button class="lab-tool" style="padding:6px 10px"><i class="fa-solid fa-play"></i></button>';
    var range = ctl.querySelector("input"), auto = ctl.querySelector("button");
    var angle = 0, autoOn = false, dir = 1;

    function apply(a) {
      angle = a;
      var rad = (a * Math.PI) / 180;
      strips.forEach(function (s, i) {
        var rot = i === 0 ? a : (i % 2 ? -2 * a : 2 * a);
        s.style.transform = "rotateY(" + rot + "deg)";
        var dark = i % 2 ? Math.sin(rad) * 0.55 : Math.sin(rad) * 0.1;
        s.shade.style.background = "linear-gradient(90deg, rgba(0,0,0," + dark + "), rgba(0,0,0," + dark * 0.5 + "))";
      });
      var vis = cur.w * Math.cos(rad);
      obj.style.transform = "translate(" + ((r.width - vis) / 2) + "px," + ((r.height - cur.h) / 2) + "px)";
      range.value = a;
    }
    apply(0);

    range.addEventListener("input", function () { autoOn = false; apply(+range.value); });
    auto.addEventListener("click", function () { autoOn = !autoOn; auto.innerHTML = autoOn ? '<i class="fa-solid fa-pause"></i>' : '<i class="fa-solid fa-play"></i>'; });

    var drag = null;
    function down(e) { if (e.target.closest(".lab-slider")) return; drag = { x: e.clientX, a: angle }; }
    function move(e) { if (drag) { autoOn = false; apply(Math.max(0, Math.min(88, drag.a + (drag.x - e.clientX) * 0.25))); } }
    function up() { drag = null; }
    stage.addEventListener("pointerdown", down);
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);

    (function tick() {
      if (autoOn) {
        var a = angle + dir * 0.9;
        if (a >= 88 || a <= 0) dir *= -1;
        apply(Math.max(0, Math.min(88, a)));
      }
      raf = requestAnimationFrame(tick);
    })();

    return function () {
      stage.removeEventListener("pointerdown", down);
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
    };
  }

  /* ---------- Slide puzzle ---------- */

  function modePuzzle() {
    var r = fit(0.55, 0.7);
    var obj = el("div", "lab-obj");
    obj.style.width = cur.w + "px";
    obj.style.height = cur.h + "px";
    obj.style.transform = "translate(" + (r.width - cur.w) / 2 + "px," + (r.height - cur.h) / 2 + "px)";
    var msg = el("div", "lab-msg");
    var ctl = el("div", "lab-slider");
    ctl.innerHTML = '<button class="lab-tool" data-n="3">3 &times; 3</button><button class="lab-tool" data-n="4">4 &times; 4</button>' +
      '<button class="lab-tool" data-shuffle><i class="fa-solid fa-shuffle"></i>Shuffle</button>';

    var N = 3, pos, tiles, blank, moves, tw, th, solved;

    function build() {
      obj.innerHTML = "";
      tw = cur.w / N; th = cur.h / N;
      tiles = []; pos = [];
      for (var i = 0; i < N * N; i++) {
        var t = el("div", "lab-tile", obj);
        t.style.width = tw - 2 + "px";
        t.style.height = th - 2 + "px";
        t.style.backgroundImage = 'url("' + cur.src + '")';
        t.style.backgroundSize = cur.w + "px " + cur.h + "px";
        t.style.backgroundPosition = -(i % N) * tw + "px " + -Math.floor(i / N) * th + "px";
        t.dataset.i = i;
        t.addEventListener("click", onTile);
        tiles.push(t);
        pos.push(i);
      }
      blank = N * N - 1;
      tiles[blank].classList.add("blank");
      shuffle();
      ctl.querySelectorAll("[data-n]").forEach(function (b) { b.classList.toggle("on", +b.dataset.n === N); });
    }

    function neighbours(cell) {
      var out = [], c = cell % N, rr = Math.floor(cell / N);
      if (c > 0) out.push(cell - 1);
      if (c < N - 1) out.push(cell + 1);
      if (rr > 0) out.push(cell - N);
      if (rr < N - 1) out.push(cell + N);
      return out;
    }

    function shuffle() {
      tiles.forEach(function (t) { t.classList.remove("solved"); });
      tiles[blank].classList.add("blank");
      var prev = -1;
      for (var k = 0; k < N * N * 40; k++) {
        var opts = neighbours(pos[blank]).filter(function (c) { return c !== prev; });
        var target = opts[Math.floor(Math.random() * opts.length)];
        prev = pos[blank];
        swapCell(target);
      }
      moves = 0; solved = false;
      render();
      msg.textContent = "Moves: 0";
    }

    function swapCell(cell) {
      var ti = pos.indexOf(cell), b = pos[blank];
      pos[blank] = cell; pos[ti] = b;
    }

    function render() {
      tiles.forEach(function (t, i) {
        var c = pos[i];
        t.style.transform = "translate(" + ((c % N) * tw + 1) + "px," + (Math.floor(c / N) * th + 1) + "px)";
      });
    }

    function onTile(e) {
      if (solved) return;
      var i = +e.currentTarget.dataset.i;
      if (neighbours(pos[blank]).indexOf(pos[i]) < 0) {
        e.currentTarget.animate([{ filter: "brightness(1)" }, { filter: "brightness(1.8)" }, { filter: "brightness(1)" }], 200);
        return;
      }
      swapCell(pos[i]);
      moves++;
      render();
      msg.textContent = "Moves: " + moves;
      if (pos.every(function (p, k) { return p === k; })) {
        solved = true;
        tiles.forEach(function (t) { t.classList.add("solved"); });
        tiles[blank].classList.remove("blank");
        msg.innerHTML = '<span style="color:var(--lime)">&#9733; SOLVED in ' + moves + " moves!</span>";
        obj.animate([{ transform: obj.style.transform + " scale(1)" }, { transform: obj.style.transform + " scale(1.05)" }, { transform: obj.style.transform + " scale(1)" }], 500);
      }
    }

    ctl.addEventListener("click", function (e) {
      var b = e.target.closest("button");
      if (!b) return;
      if (b.dataset.n) { N = +b.dataset.n; build(); } else shuffle();
    });
    build();
    return null;
  }

  /* ---------- Liquid ---------- */

  function modeLiquid() {
    var r = fit(0.55, 0.68);
    var obj = imgObj();
    obj.style.transform = "translate(" + (r.width - cur.w) / 2 + "px," + (r.height - cur.h) / 2 + "px)";
    obj.style.filter = "url(#lab-liquid)";
    var energy = 40, lastP = null, t = 0;
    function move(e) {
      if (lastP) energy = Math.min(160, energy + Math.hypot(e.clientX - lastP.x, e.clientY - lastP.y) * 0.6);
      lastP = { x: e.clientX, y: e.clientY };
    }
    stage.addEventListener("pointermove", move);
    (function tick() {
      t += 0.012;
      energy = Math.max(14, energy * 0.97);
      turb.setAttribute("baseFrequency", (0.01 + Math.sin(t) * 0.004) + " " + (0.016 + Math.cos(t * 1.3) * 0.006));
      disp.setAttribute("scale", energy.toFixed(1));
      raf = requestAnimationFrame(tick);
    })();
    return function () { stage.removeEventListener("pointermove", move); };
  }

  /* ---------- Pixelate lens ---------- */

  function modePixel() {
    var r = fit(0.55, 0.68);
    var cv = el("canvas", "lab-obj");
    cv.width = cur.w; cv.height = cur.h;
    cv.style.borderRadius = "10px";
    cv.style.transform = "translate(" + (r.width - cur.w) / 2 + "px," + (r.height - cur.h) / 2 + "px)";
    cv.style.boxShadow = "0 30px 80px rgba(0,0,0,.6)";
    var c = cv.getContext("2d");
    var small = document.createElement("canvas"), sc = small.getContext("2d");
    var ctl = el("div", "lab-slider");
    ctl.innerHTML = '<span>sharp</span><input type="range" min="2" max="48" value="22"><span>8-bit</span>';
    var range = ctl.querySelector("input");
    var lens = null;
    var im = new Image();
    im.src = cur.src;

    function draw() {
      if (!im.complete) return;
      var bs = +range.value;
      small.width = Math.max(1, Math.round(cur.w / bs));
      small.height = Math.max(1, Math.round(cur.h / bs));
      sc.drawImage(im, 0, 0, small.width, small.height);
      c.imageSmoothingEnabled = false;
      c.clearRect(0, 0, cur.w, cur.h);
      c.drawImage(small, 0, 0, cur.w, cur.h);
      if (lens) {
        c.save();
        c.beginPath(); c.arc(lens.x, lens.y, 90, 0, Math.PI * 2); c.clip();
        c.imageSmoothingEnabled = true;
        c.drawImage(im, 0, 0, cur.w, cur.h);
        c.restore();
        c.strokeStyle = "#22e6ff"; c.lineWidth = 3; c.shadowColor = "#22e6ff"; c.shadowBlur = 16;
        c.beginPath(); c.arc(lens.x, lens.y, 90, 0, Math.PI * 2); c.stroke();
        c.shadowBlur = 0;
      }
    }
    im.onload = draw;
    function move(e) { var b = cv.getBoundingClientRect(); lens = { x: e.clientX - b.left, y: e.clientY - b.top }; draw(); }
    function leave() { lens = null; draw(); }
    cv.addEventListener("pointermove", move);
    cv.addEventListener("pointerleave", leave);
    range.addEventListener("input", draw);
    draw();
    return null;
  }
})();
