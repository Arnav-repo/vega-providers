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

// providers/hicine/meta.ts
var meta_exports = {};
__export(meta_exports, {
  getMeta: () => getMeta
});

var BASE_URL = "https://hicine.one";
var headers = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Referer: BASE_URL + "/"
};
function extractTitleId(link) {
  var _a;
  const clean = String(link || "").trim();
  if (clean.includes("/title/")) {
    return ((_a = clean.split("/title/").pop()) == null ? void 0 : _a.split(/[?#]/)[0]) || clean;
  }
  return clean;
}
__name(extractTitleId, "extractTitleId");
function normalizeQuality(quality) {
  if (!quality) return void 0;
  const match = String(quality).match(/\b(2160|1080|720|480|360)p?\b/i);
  return match ? match[1] : void 0;
}
__name(normalizeQuality, "normalizeQuality");
var getMeta = /* @__PURE__ */ __name(function(_0) {
  return __async(this, arguments, function* ({
    link,
    signal,
    providerContext
  }) {
    try {
      const { axios } = providerContext;
      const id = extractTitleId(link);
      const url = `${BASE_URL}/hapi/t?c=${encodeURIComponent(id)}`;
      const res = yield axios.get(url, { headers, signal });
      const data = res.data || {};
      const meta = data.meta || {};
      const title = (data.title || meta.name || "").trim();
      const synopsis = (meta.description || data.plot || "").trim();
      const image = meta.background || meta.poster || "";
      const poster = meta.poster || "";
      const logo = meta.logo || "";
      const imdbId = data.imdb || "";
      const isSeries = data.kind === "series" || data.kind === "tv";
      const type = isSeries ? "series" : "movie";
      const linkList = [];
      const groups = Array.isArray(data.groups) ? data.groups : [];
      for (const group of groups) {
        if (!(group == null ? void 0 : group.k)) continue;
        const quality = normalizeQuality(group.quality);
        if (isSeries) {
          const label = group.head || (group.season ? `Season ${group.season}${group.quality ? ` (${group.quality})` : ""}` : `Episodes${group.quality ? ` (${group.quality})` : ""}`);
          linkList.push({
            title: label,
            quality,
            episodesLink: group.k
          });
        } else {
          const label = group.head || `${title}${group.quality ? ` (${group.quality})` : ""}${group.size ? ` [${group.size}]` : ""}`;
          linkList.push({
            title: label,
            quality,
            directLinks: [
              {
                title: label,
                link: `group:${group.k}`,
                type: "movie"
              }
            ]
          });
        }
      }
      return {
        title,
        synopsis,
        image,
        poster: poster || void 0,
        logo: logo || void 0,
        imdbId,
        type,
        tags: Array.isArray(meta.genres) ? meta.genres : void 0,
        cast: Array.isArray(meta.cast) ? meta.cast : void 0,
        rating: meta.rating ? String(meta.rating) : void 0,
        linkList
      };
    } catch (err) {
      console.error("Hicine getMeta error:", (err == null ? void 0 : err.message) || err);
      return {
        title: "",
        synopsis: "",
        image: "",
        imdbId: "",
        type: "movie",
        linkList: []
      };
    }
  });
}, "getMeta");
exports.getMeta = getMeta;
// Annotate the CommonJS export names for ESM import in node:

