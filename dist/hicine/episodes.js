// @vega-provider hicine
// @vega-version 1.0.1
"use strict";
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);
var __async = (__this, __arguments, generator) => {
  return new Promise((resolve, reject) => {
    var fulfilled = (value) => {
      try {
        step(generator.next(value));
      } catch (e) {
        reject(e);
      }
    };
    var rejected = (value) => {
      try {
        step(generator.throw(value));
      } catch (e) {
        reject(e);
      }
    };
    var step = (x) => x.done ? resolve(x.value) : Promise.resolve(x.value).then(fulfilled, rejected);
    step((generator = generator.apply(__this, __arguments)).next());
  });
};

// providers/hicine/episodes.ts
var episodes_exports = {};
__export(episodes_exports, {
  getEpisodes: () => getEpisodes
});

var BASE_URL = "https://hicine.one";
var headers = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Referer: BASE_URL + "/"
};
var getEpisodes = /* @__PURE__ */ __name(function(_0) {
  return __async(this, arguments, function* ({
    url,
    signal,
    providerContext
  }) {
    var _a;
    try {
      const { axios } = providerContext;
      const key = String(url || "").trim();
      if (!key) return [];
      const apiUrl = `${BASE_URL}/hapi/g?k=${encodeURIComponent(key)}`;
      const res = yield axios.get(apiUrl, { headers, signal });
      const items = Array.isArray((_a = res.data) == null ? void 0 : _a.items) ? res.data.items : [];
      const episodes = [];
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const hosts = Array.isArray(item == null ? void 0 : item.hosts) ? item.hosts.filter((h) => h && h.k) : [];
        if (hosts.length === 0) continue;
        const title = item.ep != null && String(item.ep).trim() !== "" ? `Episode ${item.ep}` : item.title || `Episode ${i + 1}`;
        episodes.push({
          title,
          link: `hosts:${JSON.stringify(hosts)}`
        });
      }
      return episodes;
    } catch (err) {
      console.error("Hicine getEpisodes error:", (err == null ? void 0 : err.message) || err);
      return [];
    }
  });
}, "getEpisodes");
exports.getEpisodes = getEpisodes;
// Annotate the CommonJS export names for ESM import in node:

