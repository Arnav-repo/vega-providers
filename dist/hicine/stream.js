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

// providers/hicine/stream.ts
var stream_exports = {};
__export(stream_exports, {
  getStream: () => getStream
});

var BASE_URL = "https://hicine.one";
var headers = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Referer: BASE_URL + "/"
};
function guessStreamType(url) {
  if (/\.m3u8(\?|$)/i.test(url)) return "m3u8";
  if (/\.mkv(\?|$)/i.test(url)) return "mkv";
  if (/\.webm(\?|$)/i.test(url)) return "webm";
  return "mp4";
}
__name(guessStreamType, "guessStreamType");
function isDirectMediaUrl(url) {
  return /\.(mkv|mp4|m3u8|webm)(\?|$)/i.test(url);
}
__name(isDirectMediaUrl, "isDirectMediaUrl");
var getStream = /* @__PURE__ */ __name(function(_0) {
  return __async(this, arguments, function* ({
    link,
    signal,
    providerContext,
    isDownload
  }) {
    var _a, _b, _c, _d, _e, _f, _g, _h;
    try {
      const { axios } = providerContext;
      let hosts = [];
      if (link.startsWith("hosts:")) {
        hosts = JSON.parse(link.slice(6));
      } else {
        const groupKey = link.startsWith("group:") ? link.slice(6) : link;
        const gRes = yield axios.get(
          `${BASE_URL}/hapi/g?k=${encodeURIComponent(groupKey)}`,
          { headers, signal }
        );
        hosts = ((_c = (_b = (_a = gRes.data) == null ? void 0 : _a.items) == null ? void 0 : _b[0]) == null ? void 0 : _c.hosts) || [];
      }
      const streams = [];
      const seenUrls = /* @__PURE__ */ new Set();
      const addStream = /* @__PURE__ */ __name((server, url) => {
        const clean = String(url || "").trim();
        if (!clean || seenUrls.has(clean)) return;
        seenUrls.add(clean);
        streams.push({
          server,
          link: clean,
          type: guessStreamType(clean)
        });
      }, "addStream");
      for (const host of hosts) {
        if (!(host == null ? void 0 : host.k)) continue;
        let dlData;
        try {
          const dlRes = yield axios.get(
            `${BASE_URL}/hapi/dl?k=${encodeURIComponent(host.k)}`,
            { headers, signal }
          );
          dlData = dlRes.data;
        } catch (e) {
          continue;
        }
        if (!dlData || dlData.error || !Array.isArray(dlData.options)) {
          continue;
        }
        const hostName = host.name || host.id || "Server";
        for (const opt of dlData.options) {
          const optName = opt.name || opt.id || "Direct";
          const key = opt.ks || opt.k;
          if (!key) continue;
          if (opt.kind === "direct") {
            try {
              const goRes = yield axios.get(
                `${BASE_URL}/hapi/go?k=${encodeURIComponent(key)}&m=u`,
                { headers, signal }
              );
              if ((_d = goRes.data) == null ? void 0 : _d.url) {
                addStream(`${hostName} - ${optName}`, goRes.data.url);
              }
            } catch (e) {
            }
            if (opt.ks && !isDownload) {
              try {
                const stRes = yield axios.get(
                  `${BASE_URL}/hapi/stream?k=${encodeURIComponent(opt.ks)}`,
                  { headers, signal }
                );
                if (((_e = stRes.data) == null ? void 0 : _e.gw) && ((_f = stRes.data) == null ? void 0 : _f.t)) {
                  const relayUrl = `${String(stRes.data.gw).replace(/\/$/, "")}/?t=${encodeURIComponent(stRes.data.t)}`;
                  addStream(`${hostName} - ${optName} (Relay)`, relayUrl);
                }
              } catch (e) {
              }
            }
          } else if (opt.id === "pixel" && opt.k) {
            try {
              const goRes = yield axios.get(
                `${BASE_URL}/hapi/go?k=${encodeURIComponent(opt.k)}&m=u`,
                { headers, signal }
              );
              const pUrl = String(((_g = goRes.data) == null ? void 0 : _g.url) || "");
              if (pUrl.includes("pixeldrain")) {
                addStream(
                  `${hostName} - ${optName}`,
                  pUrl.replace("/u/", "/api/file/")
                );
              }
            } catch (e) {
            }
          } else if (opt.kind === "page" && opt.k) {
            try {
              const goRes = yield axios.get(
                `${BASE_URL}/hapi/go?k=${encodeURIComponent(opt.k)}&m=u`,
                { headers, signal }
              );
              const pageUrl = String(((_h = goRes.data) == null ? void 0 : _h.url) || "").trim();
              if (!pageUrl) continue;
              if (pageUrl.includes("pixeldrain") && pageUrl.includes("/u/")) {
                addStream(
                  `${hostName} - ${optName}`,
                  pageUrl.replace("/u/", "/api/file/")
                );
              } else if (isDirectMediaUrl(pageUrl)) {
                addStream(`${hostName} - ${optName}`, pageUrl);
              }
            } catch (e) {
            }
          }
        }
      }
      return streams;
    } catch (err) {
      console.error("Hicine getStream error:", (err == null ? void 0 : err.message) || err);
      return [];
    }
  });
}, "getStream");
exports.getStream = getStream;
// Annotate the CommonJS export names for ESM import in node:

