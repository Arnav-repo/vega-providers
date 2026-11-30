const UA =
  "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

function decodeHtml(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'")
    .trim();
}

function randomHex(bytes) {
  let out = "";
  for (let i = 0; i < bytes; i++) {
    out += Math.floor(Math.random() * 256)
      .toString(16)
      .padStart(2, "0");
  }
  return out;
}

function resolveRelativeUrl(baseUrl, relPath) {
  const rel = String(relPath || "").trim();
  if (!rel) return "";
  if (/^https?:\/\//i.test(rel)) return rel;
  if (rel.startsWith("//")) return "https:" + rel;

  const base = String(baseUrl || "").split("#")[0].split("?")[0];
  const originMatch = base.match(/^(https?:\/\/[^/]+)/i);
  const origin = originMatch ? originMatch[1] : "";
  if (!origin) return rel;

  if (rel.startsWith("/")) {
    return origin + rel;
  }

  // Base URL ka folder path (/dl/) barkarar rakhta hai
  const lastSlash = base.lastIndexOf("/");
  const baseDir = lastSlash > origin.length ? base.slice(0, lastSlash + 1) : origin + "/";
  return baseDir + rel;
}

function buildCookieHeader(res) {
  try {
    const raw =
      res && res.headers && typeof res.headers.get === "function"
        ? res.headers.get("set-cookie")
        : "";
    if (!raw) return "";
    return raw
      .split(/,(?=[^;]+=[^;]+)/)
      .map((c) => c.split(";")[0].trim())
      .filter(Boolean)
      .join("; ");
  } catch (e) {
    return "";
  }
}

async function resolveFastDl(fastDlUrl, signal) {
  try {
    const res = await fetch(fastDlUrl, {
      headers: {
        "User-Agent": UA,
        Referer: "https://nexdrive.you/",
      },
      signal,
    });
    if (!res.ok) return null;

    const effectiveUrl = res.url || fastDlUrl;
    const html = await res.text();

    const btnMatch =
      html.match(/id=["']download-button["'][^>]+href=["']([^"']+)["']/i) ||
      html.match(/href=["']([^"']*dl\.php\?[^"']+)["']/i);
    if (!btnMatch) return null;

    const dlPath = decodeHtml(btnMatch[1]);
    const baseDlUrl = resolveRelativeUrl(effectiveUrl, dlPath);
    if (!baseDlUrl) return null;

    const sep = baseDlUrl.includes("?") ? "&" : "?";
    const apiUrl = `${baseDlUrl}${sep}prepare=1&hash=${randomHex(12)}&cfs=${randomHex(8)}`;

    const apiHeaders = {
      "User-Agent": UA,
      Accept: "application/json, text/plain, */*",
      Referer: effectiveUrl,
    };
    const cookie = buildCookieHeader(res);
    if (cookie) apiHeaders.Cookie = cookie;

    const apiRes = await fetch(apiUrl, {
      headers: apiHeaders,
      signal,
    });
    if (!apiRes.ok) return null;

    const data = await apiRes.json();
    if (data && data.ok && data.url) {
      const finalUrl = String(data.url).trim();
      const type = /\.m3u8(\?|$)/i.test(finalUrl) ? "m3u8" : "mp4";
      return {
        server: "Fast-DL 10Gbps",
        link: finalUrl,
        type,
      };
    }
    return null;
  } catch (e) {
    return null;
  }
}

exports.getStream = async function ({ link, signal }) {
  const streams = [];
  if (!link) return streams;

  try {
    if (/fast-dl\.one/i.test(link)) {
      const s = await resolveFastDl(link, signal);
      if (s) streams.push(s);
      return streams;
    }

    const res = await fetch(link, {
      headers: {
        "User-Agent": UA,
        Referer: "https://vegamovies21.co.in/",
      },
      signal,
    });
    if (!res.ok) return streams;
    const html = await res.text();

    const fastDlMatches = [
      ...html.matchAll(/href=["'](https?:\/\/[^"']*fast-dl\.one[^"']*)["']/gi),
    ];
    const uniqueUrls = [...new Set(fastDlMatches.map((m) => decodeHtml(m[1])))];

    const resolved = await Promise.all(
      uniqueUrls.map((u) => resolveFastDl(u, signal))
    );
    for (const s of resolved) {
      if (s) streams.push(s);
    }

    if (streams.length === 0) {
      const directMatches = [
        ...html.matchAll(/href=["'](https?:\/\/[^"']+\.(?:mp4|mkv|m3u8)[^"']*)["']/gi),
      ];
      for (const m of directMatches) {
        const u = decodeHtml(m[1]);
        streams.push({
          server: "Direct",
          link: u,
          type: /\.m3u8/i.test(u) ? "m3u8" : "mp4",
        });
      }
    }

    return streams;
  } catch (e) {
    return streams;
  }
};
