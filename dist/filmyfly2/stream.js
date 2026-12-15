const DOMAINS_URL =
  "https://raw.githubusercontent.com/alokpriyanka9947-lgtm/vega-providers/main/domains.json";
const DEFAULT_BASE = "https://filmyfly.free";

let activeBase = DEFAULT_BASE;
let lastDomainCheck = 0;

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

async function resolveDynamicBase(parentSignal) {
  if (Date.now() - lastDomainCheck < 120000) return activeBase;

  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => { try { controller.abort(); } catch (e) {} }, 1500) : null;

  try {
    const bust = Math.floor(Date.now() / 60000);
    const res = await fetch(`${DOMAINS_URL}?t=${bust}`, {
      signal: controller ? controller.signal : parentSignal,
      credentials: "omit",
    });
    if (res.ok) {
      const data = await res.json();
      if (data && data.filmyfly) {
        const clean = String(data.filmyfly)
          .trim()
          .replace(/^http:\/\//i, "https://")
          .replace(/\/+$/, "");
        if (/^https:\/\//i.test(clean)) {
          activeBase = clean;
          lastDomainCheck = Date.now();
        }
      }
    }
  } catch (e) {
  } finally {
    if (timer) clearTimeout(timer);
  }
  return activeBase;
}

function resolveUrl(href, base) {
  try {
    return new URL(href, base || activeBase).toString().replace(/^http:\/\//i, "https://");
  } catch (e) {
    return String(href || "").replace(/^http:\/\//i, "https://");
  }
}

function normalizeFilmyFlyUrl(rawUrl, currentBase) {
  const full = resolveUrl(rawUrl, currentBase);
  try {
    const u = new URL(full);
    if (/filmyfly\.[a-z]+/i.test(u.hostname)) {
      return `${currentBase}${u.pathname}${u.search}`;
    }
  } catch (e) {}
  return full;
}

function isMediaContentType(ct) {
  return /video\/|application\/octet-stream|application\/vnd\.apple\.mpegurl|application\/x-mpegurl|binary\/octet-stream/i.test(
    String(ct || "")
  );
}

function isBadContentType(ct) {
  return /text\/html|text\/plain|application\/json|application\/xml|text\/xml|image\//i.test(
    String(ct || "")
  );
}

function isBlockedHost(url) {
  return /fffast\.filesdl\.in|zdownload\.php|t\.me|telegram|whatsapp|instagram|facebook|youtube|twitter|google-analytics|googletagmanager|cloudflareinsights|fonts\.googleapis|cdn\.jsdelivr|cdnjs\.cloudflare|mega\.nz|mediafire/i.test(
    String(url || "")
  );
}

function isStaticAsset(url) {
  return /\.(?:css|js|png|jpe?g|gif|webp|svg|ico|woff2?|ttf|eot|json|xml|zip|rar|7z|apk)(\?|$)/i.test(
    String(url || "")
  );
}

function isWatchServer(url) {
  return /r2\.cloudflarestorage\.com|r2\.dev|pub-[a-f0-9]+\.|pixeldrain\.(?:com|dev)\/api\/file\/|pixel\.hubcdn|hubcdn\.|gpdl|fsl[0-9a-z-]*\.|10gbps|workers\.dev|googleusercontent\.com|storage\.googleapis\.com|b-cdn\.net|\.(?:mp4|mkv|m3u8)(\?|$)/i.test(
    String(url || "")
  );
}

function getProviderTag(url) {
  const u = String(url || "").toLowerCase();
  if (u.includes("pixeldrain") || u.includes("pixel.")) return "Pixeldrain";
  if (u.includes("r2.cloudflarestorage.com") || u.includes("r2.dev") || u.includes("pub-")) return "FSL · R2";
  if (u.includes("googleusercontent.com") || u.includes("googleapis.com")) return "10Gbps CDN";
  if (u.includes("hubcdn") || u.includes("gpdl") || u.includes("fsl") || u.includes("10gbps")) return "FSL";
  if (u.includes("workers.dev")) return "Fast Worker";
  if (u.includes(".m3u8")) return "HLS";
  return "FSL";
}

function getServerPriority(url) {
  const u = String(url || "").toLowerCase();
  if (u.includes("r2.cloudflarestorage.com") || u.includes("r2.dev") || u.includes("pub-")) return 0;
  if (u.includes("googleusercontent.com") || u.includes("googleapis.com")) return 0.05;
  if (u.includes("hubcdn") || u.includes("fsl") || u.includes("gpdl") || u.includes("10gbps")) return 0.1;
  if (u.includes("pixeldrain") || u.includes("pixel.")) return 0.2;
  return 0.35;
}

function detectStreamType(mediaUrl) {
  if (/\.m3u8(\?|$)/i.test(mediaUrl)) return "m3u8";
  if (/\.mkv(\?|$)/i.test(mediaUrl) || /pixeldrain|r2\.cloudflarestorage|r2\.dev|hubcdn|gpdl|fsl/i.test(mediaUrl)) {
    return "mkv";
  }
  return "mp4";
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

function extractDirectLinks(html, baseUrl) {
  const found = [];
  const add = (raw) => {
    const u = resolveUrl(String(raw || "").replace(/&amp;/g, "&").trim(), baseUrl);
    if (
      u &&
      /^https:\/\//i.test(u) &&
      !isBlockedHost(u) &&
      !isStaticAsset(u) &&
      !/hubcloud\.php|linkmake\.in\/view\/|\/cloud\/|\/drive\//i.test(u) &&
      isWatchServer(u) &&
      !found.includes(u)
    ) {
      found.push(u);
    }
  };

  const patterns = [
    /https?:\/\/[^"'\s<>]+\.(?:mp4|mkv|m3u8)(?:\?[^"'\s<>]*)?/gi,
    /https?:\/\/[^"'\s<>]*(?:r2\.cloudflarestorage\.com|r2\.dev|pub-[a-f0-9]+\.|pixeldrain\.(?:com|dev)\/api\/file\/|pixel\.hubcdn|hubcdn\.|gpdl|fsl[0-9a-z-]*\.|10gbps|workers\.dev|googleusercontent\.com|storage\.googleapis\.com|b-cdn\.net)[^"'\s<>]*/gi,
  ];

  for (const re of patterns) {
    for (const m of String(html || "").matchAll(re)) {
      add(m[1] || m[0]);
    }
  }

  for (const m of String(html || "").matchAll(/https?:\/\/(pixeldrain\.(?:dev|com))\/u\/([A-Za-z0-9_-]+)/gi)) {
    add(`https://${m[1]}/api/file/${m[2]}?download`);
  }

  return found;
}

function extractHubCloudWatchButtons(html, baseUrl) {
  const found = [];
  const anchorRegex = /<a\b([^>]*)href=["'](https?:\/\/[^"']+)["']([^>]*)>([\s\S]*?)<\/a>/gi;

  for (const m of String(html || "").matchAll(anchorRegex)) {
    const href = m[2].replace(/&amp;/g, "&").trim();
    const text = m[4].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();

    if (
      !href ||
      href === baseUrl ||
      isBlockedHost(href) ||
      isStaticAsset(href) ||
      /hubcloud\.[a-z]+\/(?:drive|video|file)|hubcloud\.php|login|dmca|policy|contact|home|index/i.test(href)
    ) {
      continue;
    }

    const isFslOrPixel =
      /\b(fsl|fslv2|10gbps|pixel|r2|fast\s*server|download\s*file)\b/i.test(text) ||
      isWatchServer(href);

    if (isFslOrPixel) {
      const pdMatch = href.match(/https?:\/\/(pixeldrain\.(?:dev|com))\/u\/([A-Za-z0-9_-]+)/i);
      const finalHref = pdMatch ? `https://${pdMatch[1]}/api/file/${pdMatch[2]}?download` : href;
      if (!found.includes(finalHref)) found.push(finalHref);
    }
  }

  return found;
}

async function resolveHubCloud(url, referer, signal) {
  const results = [];
  const seen = new Set();
  const addRes = (u) => {
    if (u && !seen.has(u) && !isBlockedHost(u) && !isStaticAsset(u)) {
      seen.add(u);
      results.push({ url: u, referer: "", cookie: "" });
    }
  };

  try {
    const page1 = await fetchWithVddos(url, referer, signal);
    if (page1.isDirectMedia && !isBlockedHost(page1.finalUrl)) {
      addRes(page1.finalUrl);
      return results;
    }

    for (const u of extractDirectLinks(page1.html, page1.finalUrl)) addRes(u);
    if (results.length > 0) return results;

    const nextMatch =
      page1.html.match(/https?:\/\/[^"'\s<>]*hubcloud\.php\?[^"'\s<>]+/i) ||
      page1.html.match(/var\s+url\s*=\s*["'](https?:\/\/[^"']+)["']/i) ||
      page1.html.match(/window\.location(?:\.href)?\s*=\s*["'](https?:\/\/[^"']+)["']/i) ||
      page1.html.match(/id=["']download["'][^>]+href=["']([^"']+)["']/i) ||
      page1.html.match(/href=["']([^"']+)["'][^>]+id=["']download["']/i);

    if (!nextMatch) return results;

    const step2Url = resolveUrl((nextMatch[1] || nextMatch[0]).replace(/&amp;/g, "&"), page1.finalUrl);
    const page2 = await fetchWithVddos(step2Url, page1.finalUrl, signal);

    if (page2.isDirectMedia && !isBlockedHost(page2.finalUrl)) {
      addRes(page2.finalUrl);
      return results;
    }

    for (const u of extractHubCloudWatchButtons(page2.html, page2.finalUrl)) addRes(u);
    for (const u of extractDirectLinks(page2.html, page2.finalUrl)) addRes(u);
  } catch (e) {}
  return results;
}

async function resolveFilesDL(url, referer, signal) {
  const results = [];
  const seen = new Set();
  const addRes = (u, ref, cookie) => {
    if (u && !seen.has(u) && !isBlockedHost(u) && !isStaticAsset(u)) {
      seen.add(u);
      results.push({ url: u, referer: ref || "", cookie: cookie || "" });
    }
  };

  try {
    const cleanUrl = url.replace(/([?&])d=1(&|$)/i, "$1").replace(/[?&]$/, "");
    const page = await fetchWithVddos(cleanUrl, referer, signal);

    for (const u of extractDirectLinks(page.html, page.finalUrl)) {
      addRes(u, page.finalUrl, page.cookie);
    }

    const nestedHub = [];
    for (const m of String(page.html || "").matchAll(/https?:\/\/[^"'\s<>]*hubcloud[^"'\s<>]*/gi)) {
      const h = m[0].replace(/&amp;/g, "&").trim();
      if (!nestedHub.includes(h)) nestedHub.push(h);
    }
    for (const h of nestedHub.slice(0, 2)) {
      const hcStreams = await resolveHubCloud(h, page.finalUrl, signal);
      for (const s of hcStreams) addRes(s.url, s.referer, s.cookie);
    }

    if (results.length === 0) {
      const anchorRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi;
      const watchBtns = [];
      for (const m of String(page.html || "").matchAll(anchorRegex)) {
        const href = resolveUrl(m[1].replace(/&amp;/g, "&").trim(), page.finalUrl);
        const text = m[2].replace(/<[^>]+>/g, " ").trim();
        if (
          !href ||
          href === page.finalUrl ||
          isBlockedHost(href) ||
          isStaticAsset(href) ||
          !/fsl|pixel|cloud|watch|stream|online|server/i.test(text)
        ) {
          continue;
        }
        if (!watchBtns.includes(href)) watchBtns.push(href);
      }

      for (const bUrl of watchBtns.slice(0, 2)) {
        try {
          if (/hubcloud/i.test(bUrl)) {
            const hcStreams = await resolveHubCloud(bUrl, page.finalUrl, signal);
            for (const s of hcStreams) addRes(s.url, s.referer, s.cookie);
          } else {
            const sub = await fetchWithVddos(bUrl, page.finalUrl, signal);
            for (const u of extractDirectLinks(sub.html, sub.finalUrl)) {
              addRes(u, sub.finalUrl, sub.cookie);
            }
          }
        } catch (e) {}
      }
    }
  } catch (e) {}
  return results;
}

async function resolveGenericMirror(url, referer, signal) {
  const results = [];
  try {
    const page = await fetchWithVddos(url, referer, signal);

    for (const u of extractDirectLinks(page.html, page.finalUrl)) {
      results.push({ url: u, referer: page.finalUrl, cookie: page.cookie });
    }

    if (results.length === 0) {
      const hcMatch = page.html.match(/https?:\/\/[^"'\s<>]*hubcloud[^"'\s<>]*/i);
      if (hcMatch) {
        const hcStreams = await resolveHubCloud(hcMatch[0].replace(/&amp;/g, "&"), page.finalUrl, signal);
        for (const s of hcStreams) results.push(s);
      }
    }
  } catch (e) {}
  return results;
}

// Live Server Probe: dead (403/404/500) aur HTML pages ko drop karta hai, redirects ko resolve karta hai
async function probeSingleStream(stream, parentSignal, depth) {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const onParentAbort = () => controller && controller.abort();
  if (parentSignal && controller) {
    if (parentSignal.aborted) return { status: "unknown", stream, ttfb: 9999 };
    parentSignal.addEventListener("abort", onParentAbort, { once: true });
  }

  const timer = controller
    ? setTimeout(() => {
        try {
          controller.abort();
        } catch (e) {}
      }, 2600)
    : null;

  const t0 = Date.now();
  try {
    const res = await fetch(stream.link, {
      method: "GET",
      headers: { ...(stream.headers || {}), Range: "bytes=0-1" },
      signal: controller ? controller.signal : parentSignal,
      credentials: "omit",
      redirect: "follow",
    });

    const ttfb = Date.now() - t0;
    const status = res.status;
    const ct = (res.headers.get("content-type") || "").toLowerCase();
    const finalUrl = (res.url || stream.link).replace(/^http:\/\//i, "https://");

    const closeBody = () => {
      if (res.body && typeof res.body.cancel === "function") {
        try { res.body.cancel(); } catch (e) {}
      }
      if (controller) {
        try { controller.abort(); } catch (e) {}
      }
    };

    if (isBlockedHost(finalUrl) || isStaticAsset(finalUrl)) {
      closeBody();
      return { status: "dead" };
    }

    // Confirmed dead HTTP codes
    if (status === 400 || status === 401 || status === 403 || status === 404 || status === 410 || status === 429 || status >= 500) {
      closeBody();
      return { status: "dead" };
    }

    // HTML redirector (jaise 10Gbps / gpdl / hubcdn) ko 1 hop follow karke rescue karo, warna drop
    if (isBadContentType(ct)) {
      if (depth === 0 && /text\/html/i.test(ct) && /hubcdn|gpdl|10gbps|fsl|workers\.dev/i.test(finalUrl)) {
        try {
          const html = await res.text();
          const redir =
            html.match(/<meta[^>]+http-equiv=["']refresh["'][^>]+content=["'][^"']*url=([^"';\s>]+)/i) ||
            html.match(/window\.location(?:\.href)?\s*=\s*["'](https?:\/\/[^"']+)["']/i) ||
            html.match(/id=["']vd["'][^>]+href=["'](https?:\/\/[^"']+)["']/i) ||
            html.match(/href=["'](https?:\/\/[^"']+(?:\.(?:mp4|mkv|m3u8)|r2\.|googleusercontent\.com|pixeldrain\.(?:dev|com)\/api\/file\/)[^"']*)["']/i);

          if (redir && redir[1]) {
            const nextUrl = resolveUrl(redir[1].replace(/&amp;/g, "&"), finalUrl);
            if (nextUrl && nextUrl !== finalUrl && !isBlockedHost(nextUrl)) {
              const updated = {
                ...stream,
                link: nextUrl,
                type: detectStreamType(nextUrl),
                server: `${stream._baseName || stream.quality || "HD"} · ${getProviderTag(nextUrl)}`,
              };
              return await probeSingleStream(updated, parentSignal, 1);
            }
          }
        } catch (e) {}
      }
      closeBody();
      return { status: "dead" };
    }

    // Working playable video stream
    closeBody();
    if (status === 200 || status === 206) {
      const updated = {
        ...stream,
        link: finalUrl,
        type: detectStreamType(finalUrl),
        server: `${stream._baseName || stream.quality || "HD"} · ${getProviderTag(finalUrl)}`,
      };
      return { status: "alive", stream: updated, ttfb };
    }

    return { status: "unknown", stream, ttfb };
  } catch (e) {
    return { status: "unknown", stream, ttfb: 9999 };
  } finally {
    if (timer) clearTimeout(timer);
    if (parentSignal && controller) {
      parentSignal.removeEventListener("abort", onParentAbort);
    }
  }
}

async function filterWorkingStreams(streams, parentSignal) {
  if (!streams || streams.length === 0) return [];

  const toTest = streams.slice(0, 8);
  const results = await Promise.all(
    toTest.map((s) => probeSingleStream(s, parentSignal, 0))
  );

  const alive = [];
  const unknown = [];
  const seenFinal = new Set();

  for (const r of results) {
    if (r.status === "alive" && r.stream && !seenFinal.has(r.stream.link)) {
      seenFinal.add(r.stream.link);
      alive.push({ stream: r.stream, ttfb: r.ttfb });
    } else if (r.status === "unknown" && r.stream && !seenFinal.has(r.stream.link)) {
      unknown.push(r.stream);
    }
  }

  // Working links mil gaye toh sirf wahi dikhao (fastest latency sabse upar)
  if (alive.length > 0) {
    alive.sort((a, b) => {
      const pDiff = getServerPriority(a.stream.link) - getServerPriority(b.stream.link);
      if (Math.abs(a.ttfb - b.ttfb) > 350) return a.ttfb - b.ttfb;
      return pDiff !== 0 ? pDiff : a.ttfb - b.ttfb;
    });
    return alive.map((x) => {
      const { _baseName, ...clean } = x.stream;
      return clean;
    });
  }

  // Fallback: agar sab timeout ho gaye (slow network), toh sirf non-dead links rakho
  return unknown.map((s) => {
    const { _baseName, ...clean } = s;
    return clean;
  });
}

function extractCandidates(html, currentUrl) {
  const hrefMatches = [
    ...String(html || "").matchAll(/<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi),
  ];

  const hubLinks = [];
  const otherLinks = [];
  const seen = new Set();

  for (const m of hrefMatches) {
    const href = m[1].replace(/&amp;/g, "&").trim();
    const text = m[2].replace(/<[^>]+>/g, " ").replace(/[{}]/g, "").replace(/\s+/g, " ").trim();

    if (
      !href ||
      seen.has(href) ||
      href === currentUrl ||
      isBlockedHost(href) ||
      /login\.html|policy\.html|dmca\.html|contact\.html/i.test(href)
    ) {
      continue;
    }

    if (/hubcloud/i.test(href)) {
      seen.add(href);
      hubLinks.push({ href, label: text || "HubCloud" });
    } else if (/filesdl|linkmake\.in\/view\/|filmyflydla|vcloud|gdflix|filepress/i.test(href)) {
      seen.add(href);
      otherLinks.push({ href, label: text || "Mirror" });
    }
  }

  return [...hubLinks, ...otherLinks];
}

async function measureSpeedMbps(streams, parentSignal) {
  if (!streams || streams.length === 0) return 5;
  const probe = streams.find((s) => !/pixeldrain/i.test(s.link)) || streams[0];

  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const onParentAbort = () => controller && controller.abort();
  if (parentSignal && controller) {
    if (parentSignal.aborted) return 5;
    parentSignal.addEventListener("abort", onParentAbort, { once: true });
  }

  const timer = controller
    ? setTimeout(() => {
        try {
          controller.abort();
        } catch (e) {}
      }, 1500)
    : null;

  const t0 = Date.now();
  try {
    const res = await fetch(probe.link, {
      headers: { ...(probe.headers || {}), Range: "bytes=0-262143" },
      signal: controller ? controller.signal : parentSignal,
      credentials: "omit",
    });

    if (res.status === 206) {
      const chunk = await res.text();
      const elapsedSec = Math.max(0.05, (Date.now() - t0) / 1000);
      const bytes = Math.max(chunk.length, 32768);
      return (bytes * 8) / (elapsedSec * 1000000);
    }

    const ttfbMs = Date.now() - t0;
    if (controller) controller.abort();
    if (ttfbMs < 350) return 15;
    if (ttfbMs < 850) return 6;
    return 2;
  } catch (e) {
    return 2;
  } finally {
    if (timer) clearTimeout(timer);
    if (parentSignal && controller) {
      parentSignal.removeEventListener("abort", onParentAbort);
    }
  }
}

function getSpeedOrder(speedMbps) {
  if (speedMbps < 2.5) return ["480p", "360p", "720p", "1080p", "2160p"];
  if (speedMbps < 7) return ["720p", "480p", "1080p", "360p", "2160p"];
  if (speedMbps < 20) return ["1080p", "720p", "2160p", "480p", "360p"];
  return ["2160p", "1080p", "720p", "480p", "360p"];
}

function sortStreamsBySpeed(streams, speedMbps, markAuto) {
  if (streams.length <= 1) return streams;
  const order = getSpeedOrder(speedMbps);

  const score = (s) => {
    const q = String(s.quality || s.server || "").toLowerCase();
    let norm = "hd";
    if (q.includes("2160p") || q.includes("4k")) norm = "2160p";
    else if (q.includes("1080p")) norm = "1080p";
    else if (q.includes("720p")) norm = "720p";
    else if (q.includes("480p")) norm = "480p";
    else if (q.includes("360p")) norm = "360p";

    const idx = order.indexOf(norm);
    return (idx === -1 ? 10 : idx) + getServerPriority(s.link);
  };

  streams.sort((a, b) => score(a) - score(b));
  if (markAuto) {
    streams[0].server = `Auto ⚡ · ${streams[0].server}`;
  }
  return streams;
}

exports.getStream = async function ({ link, signal }) {
  try {
    const currentBase = await resolveDynamicBase(signal);
    const parts = String(link || "").split("|");
    const first = parts[0] || "";
    if (!first) return [];

    const streams = [];
    const seen = new Set();

    const pushStream = (itemLabel, mediaUrl, quality, referer, cookie) => {
      if (!mediaUrl || seen.has(mediaUrl) || isBlockedHost(mediaUrl) || isStaticAsset(mediaUrl)) return;
      seen.add(mediaUrl);

      const h = { "User-Agent": UA };
      if (referer) h.Referer = referer;
      if (cookie && referer) h.Cookie = cookie;

      const tag = getProviderTag(mediaUrl);
      const cleanName = String(itemLabel || quality || "HD").slice(0, 24).trim();
      streams.push({
        _baseName: cleanName,
        server: `${cleanName} · ${tag}`,
        link: mediaUrl,
        type: detectStreamType(mediaUrl),
        quality,
        headers: h,
      });
    };

    const resolveSingleMirror = async (itemHref, itemLabel, ref) => {
      const qMatch = String(itemLabel || "").match(/(2160p|4k|1080p|720p|480p|360p)/i);
      const quality = qMatch ? qMatch[1].toUpperCase().replace("P", "p") : "HD";

      let resolved = [];
      if (/hubcloud/i.test(itemHref)) {
        resolved = await resolveHubCloud(itemHref, ref, signal);
      } else if (/filesdl/i.test(itemHref)) {
        resolved = await resolveFilesDL(itemHref, ref, signal);
      } else {
        resolved = await resolveGenericMirror(itemHref, ref, signal);
      }

      for (const s of resolved) {
        pushStream(itemLabel || quality, s.url, quality, s.referer, s.cookie);
      }
    };

    if (first === "auto") {
      const refUrl = normalizeFilmyFlyUrl(parts[1] || `${currentBase}/`, currentBase);
      const payload = parts.slice(2).join("|");
      let candidates = [];

      if (payload.includes("::")) {
        candidates = payload
          .split(";;")
          .map((entry) => {
            const idx = entry.indexOf("::");
            if (idx === -1) return null;
            return { href: entry.slice(0, idx), label: entry.slice(idx + 2) };
          })
          .filter(Boolean);
      } else if (payload) {
        const { html: linkmakeHtml, finalUrl: lmFinalUrl } = await fetchWithVddos(payload, refUrl, signal);
        candidates = extractCandidates(linkmakeHtml, lmFinalUrl);
      }

      await Promise.all(
        candidates.slice(0, 5).map(async (item) => {
          try {
            await resolveSingleMirror(item.href, item.label, refUrl);
          } catch (e) {}
        })
      );

      const working = await filterWorkingStreams(streams, signal);
      const speedMbps = await measureSpeedMbps(working, signal);
      return sortStreamsBySpeed(working, speedMbps, true);
    }

    const [rawTarget, refererUrl, passedLabel] = parts;
    const normalizedRef = normalizeFilmyFlyUrl(refererUrl || "https://linkmake.in/", currentBase);

    if (!/linkmake\.in\/view\//i.test(rawTarget) && /filesdl|hubcloud|drive|gdflix|filepress|vcloud/i.test(rawTarget)) {
      await resolveSingleMirror(rawTarget, passedLabel || "HD", normalizedRef);
      return await filterWorkingStreams(streams, signal);
    }

    const { html: linkmakeHtml, finalUrl: lmFinalUrl } = await fetchWithVddos(
      rawTarget,
      normalizedRef,
      signal
    );

    let candidateLinks = extractCandidates(linkmakeHtml, lmFinalUrl);
    const hasPrimary = candidateLinks.some((c) => /hubcloud|filesdl/i.test(c.href));
    if (!hasPrimary) {
      const nestedLm = candidateLinks.find((c) => /linkmake\.in\/view\//i.test(c.href));
      if (nestedLm) {
        const nested = await fetchWithVddos(nestedLm.href, lmFinalUrl, signal);
        candidateLinks = extractCandidates(nested.html, nested.finalUrl);
      }
    }

    await Promise.all(
      candidateLinks.slice(0, 5).map(async (item) => {
        try {
          await resolveSingleMirror(item.href, item.label, lmFinalUrl);
        } catch (e) {}
      })
    );

    const working = await filterWorkingStreams(streams, signal);
    const speedMbps = await measureSpeedMbps(working, signal);
    return sortStreamsBySpeed(working, speedMbps, true);
  } catch (e) {
    return [];
  }
};
