// @vega-provider nehflix
// @vega-version 1.0.0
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

// providers/nehflix/posts.ts
var posts_exports = {};
__export(posts_exports, {
  getPosts: () => getPosts,
  getSearchPosts: () => getSearchPosts
});


// providers/nehflix/api.ts
var ARETHA_NETFLIX_BASE = "https://api.aretha.cloud/api/v1/monkeytv/netmirror/netflix";
var DEFAULT_NET11_URL = "https://net11.cc";
var NEHFLIX_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";
var cachedConfig = null;
var CONFIG_TTL_MS = 10 * 60 * 1e3;
function getNehflixConfig(providerContext) {
  return __async(this, null, function* () {
    var _a, _b, _c, _d;
    const { axios, kvStore } = providerContext;
    let baseUrlOverride = "";
    let userTHashT = "";
    try {
      if (kvStore) {
        baseUrlOverride = ((_a = yield kvStore.get("baseUrlOverride")) == null ? void 0 : _a.trim()) || "";
        userTHashT = ((_b = yield kvStore.get("t_hash_t")) == null ? void 0 : _b.trim()) || "";
      }
    } catch (e) {
    }
    if (!cachedConfig || Date.now() - cachedConfig.fetchedAt > CONFIG_TTL_MS) {
      try {
        const res = yield axios.get(`${ARETHA_NETFLIX_BASE}/config`, {
          timeout: 8e3
        });
        const entry = (_d = (_c = res.data) == null ? void 0 : _c.data) == null ? void 0 : _d[0];
        if (entry) {
          cachedConfig = {
            baseUrl: typeof entry.baseUrl === "string" && entry.baseUrl.startsWith("http") ? entry.baseUrl.replace(/\/+$/, "") : DEFAULT_NET11_URL,
            keys: Array.isArray(entry.keys) ? entry.keys : [],
            fetchedAt: Date.now()
          };
        }
      } catch (e) {
      }
    }
    const baseUrl = baseUrlOverride && baseUrlOverride.startsWith("http") ? baseUrlOverride.replace(/\/+$/, "") : (cachedConfig == null ? void 0 : cachedConfig.baseUrl) || DEFAULT_NET11_URL;
    const keyMap = /* @__PURE__ */ new Map();
    for (const k of (cachedConfig == null ? void 0 : cachedConfig.keys) || []) {
      if ((k == null ? void 0 : k.keyName) && (k == null ? void 0 : k.keyValue)) {
        keyMap.set(k.keyName, k.keyValue);
      }
    }
    if (userTHashT) {
      keyMap.set("t_hash_t", userTHashT);
    }
    keyMap.set("ott", "nf");
    keyMap.set("hd", "on");
    const cookie = Array.from(keyMap.entries()).map(([k, v]) => `${k}=${v}`).join("; ");
    const headers = {
      "User-Agent": NEHFLIX_UA,
      Referer: `${baseUrl}/home`,
      Origin: baseUrl,
      "X-Requested-With": "XMLHttpRequest",
      Accept: "application/json, text/plain, */*"
    };
    if (cookie) {
      headers["Cookie"] = cookie;
    }
    return { baseUrl, cookie, headers };
  });
}
__name(getNehflixConfig, "getNehflixConfig");
function getPosterUrl(id) {
  return `https://imgcdn.kim/poster/v/${id}.jpg`;
}
__name(getPosterUrl, "getPosterUrl");

// providers/nehflix/posts.ts
var getPosts = /* @__PURE__ */ __name(function(_0) {
  return __async(this, arguments, function* ({
    filter,
    page,
    providerValue,
    signal,
    providerContext
  }) {
    var _a, _b, _c;
    const { axios } = providerContext;
    try {
      if (filter.startsWith("genre:")) {
        if (page > 1) return [];
        const genreId = filter.slice("genre:".length);
        const res2 = yield axios.get(`${ARETHA_NETFLIX_BASE}/home-categories`, {
          signal,
          timeout: 1e4
        });
        const categories2 = Array.isArray((_a = res2.data) == null ? void 0 : _a.data) ? res2.data.data : [];
        const matched = categories2.find(
          (c) => {
            var _a2;
            return String((_a2 = c.genreCode) != null ? _a2 : "") === genreId;
          }
        );
        return mapArethaItems((matched == null ? void 0 : matched.items) || []);
      }
      if (filter === "explore") {
        const res2 = yield axios.get(
          `${ARETHA_NETFLIX_BASE}/explore?page=${page}`,
          { signal, timeout: 1e4 }
        );
        const categories2 = Array.isArray((_b = res2.data) == null ? void 0 : _b.data) ? res2.data.data : [];
        const seen2 = /* @__PURE__ */ new Set();
        const allItems2 = [];
        for (const cat of categories2) {
          for (const item of cat.items || []) {
            const id = item.netflixId || item.id;
            if (id && !seen2.has(id)) {
              seen2.add(id);
              allItems2.push(item);
            }
          }
        }
        return mapArethaItems(allItems2);
      }
      if (page > 1) return [];
      const endpoint = filter && !filter.includes("/") ? filter : "home-categories";
      const res = yield axios.get(`${ARETHA_NETFLIX_BASE}/${endpoint}`, {
        signal,
        timeout: 1e4
      });
      const categories = Array.isArray((_c = res.data) == null ? void 0 : _c.data) ? res.data.data : [];
      const seen = /* @__PURE__ */ new Set();
      const allItems = [];
      for (const cat of categories) {
        for (const item of cat.items || []) {
          const id = item.netflixId || item.id;
          if (id && !seen.has(id)) {
            seen.add(id);
            allItems.push(item);
          }
        }
      }
      return mapArethaItems(allItems);
    } catch (err) {
      console.error("nehflix getPosts error:", err);
      return [];
    }
  });
}, "getPosts");
function mapArethaItems(items) {
  const posts = [];
  for (const item of items) {
    const id = item.netflixId || item.id || "";
    const title = item.title || "";
    if (!id || !title) continue;
    const image = item.posterurl || getPosterUrl(id);
    posts.push({
      title,
      link: `${id}||${encodeURIComponent(title)}|${encodeURIComponent(image)}`,
      image
    });
  }
  return posts;
}
__name(mapArethaItems, "mapArethaItems");
var getSearchPosts = /* @__PURE__ */ __name(function(_0) {
  return __async(this, arguments, function* ({
    searchQuery,
    page,
    providerValue,
    signal,
    providerContext
  }) {
    var _a;
    if (page > 1 || !searchQuery.trim()) return [];
    const { axios } = providerContext;
    try {
      const { baseUrl, headers } = yield getNehflixConfig(providerContext);
      const t = Math.floor(Date.now() / 1e3);
      const res = yield axios.get(
        `${baseUrl}/search.php?s=${encodeURIComponent(searchQuery.trim())}&t=${t}`,
        { headers, signal, timeout: 1e4 }
      );
      const results = Array.isArray((_a = res.data) == null ? void 0 : _a.searchResult) ? res.data.searchResult : [];
      return results.filter((r) => (r == null ? void 0 : r.id) && (r == null ? void 0 : r.t)).map((r) => {
        const id = String(r.id);
        const title = String(r.t);
        const image = getPosterUrl(id);
        return {
          title,
          link: `${id}||${encodeURIComponent(title)}|${encodeURIComponent(image)}`,
          image
        };
      });
    } catch (err) {
      console.error("nehflix getSearchPosts error:", err);
      return [];
    }
  });
}, "getSearchPosts");
exports.getPosts = getPosts;
exports.getSearchPosts = getSearchPosts;
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  getPosts,
  getSearchPosts
});
