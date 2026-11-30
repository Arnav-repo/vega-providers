// @vega-provider vegamovies
// @vega-version "1.0.6"

"use strict";

exports.getStream = async function ({ link, signal, providerContext }) {
  const streams = [];
  if (!link) return streams;

  const axios = providerContext && providerContext.axios;
  const cheerio = providerContext && providerContext.cheerio;

  try {
    let targetUrl = String(link).trim();
    if (targetUrl.startsWith("{") && targetUrl.endsWith("}")) {
      try {
        const parsed = JSON.parse(targetUrl);
        targetUrl = parsed.hubcloud || parsed.vegadrive || targetUrl;
      } catch (e) {}
    }

    const headers = {
      "User-Agent":
        "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
      Referer: "https://vegamovies21.co.in/",
    };

    let html = "";
    if (axios) {
      const res = await axios.get(targetUrl, { headers, signal, timeout: 10000 });
      html = typeof res.data === "string" ? res.data : "";
    } else if (typeof fetch === "function") {
      const res = await fetch(targetUrl, { headers, signal });
      if (res.ok) html = await res.text();
    }

    if (!html) return streams;

    const seen = new Set();
    const addStream = (server, url, type = "mp4") => {
      const cleanUrl = String(url || "").trim();
      if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) return;
      if (/fast-dl\.one/i.test(cleanUrl)) return;
      if (seen.has(cleanUrl)) return;
      seen.add(cleanUrl);
      streams.push({ server, link: cleanUrl, type });
    };

    if (cheerio) {
      const $ = cheerio.load(html);
      $("a[href]").each((_, el) => {
        const href = $(el).attr("href") || "";
        const text = ($(el).text() || "").trim();
        if (/\.(mp4|mkv|m3u8)(\?|$)/i.test(href)) {
          addStream(text || "Direct", href, /\.m3u8/i.test(href) ? "m3u8" : "mp4");
        } else if (/hubcloud|vcloud|pixeldrain|gofile|buzzheavier/i.test(href)) {
          addStream(text || "Mirror", href, "mkv");
        }
      });
    }

    if (streams.length === 0) {
      const mediaMatches = [
        ...html.matchAll(/https?:\/\/[^\s"'<>]+\.(?:mp4|mkv|m3u8)(?:\?[^\s"'<>]*)?/gi),
      ];
      for (const m of mediaMatches) {
        addStream("Direct", m[0], /\.m3u8/i.test(m[0]) ? "m3u8" : "mp4");
      }
    }

    return streams;
  } catch (e) {
    return streams;
  }
};
