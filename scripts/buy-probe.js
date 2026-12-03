/* Apple buyProduct 请求抓取器 —— 抓出购买请求里的 offerName / price / salableAdamId */
"use strict";

(function () {
  var VERSION = "buy-probe-v1";
  var KEY = "apple.buy.v1";
  var MAX_ENTRIES = 40;

  var url = (typeof $request === "object" && $request) ? $request.url : "";
  if (typeof url !== "string" || !/buyProduct/.test(url)) {
    $done({});
    return;
  }

  // 请求体是 form-urlencoded，可能是 buyParams=... 嵌套
  var body = "";
  try {
    body = (typeof $request === "object" && $request && typeof $request.body === "string") ? $request.body : "";
  } catch (error) {}
  var decoded = body;
  try { decoded = decodeURIComponent(body); } catch (error) {}
  // 有些实现会套两层编码
  try { decoded = decodeURIComponent(decoded); } catch (error) {}

  function field(name) {
    var re = new RegExp("(?:^|[&?\\s\"])" + name + "=([^&\\s\"\\\\]+)");
    var m = re.exec(decoded);
    return m ? m[1] : "";
  }

  var entry = {
    at: new Date().toISOString(),
    host: hostOf(url),
    offerName: field("offerName"),
    price: field("price"),
    adamId: field("salableAdamId"),
    productType: field("productType"),
    pricingParameters: field("pricingParameters"),
    appAdamId: field("appAdamId"),
    // 原始体截一段，字段名改了也能人工看
    raw: decoded.slice(0, 900)
  };

  save(entry);
  $done({});

  function hostOf(u) {
    var m = /^https?:\/\/([^\/?#]+)/.exec(u);
    return m ? m[1].toLowerCase().slice(0, 90) : "";
  }

  function save(item) {
    var state = { schemaVersion: 1, version: VERSION, updatedAt: "", entries: [] };
    try {
      if (typeof $persistentStore !== "undefined" && typeof $persistentStore.read === "function") {
        var raw = JSON.parse($persistentStore.read(KEY) || "{}");
        if (raw && raw.schemaVersion === 1) state = raw;
      }
    } catch (error) {}

    state.schemaVersion = 1;
    state.version = VERSION;
    state.updatedAt = item.at;
    state.entries = Array.isArray(state.entries) ? state.entries : [];
    state.entries.push(item);
    if (state.entries.length > MAX_ENTRIES) state.entries = state.entries.slice(-MAX_ENTRIES);

    try {
      if (typeof $persistentStore !== "undefined" && typeof $persistentStore.write === "function") {
        $persistentStore.write(JSON.stringify(state), KEY);
      }
    } catch (error) {}
  }
})();
