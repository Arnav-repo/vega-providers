const axios = require("axios");
const cheerio = require("cheerio");

const headers = {
  "User-Agent":
    "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
  Referer: "https://xprimehub.pics/",
};

function decodeBase64(str) {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(str, "base64").toString("utf-8");
  }
  return atob(str);
}

async function resolveVCloud(vcloudUrl, signal) {
  const streams = [];

  // Stage 1: Initial vcloud.my page fetch karna
  const stage1Res = await axios.get(vcloudUrl, {
    headers: { ...headers, Referer: "https://nexdrive.beer/" },
    signal,
  });
  const stage1Html = stage1Res.data;

  // Double Base64 encoded URL nikalna: var url = atob(atob('...'));
  const b64Match = stage1Html.match(/atob\(\s*atob\(\s*['"]([^'"]+)['"]\s*\)\s*\)/i);
  let stage2Url = vcloudUrl;

  if (b64Match && b64Match[1]) {
    try {
      stage2Url = decodeBase64(decodeBase64(b64Match[1])).trim();
    } catch (e) {
      console.error("VCloud base64 decode error:", e.message);
    }
  }

  // Stage 2: ?token=... page fetch karna
  const stage2Res =
    stage2Url !== vcloudUrl
      ? await axios.get(stage2Url, {
          headers: { ...headers, Referer: vcloudUrl },
          signal,
        })
      : stage1Res;

  const stage2Html = stage2Res.data;
  const $ = cheerio.load(stage2Html);

  // 1. Direct Cloudflare R2 MP4 stream (android_launch script se)
  const r2Match = stage2Html.match(/createIntentURL\(\{\s*host:\s*['"]([^'"]+)['"]/i);
  if (r2Match && r2Match[1]) {
    streams.push({
      server: "V-Cloud Direct (Fast)",
      link: r2Match[1].trim(),
      type: "mp4",
    });
  }

  // 2. FSL Server (#fsl + dynamic minute token)
  const fslHref = $("#fsl").attr("href")?.trim();
  if (fslHref) {
    const fslFinal = `${fslHref}1${new Date().getMinutes()}`;
    streams.push({
      server: "V-Cloud FSL",
      link: fslFinal,
      type: "mp4",
    });
  }

  // 3. Pixeldrain direct file URL
  const pxlHref = $("#pxl-1").attr("href")?.trim();
  if (pxlHref && pxlHref.includes("pixeldrain")) {
    const pxlDirect = pxlHref.replace("/u/", "/api/file/");
    streams.push({
      server: "Pixeldrain",
      link: pxlDirect,
      type: "mp4",
    });
  }

  return streams;
}

exports.getStream = async function ({ link, signal }) {
  try {
    if (/\.(mp4|m3u8|mkv)(\?|$)/i.test(link)) {
      return [
        {
          server: "Direct",
          link,
          type: link.includes(".m3u8") ? "m3u8" : "mp4",
        },
      ];
    }

    let targetLinks = [link];

    // Agar link nexdrive.beer ka hai, toh andar se vcloud.my aur baaki server links nikalo
    if (link.includes("nexdrive")) {
      const nexRes = await axios.get(link, { headers, signal });
      const $ = cheerio.load(nexRes.data);
      const found = [];

      $(".entry-inner a").each((_, el) => {
        const href = $(el).attr("href")?.trim();
        if (href && (href.includes("vcloud") || href.includes("fastdl"))) {
          found.push(href);
        }
      });

      if (found.length) {
        // V-Cloud ko pehle priority dein
        found.sort((a, b) => (b.includes("vcloud") ? 1 : 0) - (a.includes("vcloud") ? 1 : 0));
        targetLinks = found;
      }
    }

    const allStreams = [];
    for (const tLink of targetLinks) {
      if (tLink.includes("vcloud")) {
        const vcStreams = await resolveVCloud(tLink, signal);
        allStreams.push(...vcStreams);
        if (allStreams.length) break; // V-Cloud mil gaya toh kaafi hai
      }
    }

    return allStreams;
  } catch (err) {
    console.error("XPrimeHub getStream error:", err.message);
    return [];
  }
};
