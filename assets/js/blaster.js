(function () {
  "use strict";
  if (document.body.hasAttribute("data-no-blaster")) return;

  /* ---------- Pixel sprites ---------- */

  var PAL = { K: "#0b0d1a", W: "#e8ecff", G: "#8f98c4", C: "#22e6ff", E: "#ffffff", P: "#ff3df2", Y: "#ffd23f" };
  var BODY = [
    "........P.......",
    "........K.......",
    ".....KKKKKK.....",
    "....KWWWWWWK....",
    "...KWWWWWWWWK...",
    "..KWWWWWWWWWWK..",
    "..KWKKKKKKKKWK..",
    "..KWKCECCECKWK..",
    "..KWKCCCCCCKWK..",
    "..KWKKKKKKKKWK..",
    "..KWWWWPPWWWWK..",
    "...KWWWWWWWWK...",
    "....KKKWWKKK....",
    "..KKPPKWWKPPKK..",
    ".KWWWPKWWKPWWWK.",
    ".KWWWKWYYWKWWWK.",
    ".KGGGKWWWWKGGGK.",
    "..KKKKGGGGKKKK..",
    "...KWWK..KWWK...",
    "...KKKK..KKKK..."
  ];
  var GUN = [
    "....KKKKKKK.",
    "KKKKCCCCGGGK",
    "KPPPCCCCGGGK",
    "KKKKKKKGGKK.",
    ".......KGK.."
  ];

  function sprite(map, px) {
    var w = map[0].length, h = map.length, out = "";
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var c = map[y][x];
        if (c === ".") continue;
        out += '<rect x="' + x + '" y="' + y + '" width="1.02" height="1.02" fill="' + PAL[c] + '"' + (c === "E" ? ' class="eye"' : "") + "/>";
      }
    }
    return '<svg width="' + w * px + '" height="' + h * px + '" viewBox="0 0 ' + w + " " + h + '" shape-rendering="crispEdges">' + out + "</svg>";
  }

  /* ---------- DOM ---------- */

  var ui = document.createElement("div");
  ui.id = "blaster-ui";
  ui.innerHTML =
    '<div class="bot-bubble">CLICK TO ENTER<br>BLASTER MODE</div>' +
    '<button class="bot-exit" title="Exit and rebuild (Esc)" aria-label="Exit blaster mode">&#10005;</button>' +
    '<div class="bot" role="button" tabindex="0" aria-label="Activate blaster mode">' +
    '<div class="body">' + sprite(BODY, 4) + "</div>" +
    '<div class="gun">' + sprite(GUN, 4) + "</div>" +
    "</div>" +
    '<div class="bot-shadow"></div>';
  document.body.appendChild(ui);

  var hud = document.createElement("div");
  hud.className = "blaster-hud";
  hud.innerHTML = '<span>&#9673; BLASTER MODE</span><span class="hide-sm">HOLD TO AUTO-FIRE</span>' +
    '<span>DMG <b class="score">0</b></span><button class="mute" aria-label="Toggle sound"></button>';
  document.body.appendChild(hud);

  var reticle = document.createElement("div");
  reticle.className = "reticle";
  reticle.innerHTML = "<i></i><i></i><i></i><i></i>";
  document.body.appendChild(reticle);

  var canvas = document.createElement("canvas");
  canvas.id = "fx-canvas";
  document.body.appendChild(canvas);
  var ctx = canvas.getContext("2d");

  var style = document.createElement("style");
  style.textContent = "body.blaster-on{user-select:none;-webkit-user-select:none}.frag-wrapped.glitch::before,.frag-wrapped.glitch::after{display:none}";
  document.head.appendChild(style);

  var bot = ui.querySelector(".bot");
  var gun = ui.querySelector(".gun");
  var exitBtn = ui.querySelector(".bot-exit");
  var bubble = ui.querySelector(".bot-bubble");
  var scoreEl = hud.querySelector(".score");
  var muteBtn = hud.querySelector(".mute");

  /* ---------- State ---------- */

  var W, H, DPR;
  var active = false, rebuilding = false, running = false;
  var mouse = { x: innerWidth / 2, y: innerHeight / 2 };
  var pieces = [], fx = [], bolts = [];
  var wrapRecords = [], hiddenEls = [];
  var score = 0, firing = false, lastShot = 0, aimFlip = false, aimAngle = 0;
  var MAX_PIECES = 3500, G = 2200, RADIUS = 52;

  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = innerWidth; H = innerHeight;
    canvas.width = W * DPR; canvas.height = H * DPR;
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }
  resize();
  addEventListener("resize", resize);

  /* ---------- Sound ---------- */

  var audio = null, muted = localStorage.getItem("blaster-muted") === "1";
  function renderMute() { muteBtn.innerHTML = muted ? '<i class="fa-solid fa-volume-xmark"></i>' : '<i class="fa-solid fa-volume-high"></i>'; }
  renderMute();
  muteBtn.addEventListener("click", function () {
    muted = !muted;
    localStorage.setItem("blaster-muted", muted ? "1" : "0");
    renderMute();
  });

  function ac() {
    if (muted) return null;
    if (!audio) { try { audio = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
    if (audio.state === "suspended") audio.resume();
    return audio;
  }
  function pew() {
    var a = ac(); if (!a) return;
    var o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
    o.type = "square";
    o.frequency.setValueAtTime(1200, t);
    o.frequency.exponentialRampToValueAtTime(140, t + 0.13);
    g.gain.setValueAtTime(0.035, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    o.connect(g).connect(a.destination);
    o.start(t); o.stop(t + 0.15);
  }
  function boom(big) {
    var a = ac(); if (!a) return;
    var len = a.sampleRate * (big ? 0.45 : 0.22), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2);
    var s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
    s.buffer = buf; f.type = "lowpass"; f.frequency.value = big ? 700 : 1300;
    g.gain.value = big ? 0.22 : 0.12;
    s.connect(f).connect(g).connect(a.destination);
    s.start();
  }
  function chime() {
    var a = ac(); if (!a) return;
    [523, 659, 784, 1047].forEach(function (fq, i) {
      var o = a.createOscillator(), g = a.createGain(), t = a.currentTime + i * 0.09;
      o.type = "triangle"; o.frequency.value = fq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.06, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.connect(g).connect(a.destination);
      o.start(t); o.stop(t + 0.4);
    });
  }

  /* ---------- Mode toggle ---------- */

  function activate() {
    if (active || rebuilding) return;
    active = true;
    document.body.classList.add("blaster-on");
    bubble.classList.remove("show");
    bot.setAttribute("aria-label", "Blaster mode active");
    ac();
    pew();
    start();
  }

  function deactivate() {
    if (!active) return;
    active = false;
    firing = false;
    document.body.classList.remove("blaster-on");
    gun.style.transform = "";
    rebuild();
  }

  bot.addEventListener("click", function () { if (!active) activate(); });
  bot.addEventListener("keydown", function (e) { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); active ? deactivate() : activate(); } });
  exitBtn.addEventListener("click", function (e) { e.stopPropagation(); deactivate(); });
  addEventListener("keydown", function (e) { if (e.key === "Escape" && active) deactivate(); });

  if (!sessionStorage.getItem("bot-hinted")) {
    setTimeout(function () {
      if (active) return;
      bubble.classList.add("show");
      sessionStorage.setItem("bot-hinted", "1");
      setTimeout(function () { bubble.classList.remove("show"); }, 5000);
    }, 3500);
  }
  bot.addEventListener("pointerenter", function () { if (!active) bubble.classList.add("show"); });
  bot.addEventListener("pointerleave", function () { bubble.classList.remove("show"); });

  /* ---------- Aiming & input ---------- */

  function isUi(t) { return t && t.closest && (t.closest("#blaster-ui") || t.closest(".blaster-hud")); }

  function pivot() {
    var r = bot.getBoundingClientRect();
    return { x: r.left + 4, y: r.top + 52 };
  }

  function aim() {
    var p = pivot();
    var a = Math.atan2(mouse.y - p.y, mouse.x - p.x);
    aimFlip = Math.abs(a) < Math.PI / 2;
    aimAngle = a - Math.PI;
    gun.style.transform = "rotate(" + aimAngle + "rad)" + (aimFlip ? " scaleY(-1)" : "");
  }

  function muzzle() {
    var p = pivot(), vx = -38, vy = aimFlip ? 3 : -3;
    var c = Math.cos(aimAngle), s = Math.sin(aimAngle);
    return { x: p.x + vx * c - vy * s, y: p.y + vx * s + vy * c };
  }

  addEventListener("pointermove", function (e) {
    mouse.x = e.clientX; mouse.y = e.clientY;
    if (!active) return;
    reticle.style.transform = "translate(" + e.clientX + "px," + e.clientY + "px)";
    aim();
  }, true);

  document.addEventListener("pointerdown", function (e) {
    if (!active || isUi(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    mouse.x = e.clientX; mouse.y = e.clientY;
    reticle.style.transform = "translate(" + e.clientX + "px," + e.clientY + "px)";
    aim();
    shoot(e.clientX, e.clientY);
    firing = e.pointerType === "mouse";
  }, true);
  addEventListener("pointerup", function () { firing = false; }, true);
  ["click", "mousedown", "dblclick", "auxclick", "dragstart"].forEach(function (type) {
    document.addEventListener(type, function (e) {
      if (active && !isUi(e.target)) { e.preventDefault(); e.stopPropagation(); }
    }, true);
  });

  /* ---------- Shooting ---------- */

  function shoot(x, y) {
    var now = performance.now();
    if (now - lastShot < 90) return;
    lastShot = now;
    var m = muzzle();
    var dist = Math.hypot(x - m.x, y - m.y);
    bolts.push({ x0: m.x, y0: m.y, x1: x, y1: y, t0: now, dur: Math.max(70, dist / 2.6) });
    fx.push({ type: "ring", x: m.x, y: m.y, t0: now, life: 160, r: 16, color: "255,210,63" });
    bot.classList.remove("recoil"); void bot.offsetWidth; bot.classList.add("recoil");
    reticle.classList.remove("fire"); void reticle.offsetWidth; reticle.classList.add("fire");
    pew();
  }

  function addScore(n) { score += n; scoreEl.textContent = score; }

  function impact(x, y) {
    var now = performance.now();
    fx.push({ type: "ring", x: x, y: y, t0: now, life: 380, r: RADIUS * 1.4, color: "255,61,242" });
    for (var i = 0; i < 26; i++) {
      var a = Math.random() * Math.PI * 2, s = 150 + Math.random() * 520;
      fx.push({
        type: "spark", x: x, y: y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 120,
        t0: now, life: 380 + Math.random() * 380, size: 1.5 + Math.random() * 2.5,
        color: ["255,210,63", "255,61,242", "34,230,255", "255,255,255"][i % 4]
      });
    }

    var hitAny = false, seen = new Set();
    var samples = [[0, 0]];
    for (var k = 0; k < 8; k++) samples.push([Math.cos(k * Math.PI / 4) * RADIUS * 0.6, Math.sin(k * Math.PI / 4) * RADIUS * 0.6]);
    samples.forEach(function (s) {
      var el = document.elementFromPoint(x + s[0], y + s[1]);
      if (el && el.classList.contains("frag-ch")) el = el.closest(".frag-wrapped") || el.parentElement;
      if (!el || seen.has(el) || isUi(el)) return;
      seen.add(el);
      if (el.tagName === "IMG") {
        if (shatterImage(el, x, y)) hitAny = true;
        return;
      }
      var item = el.closest(ITEM_SEL);
      if (item && !isUi(item)) {
        if (shatterElement(item, x, y, 3, 2)) hitAny = true;
        return;
      }
      if (blastText(el, x, y)) { hitAny = true; return; }
      if (s === samples[0]) {
        var block = el.closest(BLOCK_SEL);
        if (block && shatterElement(block, x, y, 4, 3)) hitAny = true;
      }
    });

    boom(hitAny);
    var main = document.querySelector("main") || document.body;
    main.classList.remove("shake"); void main.offsetWidth; main.classList.add("shake");
  }

  /* ---------- Text destruction ---------- */

  var SKIP = /^(SCRIPT|STYLE|NOSCRIPT|TEXTAREA|INPUT|SELECT|OPTION|CANVAS|SVG|IFRAME|HTML|BODY)$/;

  function wrapText(el) {
    if (el.__fragWrapped || SKIP.test(el.tagName) || el.closest("svg")) return;
    if ((el.textContent || "").length > 4000) return;
    el.__fragWrapped = true;
    el.classList.add("frag-wrapped");
    var walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
      acceptNode: function (n) {
        var p = n.parentNode;
        if (!p || SKIP.test(p.nodeName) || (p.classList && p.classList.contains("frag-ch"))) return NodeFilter.FILTER_REJECT;
        if (p.closest && (p.closest("#blaster-ui") || p.closest(".blaster-hud"))) return NodeFilter.FILTER_REJECT;
        return /\S/.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
      }
    });
    var list = [];
    while (walker.nextNode()) list.push(walker.currentNode);
    list.forEach(function (tn) {
      var run = document.createElement("span");
      run.className = "frag-run";
      var text = tn.nodeValue, buf = "";
      for (var ch of text) {
        if (/\s/.test(ch)) { buf += ch; continue; }
        if (buf) { run.appendChild(document.createTextNode(buf)); buf = ""; }
        var sp = document.createElement("span");
        sp.className = "frag-ch";
        sp.textContent = ch;
        run.appendChild(sp);
      }
      if (buf) run.appendChild(document.createTextNode(buf));
      tn.parentNode.replaceChild(run, tn);
      wrapRecords.push({ original: tn, nodes: [run], el: el });
    });
  }

  function blastText(el, x, y) {
    if (el === document.documentElement || el === document.body || el.matches("main, section, .page, .section, .frag-layer")) return false;
    wrapText(el);
    var chars = el.querySelectorAll(".frag-ch");
    var n = 0;
    for (var i = 0; i < chars.length; i++) {
      var sp = chars[i];
      if (sp.__blasted || sp.closest(".frag-hidden")) continue;
      var r = sp.getBoundingClientRect();
      if (r.bottom < -50 || r.top > H + 50) continue;
      var cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      var d = Math.hypot(cx - x, cy - y);
      if (d > RADIUS) continue;
      blastChar(sp, r, cx, cy, x, y, d);
      n++;
    }
    if (n) addScore(n);
    return n > 0;
  }

  var GRAD_COLORS = ["#22e6ff", "#8b5cff", "#ff3df2"];

  function blastChar(sp, r, cx, cy, x, y, d) {
    sp.__blasted = true;
    sp.classList.add("frag-hidden");
    hiddenEls.push(sp);
    if (pieces.length >= MAX_PIECES) return;
    var cs = getComputedStyle(sp);
    var color = cs.color;
    if (/rgba\(0, 0, 0, 0\)|transparent/.test(color)) color = GRAD_COLORS[Math.floor(Math.random() * 3)];
    var ch = sp.textContent;
    if (cs.textTransform === "uppercase") ch = ch.toUpperCase();
    var dx = cx - x, dy = cy - y, dn = d || 1;
    var power = 380 + (1 - d / RADIUS) * 700 + Math.random() * 250;
    pieces.push({
      kind: "char", ch: ch, src: sp,
      font: cs.fontStyle + " " + cs.fontWeight + " " + cs.fontSize + " " + cs.fontFamily,
      color: color, w: r.width, h: r.height, hr: r.height / 2,
      x: cx, y: cy, vx: (dx / dn) * power + (Math.random() - 0.5) * 200,
      vy: (dy / dn) * power - 380 - Math.random() * 380,
      rot: 0, vr: (Math.random() - 0.5) * 18, sleep: false
    });
  }

  /* ---------- Image destruction ---------- */

  function renderImage(img, w, h) {
    var off = document.createElement("canvas");
    off.width = Math.max(1, Math.round(w)); off.height = Math.max(1, Math.round(h));
    var c = off.getContext("2d"), cs = getComputedStyle(img);
    var br = cs.borderTopLeftRadius;
    var rad = br.indexOf("%") > -1 ? Math.min(w, h) * parseFloat(br) / 100 : parseFloat(br) || 0;
    if (rad > 0) {
      c.beginPath();
      if (c.roundRect) c.roundRect(0, 0, w, h, Math.min(rad, Math.min(w, h) / 2)); else c.rect(0, 0, w, h);
      c.clip();
    }
    var iw = img.naturalWidth, ih = img.naturalHeight, fit = cs.objectFit;
    if (fit === "cover" || fit === "contain") {
      var s = fit === "cover" ? Math.max(w / iw, h / ih) : Math.min(w / iw, h / ih);
      var dw = iw * s, dh = ih * s;
      c.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
    } else {
      c.drawImage(img, 0, 0, w, h);
    }
    return off;
  }

  function shatterImage(img, x, y) {
    if (img.__shattered || !img.complete || !img.naturalWidth) return false;
    var r = img.getBoundingClientRect();
    if (r.width < 12 || r.height < 12) return false;
    img.__shattered = true;
    img.classList.add("frag-hidden");
    hiddenEls.push(img);
    var off;
    try { off = renderImage(img, r.width, r.height); } catch (e) { return true; }

    var cols = Math.max(4, Math.min(10, Math.round(r.width / 55)));
    var rows = Math.max(3, Math.min(10, Math.round(r.height / 55)));
    var cw = r.width / cols, chh = r.height / rows;
    triangulate(r.width, r.height, cols, rows).forEach(function (t) {
      if (pieces.length >= MAX_PIECES) return;
      var gx = (t[0].x + t[1].x + t[2].x) / 3, gy = (t[0].y + t[1].y + t[2].y) / 3;
      var px = r.left + gx, py = r.top + gy;
      var dx = px - x, dy = py - y, dn = Math.hypot(dx, dy) || 1;
      var power = 250 + Math.random() * 500 + Math.max(0, 300 - dn);
      pieces.push({
        kind: "shard", src: img, img: off, gx: gx, gy: gy,
        pts: t.map(function (p) { return { x: p.x - gx, y: p.y - gy }; }),
        hr: Math.min(cw, chh) / 3,
        x: px, y: py, vx: (dx / dn) * power + (Math.random() - 0.5) * 150,
        vy: (dy / dn) * power - 300 - Math.random() * 300,
        rot: 0, vr: (Math.random() - 0.5) * 10, sleep: false
      });
    });
    addScore(25);
    for (var s = 0; s < 30; s++) {
      var an = Math.random() * Math.PI * 2, sp = 200 + Math.random() * 600;
      fx.push({ type: "spark", x: x, y: y, vx: Math.cos(an) * sp, vy: Math.sin(an) * sp - 200, t0: performance.now(), life: 600, size: 2 + Math.random() * 3, color: "255,255,255" });
    }
    return true;
  }

  function triangulate(w, h, cols, rows) {
    var cw = w / cols, chh = h / rows, P = [], tris = [], i, j;
    for (j = 0; j <= rows; j++) {
      P.push([]);
      for (i = 0; i <= cols; i++) {
        var edgeX = i === 0 || i === cols, edgeY = j === 0 || j === rows;
        P[j].push({
          x: i * cw + (edgeX ? 0 : (Math.random() - 0.5) * cw * 0.7),
          y: j * chh + (edgeY ? 0 : (Math.random() - 0.5) * chh * 0.7)
        });
      }
    }
    for (j = 0; j < rows; j++) {
      for (i = 0; i < cols; i++) {
        var a = P[j][i], b = P[j][i + 1], c = P[j + 1][i + 1], d = P[j + 1][i];
        if (Math.random() < 0.5) { tris.push([a, b, c]); tris.push([a, c, d]); }
        else { tris.push([a, b, d]); tris.push([b, c, d]); }
      }
    }
    return tris;
  }

  /* ---------- Element destruction (buttons, badges, cards) ---------- */

  var ITEM_SEL = ".btn, .hero-tag, .badge, .chips li, .filter-btn, .social, .nav-links a, .brand, .status-pill, " +
    ".pub .year, .pub .venue, .ticon, .trophy, .icon, .new-tag, .stat, .search, .kicker, .tag";
  var BLOCK_SEL = ".panel, .ring, .t-card .media";
  var COPY = ["color", "backgroundColor", "backgroundImage", "backgroundSize", "backgroundPosition", "borderTop", "borderRight",
    "borderBottom", "borderLeft", "borderRadius", "boxShadow", "padding", "fontFamily", "fontSize", "fontWeight", "lineHeight",
    "letterSpacing", "textAlign", "textTransform", "whiteSpace", "display", "alignItems", "justifyContent", "flexDirection",
    "flexWrap", "gap", "gridTemplateColumns", "overflow", "webkitMask", "mask"];

  var layer = document.createElement("div");
  layer.className = "frag-layer";
  layer.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:5400;overflow:hidden";
  document.body.appendChild(layer);

  function shatterElement(el, x, y, maxCols, maxRows) {
    if (el.__shattered || el.closest(".frag-hidden") || isUi(el)) return false;
    var r = el.getBoundingClientRect();
    if (r.width < 8 || r.height < 8 || r.width * r.height > 1000 * 800) return false;
    el.__shattered = true;

    var cs = getComputedStyle(el), proto = el.cloneNode(true);
    proto.removeAttribute("id");
    COPY.forEach(function (p) { if (cs[p]) proto.style[p] = cs[p]; });
    proto.style.position = "fixed";
    proto.style.left = r.left + "px";
    proto.style.top = r.top + "px";
    proto.style.width = r.width + "px";
    proto.style.height = r.height + "px";
    proto.style.margin = "0";
    proto.style.boxSizing = "border-box";
    proto.style.opacity = "1";
    proto.style.transition = "none";
    proto.style.animation = "none";
    proto.style.backdropFilter = "none";
    proto.style.transform = "none";
    if (/rgba?\(0, 0, 0, 0\)|transparent/.test(cs.backgroundColor) && cs.backgroundImage === "none" && el.classList.contains("panel")) {
      proto.style.backgroundColor = "rgba(14,17,36,0.92)";
    }

    el.classList.add("frag-hidden");
    hiddenEls.push(el);

    var cols = Math.max(2, Math.min(maxCols, Math.round(r.width / 80)));
    var rows = Math.max(1, Math.min(maxRows, Math.round(r.height / 70)));
    var cw = r.width / cols, chh = r.height / rows;
    triangulate(r.width, r.height, cols, rows).forEach(function (t) {
      var gx = (t[0].x + t[1].x + t[2].x) / 3, gy = (t[0].y + t[1].y + t[2].y) / 3;
      var node = proto.cloneNode(true);
      node.style.clipPath = "polygon(" + t.map(function (p) { return p.x + "px " + p.y + "px"; }).join(",") + ")";
      node.style.transformOrigin = gx + "px " + gy + "px";
      layer.appendChild(node);
      var px = r.left + gx, py = r.top + gy;
      var dx = px - x, dy = py - y, dn = Math.hypot(dx, dy) || 1;
      var power = 250 + Math.random() * 450 + Math.max(0, 250 - dn);
      pieces.push({
        kind: "dom", node: node, src: el, gx: gx, gy: gy, x0: px, y0: py,
        hr: Math.min(cw, chh) / 3,
        x: px, y: py, vx: (dx / dn) * power + (Math.random() - 0.5) * 150,
        vy: (dy / dn) * power - 300 - Math.random() * 300,
        rot: 0, vr: (Math.random() - 0.5) * 9, sleep: false
      });
    });
    addScore(15);
    return true;
  }

  /* ---------- Rebuild ---------- */

  function rebuild() {
    if (!pieces.length && !hiddenEls.length) return;
    rebuilding = true;
    var now = performance.now();
    pieces.forEach(function (p) {
      var tx, ty;
      if (p.kind === "char") {
        var r = p.src.getBoundingClientRect();
        tx = r.left + r.width / 2; ty = r.top + r.height / 2;
      } else {
        var ri = p.src.getBoundingClientRect();
        tx = ri.left + p.gx; ty = ri.top + p.gy;
      }
      var turns = Math.round(p.rot / (Math.PI * 2));
      p.from = { x: p.x, y: p.y, rot: p.rot };
      p.to = { x: tx, y: ty, rot: turns * Math.PI * 2 };
      p.ctrl = { x: (p.x + tx) / 2 + (Math.random() - 0.5) * 300, y: Math.min(p.y, ty) - 120 - Math.random() * 260 };
      p.t0 = now + Math.random() * 550;
      p.dur = 750 + Math.random() * 450;
    });
    setTimeout(chime, 900);
    start();
  }

  function finishRebuild() {
    hiddenEls.forEach(function (el) {
      el.classList.remove("frag-hidden");
      el.__blasted = false;
      el.__shattered = false;
    });
    hiddenEls = [];
    for (var i = wrapRecords.length - 1; i >= 0; i--) {
      var rec = wrapRecords[i], first = rec.nodes[0];
      if (first && first.parentNode) {
        first.parentNode.insertBefore(rec.original, first);
        rec.nodes.forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
      }
      rec.el.__fragWrapped = false;
      rec.el.classList.remove("frag-wrapped");
    }
    document.querySelectorAll(".frag-wrapped").forEach(function (el) { el.classList.remove("frag-wrapped"); el.__fragWrapped = false; });
    wrapRecords = [];
    pieces = [];
    layer.innerHTML = "";
    rebuilding = false;
    score = 0;
    scoreEl.textContent = "0";
  }

  /* ---------- Loop ---------- */

  function start() {
    if (running) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(loop);
  }

  function stopIfIdle() {
    if (!active && !rebuilding && !fx.length && !bolts.length) {
      running = false;
      ctx.clearRect(0, 0, W, H);
      return true;
    }
    return false;
  }

  var last = 0;
  function ease(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  function loop(now) {
    try { frame(now); } catch (e) { console.error(e); }
    if (!stopIfIdle()) requestAnimationFrame(loop);
  }

  function frame(now) {
    var dt = Math.min(0.033, Math.max(0, now - last) / 1000);
    last = now;

    if (firing && active && now - lastShot > 120) shoot(mouse.x, mouse.y);

    ctx.clearRect(0, 0, W, H);

    var allHome = true;
    for (var i = 0; i < pieces.length; i++) {
      var p = pieces[i];
      if (rebuilding) {
        var t = Math.max(0, Math.min(1, (now - p.t0) / p.dur));
        if (t < 1) allHome = false;
        var e = ease(t), u = 1 - e;
        p.x = u * u * p.from.x + 2 * u * e * p.ctrl.x + e * e * p.to.x;
        p.y = u * u * p.from.y + 2 * u * e * p.ctrl.y + e * e * p.to.y;
        p.rot = p.from.rot + (p.to.rot - p.from.rot) * e;
      } else if (!p.sleep) {
        p.vy += G * dt;
        p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
        var floor = H - p.hr;
        if (p.y > floor) {
          p.y = floor;
          p.vy *= -0.32; p.vx *= 0.78; p.vr *= 0.6;
          if (Math.abs(p.vy) < 60) p.vy = 0;
          if (p.vy === 0 && Math.abs(p.vx) < 6) { p.sleep = true; }
        }
        if (p.x < 6) { p.x = 6; p.vx = Math.abs(p.vx) * 0.5; }
        if (p.x > W - 6) { p.x = W - 6; p.vx = -Math.abs(p.vx) * 0.5; }
      }
      drawPiece(p);
    }

    if (rebuilding && allHome) finishRebuild();

    for (i = bolts.length - 1; i >= 0; i--) {
      var b = bolts[i], k = Math.max(0, (now - b.t0) / b.dur);
      if (k >= 1) { bolts.splice(i, 1); impact(b.x1, b.y1); continue; }
      var hx = b.x0 + (b.x1 - b.x0) * k, hy = b.y0 + (b.y1 - b.y0) * k;
      var k2 = Math.max(0, k - 0.25);
      var tx2 = b.x0 + (b.x1 - b.x0) * k2, ty2 = b.y0 + (b.y1 - b.y0) * k2;
      ctx.save();
      ctx.lineCap = "round";
      ctx.shadowBlur = 18; ctx.shadowColor = "#ff3df2";
      ctx.strokeStyle = "rgba(255,61,242,0.9)"; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(tx2, ty2); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(tx2, ty2); ctx.lineTo(hx, hy); ctx.stroke();
      ctx.restore();
    }

    for (i = fx.length - 1; i >= 0; i--) {
      var f = fx[i], lf = Math.max(0, (now - f.t0) / f.life);
      if (lf >= 1) { fx.splice(i, 1); continue; }
      if (f.type === "spark") {
        f.vy += 900 * dt; f.x += f.vx * dt; f.y += f.vy * dt;
        ctx.fillStyle = "rgba(" + f.color + "," + (1 - lf) + ")";
        ctx.fillRect(f.x - f.size / 2, f.y - f.size / 2, f.size, f.size);
      } else if (f.type === "ring") {
        ctx.strokeStyle = "rgba(" + f.color + "," + (1 - lf) + ")";
        ctx.lineWidth = 3 * (1 - lf) + 0.5;
        ctx.beginPath(); ctx.arc(f.x, f.y, f.r * ease(lf), 0, Math.PI * 2); ctx.stroke();
      }
    }
  }

  function drawPiece(p) {
    if (p.kind === "dom") {
      if (p.sleep && !rebuilding) return;
      p.node.style.transform = "translate(" + (p.x - p.x0) + "px," + (p.y - p.y0) + "px) rotate(" + p.rot + "rad)";
      return;
    }
    if (p.x < -200 || p.x > W + 200 || p.y < -300 || p.y > H + 300) return;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    if (p.kind === "char") {
      ctx.font = p.font;
      ctx.fillStyle = p.color;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(p.ch, 0, p.h * 0.04);
    } else {
      ctx.beginPath();
      ctx.moveTo(p.pts[0].x, p.pts[0].y);
      ctx.lineTo(p.pts[1].x, p.pts[1].y);
      ctx.lineTo(p.pts[2].x, p.pts[2].y);
      ctx.closePath();
      ctx.save();
      ctx.clip();
      ctx.drawImage(p.img, -p.gx, -p.gy);
      ctx.restore();
      if (!rebuilding) {
        ctx.strokeStyle = "rgba(255,255,255,0.25)";
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  window.Blaster = { isActive: function () { return active; } };
})();
