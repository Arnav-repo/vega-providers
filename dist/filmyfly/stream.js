const UA =
  "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36";

const SBOX = [
  99,124,119,123,242,107,111,197,48,1,103,43,254,215,171,118,202,130,201,125,250,89,71,240,173,212,162,175,156,164,114,192,
  183,253,147,38,54,63,247,204,52,165,229,241,113,216,49,21,4,199,35,195,24,150,5,154,7,18,128,226,235,39,178,117,
  9,131,44,26,27,110,90,160,82,59,214,179,41,227,47,132,83,209,0,237,32,252,177,91,106,203,190,57,74,76,88,207,
  208,239,170,251,67,77,51,133,69,249,2,127,80,60,159,168,81,163,64,143,146,157,56,245,188,182,218,33,16,255,243,210,
  205,12,19,236,95,151,68,23,196,167,126,61,100,93,25,115,96,129,79,220,34,42,144,136,70,238,184,20,222,94,11,219,
  224,50,58,10,73,6,36,92,194,211,172,98,145,149,228,121,231,200,55,109,141,213,78,169,108,86,244,234,101,122,174,8,
  186,120,37,46,28,166,180,198,232,221,116,31,75,189,139,138,112,62,181,102,72,3,246,14,97,53,87,185,134,193,29,158,
  225,248,152,17,105,217,142,148,155,30,135,233,206,85,40,223,140,161,137,13,191,230,66,104,65,153,45,15,176,84,187,22
];
const INV_SBOX = new Array(256);
for (let i = 0; i < 256; i++) INV_SBOX[SBOX[i]] = i;
const RCON = [0,1,2,4,8,16,32,64,128,27,54];

function xtime(a) { return ((a << 1) ^ ((a & 0x80) ? 0x1b : 0)) & 0xff; }
function mul(a, b) {
  let r = 0;
  for (let i = 0; i < 8; i++) {
    if (b & 1) r ^= a;
    a = xtime(a);
    b >>= 1;
  }
  return r;
}

function decryptAES128CBC(cipherHex, keyHex, ivHex) {
  const toBytes = (h) => h.match(/../g).map((x) => parseInt(x, 16));
  const key = toBytes(keyHex);
  const iv = toBytes(ivHex);
  const ct = toBytes(cipherHex);

  const w = new Array(176);
  for (let i = 0; i < 16; i++) w[i] = key[i];
  for (let i = 16; i < 176; i += 4) {
    let t = [w[i - 4], w[i - 3], w[i - 2], w[i - 1]];
    if (i % 16 === 0) {
      t = [SBOX[t[1]] ^ RCON[i / 16], SBOX[t[2]], SBOX[t[3]], SBOX[t[0]]];
    }
    for (let j = 0; j < 4; j++) w[i + j] = w[i - 16 + j] ^ t[j];
  }

  let prev = iv;
  const out = [];
  for (let b = 0; b < ct.length; b += 16) {
    const block = ct.slice(b, b + 16);
    const s = block.slice();
    for (let i = 0; i < 16; i++) s[i] ^= w[160 + i];
    for (let round = 9; round >= 0; round--) {
      [s[1], s[5], s[9], s[13]] = [s[13], s[1], s[5], s[9]];
      [s[2], s[6], s[10], s[14]] = [s[10], s[14], s[2], s[6]];
      [s[3], s[7], s[11], s[15]] = [s[7], s[11], s[15], s[3]];
      for (let i = 0; i < 16; i++) s[i] = INV_SBOX[s[i]];
      for (let i = 0; i < 16; i++) s[i] ^= w[round * 16 + i];
      if (round > 0) {
        for (let c = 0; c < 4; c++) {
          const i = c * 4;
          const [s0, s1, s2, s3] = [s[i], s[i + 1], s[i + 2], s[i + 3]];
          s[i] = mul(s0, 14) ^ mul(s1, 11) ^ mul(s2, 13) ^ mul(s3, 9);
          s[i + 1] = mul(s0, 9) ^ mul(s1, 14) ^ mul(s2, 11) ^ mul(s3, 13);
          s[i + 2] = mul(s0, 13) ^ mul(s1, 9) ^ mul(s2, 14) ^ mul(s3, 11);
          s[i + 3] = mul(s0, 11) ^ mul(s1, 13) ^ mul(s2, 9) ^ mul(s3, 14);
        }
      }
    }
    for (let i = 0; i < 16; i++) out.push(s[i] ^ prev[i]);
    prev = block;
  }
  return out.map((x) => (x < 16 ? "0" : "") + x.toString(16)).join("");
}

function isMediaContentType(ct) {
  return /video\/|application\/octet-stream|application\/vnd\.apple\.mpegurl|application\/x-mpegurl/i.test(
    String(ct || "")
  );
}

function resolveUrl(href, base) {
  try {
    return new URL(href, base).toString().replace(/^http:\/\//i, "https://");
  } catch (e) {
    return String(href || "").replace(/^http:\/\//i, "https://");
  }
}

async function fetchWithVddos(url, referer, signal) {
  const headers = { "User-Agent": UA };
  if (referer) headers.Referer = referer;

  let currentUrl = String(url).replace(/^http:\/\//i, "https://");

  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(currentUrl, {
      headers,
      signal,
      credentials: "omit",
      redirect: "follow",
    });
    const ct = res.headers.get("content-type") || "";
    const finalUrl = (res.url || currentUrl).replace(/^http:\/\//i, "https://");

    if (isMediaContentType(ct)) {
      return { html: "", finalUrl, isDirectMedia: true, cookie: headers.Cookie || "" };
    }

    const html = await res.text();
    const aMatch = html.match(/a=toNumbers\("([0-9a-f]+)"\)/i);
    const bMatch = html.match(/b=toNumbers\("([0-9a-f]+)"\)/i);
    const cMatch = html.match(/c=toNumbers\("([0-9a-f]+)"\)/i);
    const cookieNameMatch = html.match(/document\.cookie="([^=]+)=/);
    const redirMatch = html.match(/location\.href="([^"]+)"/);

    if (aMatch && bMatch && cMatch && cookieNameMatch) {
      const cookieVal = decryptAES128CBC(cMatch[1], aMatch[1], bMatch[1]);
      headers.Cookie = `${cookieNameMatch[1]}=${cookieVal}`;
      headers.Referer = finalUrl;
      currentUrl = resolveUrl(redirMatch ? redirMatch[1] : finalUrl, finalUrl);
      continue;
    }

    return { html, finalUrl, isDirectMedia: false, cookie: headers.Cookie || "" };
  }

  return { html: "", finalUrl: currentUrl, isDirectMedia: false, cookie: headers.Cookie || "" };
}

async function resolveFinalMedia(url, referer, cookie, signal) {
  let current = url;
  const headers = { "User-Agent": UA };
  if (referer) headers.Referer = referer;
  if (cookie) headers.Cookie = cookie;

  for (let hop = 0; hop < 3; hop++) {
    try {
      const res = await fetch(current, {
        headers,
        signal,
        credentials: "omit",
        redirect: "manual",
      });

      const loc = res.headers.get("location");
      if (loc && res.status >= 300 && res.status < 400) {
        current = resolveUrl(loc, current);
        // Googleusercontent ya direct CDN milte hi return kar do
        if (/googleusercontent\.com|workers\.dev|r2\.dev|\.(mp4|mkv|m3u8)(\?|$)/i.test(current)) {
          return { url: current, referer: "" };
        }
        continue;
      }

      const ct = res.headers.get("content-type") || "";
      if (isMediaContentType(ct)) {
        return { url: res.url || current, referer };
      }

      if (/text\/html/i.test(ct)) {
        const html = await res.text();
        const nextMatch =
          html.match(/<meta[^>]+http-equiv=["']refresh["'][^>]+url=([^"'>\s]+)/i) ||
          html.match(/window\.location(?:\.href)?\s*=\s*["']([^"']+)["']/i) ||
          html.match(/https?:\/\/[^"'\s<>]*(?:googleusercontent\.com|workers\.dev|r2\.dev|cloudflarestorage\.com)[^"'\s<>]*/i) ||
          html.match(/https?:\/\/[^"'\s<>]+\.(?:mp4|mkv|m3u8)(?:\?[^"'\s<>]*)?/i);

        if (nextMatch) {
          current = resolveUrl((nextMatch[1] || nextMatch[0]).replace(/&amp;/g, "&"), current);
          continue;
        }
        return null;
      }

      return { url: current, referer };
    } catch (e) {
      return { url: current, referer };
    }
  }
  return { url: current, referer };
}

function extractDirectLinks(html, baseUrl) {
  const found = [];
  const add = (raw) => {
    const u = resolveUrl(String(raw || "").replace(/&amp;/g, "&").trim(), baseUrl);
    if (u && /^https:\/\//i.test(u) && !found.includes(u)) found.push(u);
  };

  const patterns = [
    /https?:\/\/[^"'\s<>]*\/(?:z?download|dl|file)\.php\?[^"'\s<>]+/gi,
    /["'](\/?(?:z?download|dl|file)\.php\?[^"'\s<>]+)["']/gi,
    /https?:\/\/[^"'\s<>]+\.(?:mp4|mkv|m3u8)(?:\?[^"'\s<>]*)?/gi,
    /https?:\/\/[^"'\s<>]*(?:googleusercontent\.com|workers\.dev|r2\.dev|cloudflarestorage\.com|pixeldrain\.com\/api\/file\/|fffast\.filesdl\.in|fastdl|fsl\.)[^"'\s<>]*/gi,
  ];

  for (const re of patterns) {
    for (const m of String(html || "").matchAll(re)) {
      add(m[1] || m[0]);
    }
  }
  return found;
}

exports.getStream = async function ({ link, signal }) {
  try {
    const [dlPageUrl, movieUrl] = String(link || "").split("|");
    if (!dlPageUrl) return [];

    const { html: linkmakeHtml, finalUrl: lmFinalUrl } = await fetchWithVddos(
      dlPageUrl,
      movieUrl || "https://filmyfly.haus/",
      signal
    );

    const hrefMatches = [
      ...linkmakeHtml.matchAll(/<a[^>]+href="(https?:\/\/[^"]+)"[^>]*>([\s\S]*?)<\/a>/gi),
    ];
    const candidateLinks = [];

    for (const m of hrefMatches) {
      const href = m[1].replace(/&amp;/g, "&");
      const text = m[2].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      if (
        href.includes("filesdl") ||
        href.includes("drive") ||
        href.includes("linkmake") ||
        text.match(/480p|720p|1080p|2160p|4k|mb|gb|download/i)
      ) {
        if (
          !href.includes("login.html") &&
          !href.includes("policy.html") &&
          !href.includes("dmca.html") &&
          !href.includes("contact.html")
        ) {
          candidateLinks.push({ href, label: text || "Mirror" });
        }
      }
    }

    const streams = [];
    const seen = new Set();
    const pushStream = (server, mediaUrl, quality, referer, cookie) => {
      if (!mediaUrl || seen.has(mediaUrl)) return;
      seen.add(mediaUrl);
      const type = /\.m3u8(\?|$)/i.test(mediaUrl)
        ? "m3u8"
        : /\.mkv(\?|$)/i.test(mediaUrl)
          ? "mkv"
          : "mp4";
      const h = { "User-Agent": UA };
      if (referer) h.Referer = referer;
      if (cookie && referer) h.Cookie = cookie;
      streams.push({ server, link: mediaUrl, type, quality, headers: h });
    };

    for (const item of candidateLinks.slice(0, 6)) {
      try {
        let targetUrl = item.href;
        if (targetUrl.includes("filesdl") && !targetUrl.includes("?d=")) {
          targetUrl += (targetUrl.includes("?") ? "&" : "?") + "d=1";
        }

        const qMatch = item.label.match(/(2160p|4k|1080p|720p|480p|360p)/i);
        const quality = qMatch ? qMatch[1] : "HD";
        const label = `FilmyFly ${quality} - ${item.label.slice(0, 28)}`;

        const page = await fetchWithVddos(targetUrl, lmFinalUrl, signal);

        if (page.isDirectMedia) {
          pushStream(label, page.finalUrl, quality, lmFinalUrl, page.cookie);
          continue;
        }

        const directUrls = extractDirectLinks(page.html, page.finalUrl);
        for (const u of directUrls) {
          if (/z?download\.php/i.test(u)) {
            const resolved = await resolveFinalMedia(u, page.finalUrl, page.cookie, signal);
            if (resolved && resolved.url) {
              pushStream(label, resolved.url, quality, resolved.referer, page.cookie);
            }
          } else {
            pushStream(label, u, quality, page.finalUrl, page.cookie);
          }
        }
      } catch (e) {}
    }

    return streams;
  } catch (e) {
    return [];
  }
};
