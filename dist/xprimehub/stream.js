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

function detectQuality(text) {
  const m = String(text || "").match(/(2160p|4k|1080p|720p|480p|360p)/i);
  return m ? m[1] : "720p";
}

async function extractFromVCloud(vcloudUrl, quality, signal) {
  const streams = [];
  if (!vcloudUrl) return streams;

  try {
    const res1 = await fetch(vcloudUrl, {
      headers: {
        "User-Agent": UA,
        Referer: "https://nexdrive.beer/",
      },
      signal,
    });
    const html1 = res1.ok ? await res1.text() : "";

    // Stage 2 URL via double atob(...)
    const b64Match = html1.match(
      /atob\(\s*atob\(\s*['"]([^'"]+)['"]\s*\)\s*\)/i
    );
    const stage2Url =
      b64Match && b64Match[1]
        ? cleanUrl(decodeBase64(decodeBase64(b64Match[1])))
        : "";

    let html2 = html1;
    let referer2 = vcloudUrl;

    if (stage2Url && /^https?:\/\//i.test(stage2Url)) {
      const res2 = await fetch(stage2Url, {
        headers: {
          "User-Agent": UA,
          Referer: vcloudUrl,
        },
        signal,
      });
      if (res2.ok) {
        html2 = await res2.text();
        referer2 = stage2Url;
      }
    }

    const seenLinks = new Set();
    const addStream = (server, link, type = "mp4") => {
      const u = cleanUrl(link);
      if (!u || !/^https?:\/\//i.test(u) || seenLinks.has(u)) return;
      seenLinks.add(u);
      streams.push({
        server,
        link: u,
        type,
        quality,
        headers: {
          "User-Agent": UA,
          Referer: referer2,
        },
      });
    };

    // 1. R2 direct mp4 host (createIntentURL({host: 'https://...r2.dev/...'}))
    const r2Match = html2.match(
      /createIntentURL\(\{\s*host:\s*['"](https?:\/\/[^'"]+)['"]/i
    );
    if (r2Match && r2Match[1]) {
      addStream(`V-Cloud R2 (${quality})`, r2Match[1], "mp4");
    }

    // 2. FSL link (#fsl + '1' + minutes)
    const fslMatch = html2.match(
      /<a[^>]+id=["']fsl["'][^>]+href=["'](https?:\/\/[^"']+)["']/i
    );
    if (fslMatch && fslMatch[1]) {
      const fslLink = `${cleanUrl(fslMatch[1])}1${new Date().getMinutes()}`;
      addStream(`V-Cloud FSL (${quality})`, fslLink, "mp4");
    }

    // 3. PixelServer / 10Gbps direct download link
    const pxlMatch = html2.match(
      /<a[^>]+id=["']pxl-1["'][^>]+href=["'](https?:\/\/[^"']+)["']/i
    );
    if (pxlMatch && pxlMatch[1]) {
      addStream(`V-Cloud PixelServer (${quality})`, pxlMatch[1], "mp4");
    }

    const tenGbpsMatch = html2.match(
      /href=["'](https?:\/\/[^"']+\/dl\/[^"']+)["'][^>]*>[^<]*10Gbps/i
    );
    if (tenGbpsMatch && tenGbpsMatch[1]) {
      addStream(`V-Cloud 10Gbps (${quality})`, tenGbpsMatch[1], "mp4");
    }
  } catch (_) {}

  return streams;
}

exports.getStream = async function ({ link, signal } = {}) {
  try {
    const rawLink = cleanUrl(link);
    if (!rawLink || !/^https?:\/\//i.test(rawLink)) return [];

    const quality = detectQuality(rawLink);

    // Agar link pehle se direct .mp4 / .m3u8 hai
    if (/\.(mp4|m3u8|mkv|webm)(\?|$)/i.test(rawLink)) {
      return [
        {
          server: `Direct (${quality})`,
          link: rawLink,
          type: rawLink.includes(".m3u8") ? "m3u8" : "mp4",
          quality,
          headers: { "User-Agent": UA, Referer: BASE_URL + "/" },
        },
      ];
    }

    // Agar link seedha vcloud.my hai
    if (/vcloud\./i.test(rawLink)) {
      return await extractFromVCloud(rawLink, quality, signal);
    }

    // Agar link nexdrive.beer hai toh uske andar se vcloud.my link nikalna
    const nexRes = await fetch(rawLink, {
      headers: { "User-Agent": UA, Referer: BASE_URL + "/" },
      signal,
    });
    const nexHtml = nexRes.ok ? await nexRes.text() : "";

    const vcloudMatches = [
      ...nexHtml.matchAll(/href=["'](https?:\/\/[^"']*vcloud[^"']*)["']/gi),
    ]
      .map((m) => cleanUrl(m[1]))
      .filter((u, idx, arr) => u && arr.indexOf(u) === idx);

    for (const vcUrl of vcloudMatches) {
      const resolved = await extractFromVCloud(vcUrl, quality, signal);
      if (resolved.length) return resolved;
    }

    return [];
  } catch (e) {
    return [];
  }
};
