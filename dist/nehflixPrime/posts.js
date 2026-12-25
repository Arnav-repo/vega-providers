// @vega-provider nehflixPrime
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

// providers/nehflixPrime/posts.ts
var posts_exports = {};
__export(posts_exports, {
  getPosts: () => getPosts,
  getSearchPosts: () => getSearchPosts
});


// providers/nehflixPrime/api.ts
var ARETHA_NETFLIX_BASE = "https://api.aretha.cloud/api/v1/monkeytv/netmirror/netflix";
var DEFAULT_NET11_URL = "https://net11.cc";
var NEHFLIX_UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36";
var cachedConfig = null;
var CONFIG_TTL_MS = 10 * 60 * 1e3;
function getNehflixPrimeConfig(providerContext) {
  return __async(this, null, function* () {
    var _a, _b, _c, _d;
    const { axios, kvStore } = providerContext;
    let baseUrlOverride = "";
    let userTHashP = "";
    try {
      if (kvStore) {
        baseUrlOverride = ((_a = yield kvStore.get("baseUrlOverride")) == null ? void 0 : _a.trim()) || "";
        userTHashP = ((_b = yield kvStore.get("t_hash_p")) == null ? void 0 : _b.trim()) || "";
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
    if (userTHashP) {
      keyMap.set("t_hash_p", userTHashP);
    }
    keyMap.set("ott", "pv");
    keyMap.set("hd", "on");
    const cookie = Array.from(keyMap.entries()).map(([k, v]) => `${k}=${v}`).join("; ");
    const headers = {
      "User-Agent": NEHFLIX_UA,
      Referer: `${baseUrl}/pv`,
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
__name(getNehflixPrimeConfig, "getNehflixPrimeConfig");
function getPvPosterUrl(id) {
  return `https://imgcdn.kim/pv/341/${id}.jpg`;
}
__name(getPvPosterUrl, "getPvPosterUrl");

// providers/nehflixPrime/posts.ts
var pvTitleCache = /* @__PURE__ */ new Map();
var getPosts = /* @__PURE__ */ __name(function(_0) {
  return __async(this, arguments, function* ({
    filter,
    page,
    providerValue,
    signal,
    providerContext
  }) {
    if (page > 1) return [];
    const { axios } = providerContext;
    try {
      const { baseUrl, headers } = yield getNehflixPrimeConfig(providerContext);
      const res = yield axios.get(`${baseUrl}/pv/homepage.php`, {
        headers,
        signal,
        timeout: 1e4
      });
      const data = res.data || {};
      const postsList = Array.isArray(data.post) ? data.post : [];
      const sliderList = Array.isArray(data.slider) ? data.slider : [];
      const idSet = /* @__PURE__ */ new Set();
      const ids = [];
      if (!filter || filter === "all") {
        for (const s of sliderList) {
          if ((s == null ? void 0 : s.id) && !idSet.has(String(s.id))) {
            idSet.add(String(s.id));
            ids.push(String(s.id));
          }
        }
        for (const cat of postsList) {
          const rawIds = typeof (cat == null ? void 0 : cat.ids) === "string" ? cat.ids.split(",") : [];
          for (const rawId of rawIds) {
            const clean = rawId.trim();
            if (clean && !idSet.has(clean)) {
              idSet.add(clean);
              ids.push(clean);
            }
          }
        }
      } else {
        const matched = postsList.find(
          (c) => String((c == null ? void 0 : c.cate) || "").toLowerCase() === filter.toLowerCase()
        );
        const rawIds = typeof (matched == null ? void 0 : matched.ids) === "string" ? matched.ids.split(",") : [];
        for (const rawId of rawIds) {
          const clean = rawId.trim();
          if (clean && !idSet.has(clean)) {
            idSet.add(clean);
            ids.push(clean);
          }
        }
      }
      const pageIds = ids.slice(0, 40);
      const missingTitleIds = pageIds.filter((id) => !pvTitleCache.has(id));
      if (missingTitleIds.length > 0) {
        const t = Math.floor(Date.now() / 1e3);
        yield Promise.all(
          missingTitleIds.map((id) => __async(null, null, function* () {
            var _a;
            try {
              const pRes = yield axios.get(`${baseUrl}/pv/post.php?id=${id}&t=${t}`, {
                headers,
                signal,
                timeout: 5e3
              });
              if ((_a = pRes.data) == null ? void 0 : _a.title) {
                pvTitleCache.set(id, String(pRes.data.title));
              }
            } catch (e) {
            }
          }))
        );
      }
      return pageIds.map((id) => {
        const title = pvTitleCache.get(id) || "";
        const image = getPvPosterUrl(id);
        return {
          title,
          link: `${id}|pv|${encodeURIComponent(title)}|${encodeURIComponent(image)}`,
          image
        };
      });
    } catch (err) {
      console.error("nehflixPrime getPosts error:", err);
      return [];
    }
  });
}, "getPosts");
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
      const { baseUrl, headers } = yield getNehflixPrimeConfig(providerContext);
      const t = Math.floor(Date.now() / 1e3);
      const res = yield axios.get(
        `${baseUrl}/pv/search.php?s=${encodeURIComponent(searchQuery.trim())}&t=${t}`,
        { headers, signal, timeout: 1e4 }
      );
      const results = Array.isArray((_a = res.data) == null ? void 0 : _a.searchResult) ? res.data.searchResult : [];
      return results.filter((r) => (r == null ? void 0 : r.id) && (r == null ? void 0 : r.t)).map((r) => {
        const id = String(r.id);
        const title = String(r.t);
        pvTitleCache.set(id, title);
        const image = getPvPosterUrl(id);
        return {
          title,
          link: `${id}|pv|${encodeURIComponent(title)}|${encodeURIComponent(image)}`,
          image
        };
      });
    } catch (err) {
      console.error("nehflixPrime getSearchPosts error:", err);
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
