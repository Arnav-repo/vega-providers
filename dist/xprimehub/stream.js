const BASE_URL = "https://xprimehub.pics";
const UA =
  "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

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

exports.getStream = async function ({ link, signal } = {}) {
  const rawLink = cleanUrl(link);
  if (!rawLink) return [];

  try {
    // 1. Agar link pehle se direct media hai
    if (/\.(mp4|m3u8|mkv|webm)(\?|$)/i.test(rawLink)) {
      return [
        {
          server: "Direct Stream",
          link: rawLink,
          type: rawLink.includes(".m3u8") ? "m3u8" : "mp4",
          quality: "HD",
        },
      ];
    }

    // 2. Page fetch karke andar ke links / encoded tokens check karna
    const res = await fetch(rawLink, {
      headers: { "User-Agent": UA, Referer: BASE_URL + "/" },
      signal,
    });
    const html = res.ok ? await res.text() : "";

    const foundMedia = [];
    const foundHosts = [];
    const hrefRegex = /href=["']([^"']+)["']/gi;
    let m;
    while ((m = hrefRegex.exec(html)) !== null) {
      const u = cleanUrl(m[1]);
      if (!u) continue;
      if (/\.(mp4|m3u8|mkv|webm)(\?|$)/i.test(u) && !foundMedia.includes(u)) {
        foundMedia.push(u);
      } else if (
        /vcloud|nexdrive|fastdl|pixeldrain|gofile|streamtape|dood|mixdrop/i.test(u) &&
        !foundHosts.includes(u)
      ) {
        foundHosts.push(u);
      }
    }

    // Agar vcloud page hai toh double-base64 ya direct media url nikalna
    const b64Match = html.match(/atob\(\s*atob\(\s*['"]([^'"]+)['"]\s*\)\s*\)/i);
    let decodedStage2 = "";
    if (b64Match && b64Match[1]) {
      decodedStage2 = decodeBase64(decodeBase64(b64Match[1])).trim();
    }

    const r2Match = html.match(/createIntentURL\(\{\s*host:\s*['"]([^'"]+)['"]/i);
    if (r2Match && r2Match[1]) {
      foundMedia.unshift(cleanUrl(r2Match[1]));
    }

    const fslMatch = html.match(/<a[^>]+id=["']fsl["'][^>]+href=["']([^"']+)["']/i);
    if (fslMatch && fslMatch[1]) {
      foundMedia.push(`${cleanUrl(fslMatch[1])}1${new Date().getMinutes()}`);
    }

    const streams = foundMedia.map((u, idx) => ({
      server: `Stream ${idx + 1}`,
      link: u,
      type: u.includes(".m3u8") ? "m3u8" : "mp4",
      quality: "720p",
      headers: { Referer: rawLink, "User-Agent": UA },
    }));

    if (streams.length) return streams;

    // Debug fallback: server label ke zariye exact status/url dikhega
    const debugLink = decodedStage2 || foundHosts[0] || rawLink;
    return [
      {
        server: `s:${res.status} m:${foundMedia.length} h:${foundHosts.length} b64:${Boolean(decodedStage2)}`,
        link: debugLink,
        type: "mp4",
        quality: "720p",
      },
    ];
  } catch (err) {
    return [
      {
        server: `err:${err && err.message ? err.message.slice(0, 35) : "fail"}`,
        link: rawLink,
        type: "mp4",
        quality: "720p",
      },
    ];
  }
};
