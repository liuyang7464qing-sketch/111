/* 苹果侧抓包 · 响应端（只记录，不修改任何响应） */
"use strict";

(function () {
  var VERSION = "apple-probe-v1";
  var KEY = "apple.probe.v1";
  var MAX_ENTRIES = 120;
  var MAX_IDS = 240;
  var BODY_LIMIT = 800000;

  var url = (typeof $request === "object" && $request) ? $request.url : "";
  if (typeof url !== "string" || !/^https:\/\//.test(url)) {
    $done({});
    return;
  }

  var host = hostOf(url);
  var status = 0;
  var body = "";
  try {
    status = Number(($response && $response.status) || 0);
    body = ($response && typeof $response.body === "string") ? $response.body : "";
  } catch (error) {}

  var ids = extractIds(url);
  if (body && body.length <= BODY_LIMIT) ids = ids.concat(extractIds(body));
  record("res", host, routeOf(url), String(status), body ? body.length : 0, ids);

  // 原样放行，绝不改动
  $done({});

  function hostOf(u) {
    var m = /^https?:\/\/([^\/?#]+)/.exec(u);
    return m ? m[1].toLowerCase().slice(0, 90) : "";
  }

  function routeOf(u) {
    var m = /^https?:\/\/[^\/?#]+(\/[^?#]*)/.exec(u);
    var p = m ? m[1] : "/";
    return (p || "/").slice(0, 130);
  }

  function extractIds(value) {
    var out = [];
    if (typeof value !== "string" || !value) return out;
    var re = /com\.google\.[A-Za-z0-9._-]{2,80}|g1\.[A-Za-z0-9._-]{2,80}|oai_[A-Za-z0-9_]{2,80}/g;
    var m;
    while ((m = re.exec(value)) !== null) {
      out.push(m[0]);
      if (out.length > 80) break;
    }
    return out;
  }

  function uniq(arr) {
    var seen = Object.create(null), out = [];
    arr.forEach(function (x) {
      if (typeof x === "string" && x && !seen[x]) { seen[x] = 1; out.push(x); }
    });
    return out;
  }

  function record(side, host, route, method, len, ids) {
    var state = { schemaVersion: 1, version: VERSION, updatedAt: "", entries: [], hosts: {}, idCounts: {} };
    try {
      if (typeof $persistentStore !== "undefined" && typeof $persistentStore.read === "function") {
        var raw = JSON.parse($persistentStore.read(KEY) || "{}");
        if (raw && raw.schemaVersion === 1) state = raw;
      }
    } catch (error) {}

    var now = new Date().toISOString();
    state.schemaVersion = 1;
    state.version = VERSION;
    state.updatedAt = now;
    state.entries = Array.isArray(state.entries) ? state.entries : [];
    state.hosts = state.hosts && typeof state.hosts === "object" ? state.hosts : {};
    state.idCounts = state.idCounts && typeof state.idCounts === "object" ? state.idCounts : {};

    state.hosts[host] = (Number(state.hosts[host]) || 0) + 1;

    var clean = uniq(ids).slice(0, 40);
    clean.forEach(function (id) {
      state.idCounts[id] = (Number(state.idCounts[id]) || 0) + 1;
    });
    var keyList = Object.keys(state.idCounts);
    if (keyList.length > MAX_IDS) {
      keyList.sort(function (a, b) { return state.idCounts[b] - state.idCounts[a]; });
      state.idCounts = {};
      keyList.slice(0, MAX_IDS).forEach(function (k) { state.idCounts[k] = 1; });
    }

    state.entries.push({
      at: now, side: side, host: host, route: route,
      method: method, len: len, ids: clean
    });
    if (state.entries.length > MAX_ENTRIES) state.entries = state.entries.slice(-MAX_ENTRIES);

    try {
      if (typeof $persistentStore !== "undefined" && typeof $persistentStore.write === "function") {
        $persistentStore.write(JSON.stringify(state), KEY);
      }
    } catch (error) {}
  }
})();
