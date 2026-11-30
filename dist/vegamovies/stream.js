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

function getOrigin(url) {
  const m = String(url || "").match(/^(https?:\/\/[^/]+)/i);
  return m ? m[1] : "";
}

async function resolveFastDl(fastDlUrl, signal) {
  try {
    const res = await fetch(fastDlUrl, { signal });
    if (!res.ok) return null;
    const html = await res.text();

    const btnMatch =
      html.match(/id=["']download-button["'][^>]+href=["']([^"']+)["']/i) ||
      html.match(/href=["'](dl\.php\?[^"']+)["']/i);
    if (!btnMatch) return null;

    const dlPath = decodeHtml(btnMatch[1]);
    const origin = getOrigin(fastDlUrl);
    const baseDlUrl = dlPath.startsWith("http")
      ? dlPath
      : `${origin}/${dlPath.replace(/^\/+/, "")}`;

    const sep = baseDlUrl.includes("?") ? "&" : "?";
    const apiUrl = `${baseDlUrl}${sep}prepare=1&hash=${randomHex(12)}&cfs=${randomHex(8)}`;

    const apiRes = await fetch(apiUrl, {
      headers: {
        Accept: "application/json",
        Referer: fastDlUrl,
      },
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

    const res = await fetch(link, { signal });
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
