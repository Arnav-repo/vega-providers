const BASE_URL = "https://xprimehub.pics";
const UA =
  "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

const headers = {
  "User-Agent": UA,
  Referer: BASE_URL + "/",
};

function decodeBase64(str) {
  try {
    if (typeof atob === "function") return atob(str);
  } catch (_) {}
  try {
    if (typeof Buffer !== "undefined") {
      return Buffer.from(str, "base64").toString("utf-8");
    }
  } catch (_) {}
  return "";
}

function cleanUrl(rawUrl) {
  if (!rawUrl) return "";
  let url = String(rawUrl).trim().replace(/&amp;/g, "&");
  if (url.startsWith("//")) url = "https:" + url;
  return url;
}

function isJunkUrl(url) {
  return (
    !url ||
    /xmlrpc\.php|wp-json|wp-login|wp-admin|feed\/|#respond|\.(?:css|js|png|jpe?g|webp|gif|svg|ico|woff2?|ttf)(\?|$)/i.test(
      url
    )
  );
}

function isDirectMedia(url) {
  return /\.(mp4|m3u8|mkv|webm)(\?|$)/i.test(url);
}

function detectQuality(text) {
  const m = String(text || "").match(/(2160p|4k|1080p|720p|480p|360p)/i);
  return m ? m[1] : "HD";
}

async function resolveVCloud(vcloudUrl, quality, signal) {
  const streams = [];
  if (!vcloudUrl || isJunkUrl(vcloudUrl)) return streams;

  try {
    const res1 = await fetch(vcloudUrl, {
      headers: { ...headers, Referer: "https://nexdrive.beer/" },
      signal,
    });
    const html1 = res1.ok ? await res1.text() : "";

    const b64Match = html1.match(
      /atob\(\s*atob\(\s*['"]([^'"]+)['"]\s*\)\s*\)/i
    );
    let stage2Url = "";
    if (b64Match && b64Match[1]) {
      stage2Url = decodeBase64(decodeBase64(b64Match[1])).trim();
    }

    const target2 =
      stage2Url && !isJunkUrl(stage2Url) ? stage2Url : vcloudUrl;
    const res2 = await fetch(target2, {
      headers: { ...headers, Referer: vcloudUrl },
      signal,
    });
    const html2 = res2.ok ? await res2.text() : html1;

    // 1. Direct R2 MP4 link
    const r2Match = html2.match(
      /createIntentURL\(\{\s*host:\s*['"]([^'"]+)['"]/i
    );
    if (r2Match && r2Match[1]) {
      const r2Url = cleanUrl(r2Match[1]);
      if (!isJunkUrl(r2Url)) {
        streams.push({
          server: `XPrimeHub R2 (${quality})`,
          link: r2Url,
          type: r2Url.includes(".m3u8") ? "m3u8" : "mp4",
          quality,
          headers: { Referer: target2, "User-Agent": UA },
        });
      }
    }

    // 2. FSL link with dynamic minute suffix
    const fslMatch = html2.match(
      /<a[^>]+id=["']fsl["'][^>]+href=["']([^"']+)["']/i
    );
    if (fslMatch && fslMatch[1]) {
      const fslUrl = `${cleanUrl(fslMatch[1])}1${new Date().getMinutes()}`;
      if (!isJunkUrl(fslUrl)) {
        streams.push({
          server: `XPrimeHub FSL (${quality})`,
          link: fslUrl,
          type: "mp4",
          quality,
          headers: { Referer: target2, "User-Agent": UA },
        });
      }
    }

    // 3. Pixeldrain direct API link
    const pxlHrefMatch = html2.match(
      /<a[^>]+id=["']pxl-1["'][^>]+href=["']([^"']+)["']/i
    );
    const pxlVarMatch = html2.match(/var\s+pxl\s*=\s*["']([^"']+)["']/i);
    const pxlRaw =
      (pxlVarMatch && pxlVarMatch[1]) ||
      (pxlHrefMatch && pxlHrefMatch[1]) ||
      "";
    if (pxlRaw) {
      const pxlUrl = cleanUrl(pxlRaw).replace("/u/", "/api/file/");
      if (!isJunkUrl(pxlUrl)) {
        streams.push({
          server: `XPrimeHub Pixeldrain (${quality})`,
          link: pxlUrl,
          type: "mp4",
          quality,
          headers: { Referer: target2, "User-Agent": UA },
        });
      }
    }

    // Agar page ke andar koi direct .mp4 / .m3u8 / .mkv link mila ho
    if (!streams.length) {
      const mediaRegex =
        /https?:\/\/[^"'\s<>]+\.(?:mp4|m3u8|mkv|webm)[^"'\s<>]*/gi;
      let mm;
      const seenMedia = new Set();
      while ((mm = mediaRegex.exec(html2)) !== null) {
        const mUrl = cleanUrl(mm[0]);
        if (isJunkUrl(mUrl) || seenMedia.has(mUrl)) continue;
        seenMedia.add(mUrl);
        streams.push({
          server: `XPrimeHub Media (${quality})`,
          link: mUrl,
          type: mUrl.includes(".m3u8") ? "m3u8" : "mp4",
          quality,
          headers: { Referer: target2, "User-Agent": UA },
        });
      }
    }
  } catch (_) {}

  return streams;
}

exports.getStream = async function ({ link, signal } = {}) {
  try {
    const rawLink = cleanUrl(link);
    if (!rawLink || isJunkUrl(rawLink)) return [];

    const quality = detectQuality(rawLink);

    if (isDirectMedia(rawLink)) {
      return [
        {
          server: `XPrimeHub Direct (${quality})`,
          link: rawLink,
          type: rawLink.includes(".m3u8") ? "m3u8" : "mp4",
          quality,
          headers: { Referer: BASE_URL + "/", "User-Agent": UA },
        },
      ];
    }

    let targets = [{ url: rawLink, quality }];

    if (/nexdrive/i.test(rawLink)) {
      const nexRes = await fetch(rawLink, {
        headers: { ...headers, Referer: BASE_URL + "/" },
        signal,
      });
      const nexHtml = nexRes.ok ? await nexRes.text() : "";

      const found = [];
      const seen = new Set();
      const anchorRegex =
        /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
      let m;
      while ((m = anchorRegex.exec(nexHtml)) !== null) {
        const u = cleanUrl(m[1]);
        const label = m[2].replace(/<[^>]+>/g, " ").trim();
        if (!u || isJunkUrl(u) || seen.has(u)) continue;

        if (/vcloud|fastdl|pixeldrain/i.test(u) || isDirectMedia(u)) {
          seen.add(u);
          found.push({
            url: u,
            quality: detectQuality(label || u),
          });
        }
      }

      if (found.length) {
        found.sort(
          (a, b) => (/vcloud/i.test(b.url) ? 1 : 0) - (/vcloud/i.test(a.url) ? 1 : 0)
        );
        targets = found.slice(0, 6);
      }
    }

    const streams = [];
    for (const item of targets) {
      if (isDirectMedia(item.url)) {
        streams.push({
          server: `XPrimeHub Direct (${item.quality})`,
          link: item.url,
          type: item.url.includes(".m3u8") ? "m3u8" : "mp4",
          quality: item.quality,
          headers: { Referer: rawLink, "User-Agent": UA },
        });
      } else if (/vcloud|pixeldrain|fastdl/i.test(item.url)) {
        const resolved = await resolveVCloud(item.url, item.quality, signal);
        streams.push(...resolved);
      }
      if (streams.length) break;
    }

    return streams;
  } catch (e) {
    return [];
  }
};
