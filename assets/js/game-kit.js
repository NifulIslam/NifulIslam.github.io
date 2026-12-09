window.GameKit = (function () {
  "use strict";

  function best(id, score, lowerIsBetter) {
    var key = "hs-" + id, cur = parseFloat(localStorage.getItem(key));
    if (score != null && (isNaN(cur) || (lowerIsBetter ? score < cur : score > cur))) {
      localStorage.setItem(key, score);
      return { best: score, isNew: true };
    }
    return { best: isNaN(cur) ? null : cur, isNew: false };
  }

  function overlay(el, title, text, cta) {
    el.innerHTML = "<h2>" + title + "</h2>" + (text ? "<p>" + text + "</p>" : "") + (cta ? '<div class="blink">' + cta + "</div>" : "");
    el.classList.remove("hide");
  }

  function hide(el) { el.classList.add("hide"); }

  function swipe(el, cb) {
    var sx, sy;
    el.addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive: true });
    el.addEventListener("touchend", function (e) {
      if (sx == null) return;
      var dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) { cb("tap"); return; }
      cb(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? "right" : "left") : (dy > 0 ? "down" : "up"));
      sx = null;
    });
  }

  function keyDir(e) {
    return ({ ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down", a: "left", d: "right", w: "up", s: "down", A: "left", D: "right", W: "up", S: "down" })[e.key];
  }

  function beep(freq, dur, type, vol) {
    if (localStorage.getItem("blaster-muted") === "1") return;
    try {
      var a = beep.ctx || (beep.ctx = new (window.AudioContext || window.webkitAudioContext)());
      var o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
      o.type = type || "square"; o.frequency.value = freq;
      g.gain.setValueAtTime(vol || 0.03, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (dur || 0.08));
      o.connect(g).connect(a.destination);
      o.start(t); o.stop(t + (dur || 0.08) + 0.02);
    } catch (e) {}
  }

  function fitCanvas(canvas, w, h) {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = w * dpr; canvas.height = h * dpr;
    canvas.style.width = w + "px";
    var ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  return { best: best, overlay: overlay, hide: hide, swipe: swipe, keyDir: keyDir, beep: beep, fitCanvas: fitCanvas };
})();
