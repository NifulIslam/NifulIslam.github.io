(function () {
  "use strict";
  var cfg = window.TRACKER_CONFIG || {};
  var host = location.hostname;
  if (location.protocol === "file:" || /^(localhost|127\.|0\.0\.0\.0|\[::1\])/.test(host)) return;
  try { if (localStorage.getItem("radar-ignore") === "1") return; } catch (e) { return; }

  var ABACUS = "https://abacus.jasoncameron.dev/hit/" + cfg.abacusNamespace + "/";
  function hit(key) { fetch(ABACUS + key, { keepalive: true }).catch(function () {}); }

  var SOURCES = [
    ["cv", /^(cv|resume)\b/],
    ["scholar", /scholar\.google/], ["google", /google\./], ["bing", /bing\./], ["duckduckgo", /duckduckgo/],
    ["linkedin", /linkedin|lnkd\.in/], ["github", /github/], ["twitter", /twitter|(^|\.)x\.com|^t\.co$/],
    ["facebook", /facebook|^fb\.|messenger/], ["reddit", /reddit/], ["youtube", /youtube|youtu\.be/],
    ["ai", /chatgpt|openai|perplexity|claude|gemini|copilot/], ["kaggle", /kaggle/],
    ["researchgate", /researchgate/], ["university", /\.edu($|\.)|\.ac\./], ["email", /mail\./]
  ];

  function classify(refHost, utm) {
    var probe = (utm + " " + refHost).toLowerCase();
    for (var i = 0; i < SOURCES.length; i++) if (SOURCES[i][1].test(probe)) return SOURCES[i][0];
    return refHost || utm ? "other" : "direct";
  }

  var page = (document.body.getAttribute("data-page") || "home").toLowerCase().replace(/[^a-z0-9-]/g, "-");
  var ref = document.referrer, refHost = "";
  try { refHost = ref ? new URL(ref).hostname.replace(/^www\./, "") : ""; } catch (e) {}
  var internal = refHost && refHost === host.replace(/^www\./, "");
  var params = new URLSearchParams(location.search);
  var utm = params.get("utm_source") || params.get("ref") || params.get("source") || "";

  var newSession = !sessionStorage.getItem("radar-s");
  var sid = sessionStorage.getItem("radar-s") || Math.random().toString(36).slice(2, 10);
  sessionStorage.setItem("radar-s", sid);
  var vid = localStorage.getItem("radar-v");
  var newVisitor = !vid;
  if (!vid) { vid = Math.random().toString(36).slice(2, 10); localStorage.setItem("radar-v", vid); }

  var src = sessionStorage.getItem("radar-src");
  if (!src) {
    src = internal ? "direct" : classify(refHost, utm);
    sessionStorage.setItem("radar-src", src);
  }

  hit("pv-total");
  hit("pv-" + page);
  if (newVisitor) hit("u-total");
  if (newSession) {
    var d = new Date();
    hit("s-total");
    hit("src-" + src);
    hit("day-" + d.getUTCFullYear() + String(d.getUTCMonth() + 1).padStart(2, "0") + String(d.getUTCDate()).padStart(2, "0"));
  }

  function geo() {
    var cached = sessionStorage.getItem("radar-geo");
    if (cached) return Promise.resolve(JSON.parse(cached));
    return fetch("https://get.geojs.io/v1/ip/geo.json")
      .then(function (r) { return r.json(); })
      .then(function (g) {
        var out = {
          cc: g.country_code || "ZZ", country: g.country || "", region: g.region || "", city: g.city || "",
          continent: g.continent_code || "", tz: g.timezone || "",
          lat: g.latitude ? Math.round(parseFloat(g.latitude) * 10) / 10 : null,
          lon: g.longitude ? Math.round(parseFloat(g.longitude) * 10) / 10 : null
        };
        sessionStorage.setItem("radar-geo", JSON.stringify(out));
        return out;
      })
      .catch(function () { return { cc: "ZZ" }; });
  }

  geo().then(function (g) {
    if (newSession) {
      var list = cfg.countries || [];
      hit("cc-" + (list.indexOf(g.cc) > -1 ? g.cc.toLowerCase() : "zz"));
      if (g.continent) hit("ct-" + g.continent.toLowerCase());
    }
    if (!cfg.firebaseUrl) return;
    var ua = navigator.userAgent;
    var record = {
      t: { ".sv": "timestamp" },
      page: page,
      path: location.pathname,
      ref: internal ? "" : ref.slice(0, 300),
      refHost: internal ? "" : refHost,
      src: src,
      utm: utm.slice(0, 80),
      cc: g.cc || "ZZ", country: g.country || "", region: g.region || "", city: g.city || "",
      lat: g.lat, lon: g.lon, tz: g.tz || "",
      lang: navigator.language || "",
      device: /iPad|Tablet/i.test(ua) ? "tablet" : /Mobi|Android/i.test(ua) ? "mobile" : "desktop",
      browser: /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Other",
      screen: screen.width + "x" + screen.height,
      sid: sid, vid: vid, newSession: newSession, newVisitor: newVisitor
    };
    fetch(cfg.firebaseUrl.replace(/\/$/, "") + "/visits.json", {
      method: "POST",
      body: JSON.stringify(record),
      keepalive: true
    }).catch(function () {});
  });
})();
