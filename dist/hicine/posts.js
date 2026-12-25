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

// providers/hicine/posts.ts
var posts_exports = {};
__export(posts_exports, {
  getPosts: () => getPosts,
  getSearchPosts: () => getSearchPosts
});

var BASE_URL = "https://hicine.one";
var headers = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Referer: BASE_URL + "/"
};
function mapItems(items = []) {
  const posts = [];
  const seen = /* @__PURE__ */ new Set();
  for (const item of items) {
    if (!(item == null ? void 0 : item.id) || seen.has(item.id)) continue;
    seen.add(item.id);
    const title = (item.title || item.full || "").trim();
    if (!title) continue;
    posts.push({
      title,
      link: `${BASE_URL}/title/${item.id}`,
      image: item.poster || ""
    });
  }
  return posts;
}
__name(mapItems, "mapItems");
var getPosts = /* @__PURE__ */ __name(function(_0) {
  return __async(this, arguments, function* ({
    filter = "list:src=v&cat=latest",
    page = 1,
    signal,
    providerContext
  }) {
    var _a;
    try {
      const { axios } = providerContext;
      let url;
      if (filter.startsWith("list:")) {
        url = `${BASE_URL}/hapi/list?${filter.slice(5)}&page=${page}`;
      } else if (filter.startsWith("browse:")) {
        url = `${BASE_URL}/hapi/browse?${filter.slice(7)}&page=${page}`;
      } else {
        url = `${BASE_URL}/hapi/list?src=v&cat=latest&page=${page}`;
      }
      const res = yield axios.get(url, { headers, signal });
      return mapItems((_a = res.data) == null ? void 0 : _a.items);
    } catch (err) {
      console.error("Hicine getPosts error:", (err == null ? void 0 : err.message) || err);
      return [];
    }
  });
}, "getPosts");
var getSearchPosts = /* @__PURE__ */ __name(function(_0) {
  return __async(this, arguments, function* ({
    searchQuery,
    page = 1,
    signal,
    providerContext
  }) {
    var _a;
    try {
      const { axios } = providerContext;
      const q = encodeURIComponent(String(searchQuery || "").trim());
      if (!q) return [];
      const url = `${BASE_URL}/hapi/search?q=${q}&page=${page}`;
      const res = yield axios.get(url, { headers, signal });
      return mapItems((_a = res.data) == null ? void 0 : _a.items);
    } catch (err) {
      console.error("Hicine getSearchPosts error:", (err == null ? void 0 : err.message) || err);
      return [];
    }
  });
}, "getSearchPosts");
exports.getPosts = getPosts;
exports.getSearchPosts = getSearchPosts;
// Annotate the CommonJS export names for ESM import in node:

