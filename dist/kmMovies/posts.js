// @vega-provider kmMovies
// @vega-version 1.0.0
"use strict";
var __defProp = Object.defineProperty;
var __defProps = Object.defineProperties;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getOwnPropSymbols = Object.getOwnPropertySymbols;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __propIsEnum = Object.prototype.propertyIsEnumerable;
var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
var __spreadValues = (a, b) => {
  for (var prop in b || (b = {}))
    if (__hasOwnProp.call(b, prop))
      __defNormalProp(a, prop, b[prop]);
  if (__getOwnPropSymbols)
    for (var prop of __getOwnPropSymbols(b)) {
      if (__propIsEnum.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    }
  return a;
};
var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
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

// providers/kmMovies/posts.ts
var posts_exports = {};
__export(posts_exports, {
  getPosts: () => getPosts,
  getSearchPosts: () => getSearchPosts
});


// providers/kmMovies/baseUrl.ts
var DOMAINS_URL = "https://raw.githubusercontent.com/Arnav-repo/vega-providers/main/domains.json";
var DEFAULT_BASE_URL = "https://kmmovies.homes";
var CACHE_TTL = 60 * 60 * 1e3;
var cachedUrl;
var expiresAt = 0;
function getKmBaseUrl() {
  return __async(this, null, function* () {
    if (cachedUrl && Date.now() < expiresAt) {
      return cachedUrl;
    }
    try {
      const res = yield fetch(DOMAINS_URL);
      if (res.ok) {
        const data = yield res.json();
        const url = typeof (data == null ? void 0 : data.kmmovies) === "string" ? data.kmmovies.trim() : "";
        if (url) {
          cachedUrl = url.replace(/\/+$/, "");
          expiresAt = Date.now() + CACHE_TTL;
          return cachedUrl;
        }
      }
    } catch (err) {
      console.warn("KMMovies: failed to fetch domains.json, using fallback", err);
    }
    return cachedUrl || DEFAULT_BASE_URL;
  });
}
__name(getKmBaseUrl, "getKmBaseUrl");

// providers/providerErrors.ts
function getErrorMessage(error) {
  if (error instanceof Error) return error.message;
  if (typeof error === "string") return error;
  try {
    return JSON.stringify(error);
  } catch (e) {
    return String(error);
  }
}
__name(getErrorMessage, "getErrorMessage");
function throwProviderError(provider, operation, error) {
  var _a, _b;
  const response = error == null ? void 0 : error.response;
  const status = response == null ? void 0 : response.status;
  const statusText = response == null ? void 0 : response.statusText;
  const url = ((_a = response == null ? void 0 : response.config) == null ? void 0 : _a.url) || ((_b = error == null ? void 0 : error.config) == null ? void 0 : _b.url);
  const details = [
    status ? `HTTP ${status}${statusText ? ` ${statusText}` : ""}` : "",
    url ? `URL ${url}` : "",
    getErrorMessage(error)
  ].filter(Boolean);
  throw new Error(`${provider} ${operation} failed: ${details.join(" | ")}`);
}
__name(throwProviderError, "throwProviderError");

// providers/kmMovies/posts.ts
var defaultHeaders = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36 Edg/149.0.0.0",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  Pragma: "no-cache",
  "Cache-Control": "no-cache"
};
function getWithWAF(url, axios, openWebView, headers) {
  return __async(this, null, function* () {
    var _a;
    const baseUrl = url.split("/").slice(0, 3).join("/");
    try {
      return yield axios.get(url, { headers: __spreadProps(__spreadValues({}, headers), { Referer: baseUrl }) });
    } catch (error) {
      if (((_a = error.response) == null ? void 0 : _a.status) === 403 && openWebView) {
        console.log(`WAF detected (403) for ${url}, using solver...`);
        const wafResult = yield openWebView(baseUrl, {
          title: "Solve the captcha below and click done",
          description: "Required to bypass anti-bot protection.",
          headers: __spreadProps(__spreadValues({}, headers), { Referer: baseUrl }),
          waitForCookie: "cf_clearance"
        });
        return yield axios.get(url, {
          headers: __spreadProps(__spreadValues({}, headers), {
            Referer: baseUrl,
            Cookie: wafResult.cookies || wafResult.cookie
          })
        });
      }
      throw error;
    }
  });
}
__name(getWithWAF, "getWithWAF");
function getPosts(_0) {
  return __async(this, arguments, function* ({
    filter,
    page = 1,
    signal,
    providerContext
  }) {
    return fetchPosts({ filter, page, query: "", signal, providerContext });
  });
}
__name(getPosts, "getPosts");
function getSearchPosts(_0) {
  return __async(this, arguments, function* ({
    searchQuery,
    page = 1,
    signal,
    providerContext
  }) {
    return fetchPosts({
      filter: "",
      page,
      query: searchQuery,
      signal,
      providerContext
    });
  });
}
__name(getSearchPosts, "getSearchPosts");
function fetchPosts(_0) {
  return __async(this, arguments, function* ({
    filter,
    query,
    page = 1,
    signal,
    providerContext
  }) {
    var _a;
    try {
      const baseUrl = yield getKmBaseUrl();
      console.log("KM Movies baseUrl:", baseUrl);
      let url;
      if (query && query.trim()) {
        url = `${baseUrl}/?s=${encodeURIComponent(query)}${page > 1 ? `&paged=${page}` : ""}`;
      } else if (filter) {
        url = filter.startsWith("/") ? `${baseUrl}${filter.replace(/\/$/, "")}${page > 1 ? `/page/${page}` : ""}` : `${baseUrl}/${filter}${page > 1 ? `/page/${page}` : ""}`;
      } else {
        url = `${baseUrl}${page > 1 ? `/page/${page}` : ""}`;
      }
      const { axios, cheerio, openWebView } = providerContext;
      const res = yield getWithWAF(url, axios, openWebView, defaultHeaders);
      const $ = cheerio.load(res.data || "");
      const resolveUrl = /* @__PURE__ */ __name((href) => (href == null ? void 0 : href.startsWith("http")) ? href : `${baseUrl}${href.startsWith("/") ? "" : "/"}${href}`, "resolveUrl");
      const seen = /* @__PURE__ */ new Set();
      const catalog = [];
      const POST_SELECTORS = [
        ".pstr_box",
        "article",
        ".result-item",
        ".post",
        ".item",
        ".thumbnail",
        ".latest-movies",
        ".movie-item"
      ].join(",");
      $(POST_SELECTORS).each((_, el) => {
        var _a2;
        const card = $(el);
        let link = card.find("a[href]").first().attr("href") || "";
        if (!link) return;
        const postUrl = new URL(link, `${baseUrl}/`);
        link = `${postUrl.pathname}${postUrl.search}${postUrl.hash}`;
        if (seen.has(link)) return;
        let title = card.find(".movie-title").first().text().trim() || ((_a2 = card.find("a[title]").first().attr("title")) == null ? void 0 : _a2.trim()) || card.text().trim();
        title = title.replace(/\[.*?\]/g, "").replace(/\(.+?\)/g, "").replace(/\s{2,}/g, " ").trim();
        if (!title) return;
        const img = card.find("img").first().attr("src") || card.find("img").first().attr("data-src") || card.find("img").first().attr("data-original") || "";
        const image = img ? resolveUrl(img) : "";
        seen.add(link);
        catalog.push({ title, link, image });
      });
      return catalog.slice(0, 100);
    } catch (err) {
      if (page > 1 && ((_a = err == null ? void 0 : err.response) == null ? void 0 : _a.status) === 404) {
        return [];
      }
      throwProviderError(
        "KMMovies",
        query && query.trim() ? "search posts" : "posts",
        err
      );
    }
  });
}
__name(fetchPosts, "fetchPosts");
exports.getPosts = getPosts;
exports.getSearchPosts = getSearchPosts;
// Annotate the CommonJS export names for ESM import in node:

