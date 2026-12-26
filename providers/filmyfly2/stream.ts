import { ProviderContext, Stream } from "../types";
import { AxiosLike, BASE_URL, UA, fetchWithVddos, resolveUrl } from "./common";

interface ResolvedMedia {
  url: string;
  referer: string;
  cookie: string;
}

interface CandidateLink {
  href: string;
  label: string;
}

function isBlockedHost(url: string): boolean {
  const s = String(url || "");
  if (
    /fffast\.filesdl\.in|zdownload\.php|fast_auto_dl\.php|lh3\.googleusercontent\.com\/pw\/|#t=0,1/i.test(
      s,
    )
  ) {
    return true;
  }
  const hostMatch = s.match(/^https?:\/\/([^/:?#]+)/i);
  if (hostMatch && hostMatch[1].includes("_")) {
    return true;
  }
  if (/X-Amz-Algorithm=/i.test(s) && !/X-Amz-Signature=/i.test(s)) {
    return true;
  }
  return false;
}

function getProviderTag(url: string): string {
  const u = String(url || "").toLowerCase();
  if (u.includes("r2.cloudflarestorage.com") || u.includes("r2.dev"))
    return "Cloudflare R2";
  if (u.includes("pixeldrain")) return "Pixeldrain";
  if (u.includes("googleusercontent.com")) return "Google CDN";
  if (u.includes("workers.dev")) return "Fast Worker";
  if (u.includes(".m3u8")) return "HLS Stream";
  return "Direct CDN";
}

function extractDirectLinks(html: string, baseUrl: string): string[] {
  const found: string[] = [];
  const add = (raw: string) => {
    const u = resolveUrl(
      String(raw || "").replace(/&amp;/g, "&").trim(),
      baseUrl,
    );
    if (u && /^https:\/\//i.test(u) && !isBlockedHost(u) && !found.includes(u)) {
      found.push(u);
    }
  };

  const patterns = [
    /https?:\/\/[^"'\s<>?]+\.(?:mp4|mkv|m3u8)(?:\?[^"'\s<>]*)?/gi,
    /https?:\/\/[^"'\s<>]*(?:googleusercontent\.com|workers\.dev|r2\.dev|r2\.cloudflarestorage\.com|cloudflarestorage\.com|pixeldrain\.(?:com|dev)\/api\/file\/|fastdl|fsl\.)[^"'\s<>]*/gi,
  ];

  for (const re of patterns) {
    for (const m of String(html || "").matchAll(re)) {
      add(m[1] || m[0]);
    }
  }

  for (const m of String(html || "").matchAll(
    /https?:\/\/(pixeldrain\.(?:dev|com))\/u\/([A-Za-z0-9_-]+)/gi,
  )) {
    add(`https://${m[1]}/api/file/${m[2]}?download`);
  }

  return found;
}

async function resolveHubCloud(
  url: string,
  referer: string,
  signal?: AbortSignal,
  axiosInstance?: AxiosLike,
): Promise<ResolvedMedia[]> {
  const results: ResolvedMedia[] = [];
  try {
    const page1 = await fetchWithVddos(url, referer, signal, axiosInstance);
    const direct1 = extractDirectLinks(page1.html, page1.finalUrl);
    if (direct1.length > 0) {
      return direct1.map((u) => ({ url: u, referer: "", cookie: "" }));
    }

    const nextMatch =
      page1.html.match(/https?:\/\/[^"'\s<>]*hubcloud\.php\?[^"'\s<>]+/i) ||
      page1.html.match(/id=["']download["'][^>]+href=["']([^"']+)["']/i) ||
      page1.html.match(/href=["']([^"']+)["'][^>]+id=["']download["']/i);

    if (!nextMatch) return results;

    const step2Url = resolveUrl(
      (nextMatch[1] || nextMatch[0]).replace(/&amp;/g, "&"),
      page1.finalUrl,
    );
    const page2 = await fetchWithVddos(
      step2Url,
      page1.finalUrl,
      signal,
      axiosInstance,
    );
    const direct2 = extractDirectLinks(page2.html, page2.finalUrl);

    for (const u of direct2) {
      results.push({ url: u, referer: "", cookie: "" });
    }
  } catch {}
  return results;
}

async function resolveFilesDL(
  url: string,
  referer: string,
  signal?: AbortSignal,
  axiosInstance?: AxiosLike,
): Promise<ResolvedMedia[]> {
  const results: ResolvedMedia[] = [];
  try {
    let targetUrl = url;
    if (!targetUrl.includes("?d=")) {
      targetUrl += (targetUrl.includes("?") ? "&" : "?") + "d=1";
    }

    const page = await fetchWithVddos(
      targetUrl,
      referer,
      signal,
      axiosInstance,
    );
    if (page.isDirectMedia && !isBlockedHost(page.finalUrl)) {
      results.push({ url: page.finalUrl, referer, cookie: page.cookie });
      return results;
    }

    const directUrls = extractDirectLinks(page.html, page.finalUrl);
    for (const u of directUrls) {
      results.push({ url: u, referer: page.finalUrl, cookie: page.cookie });
    }
  } catch {}
  return results;
}

async function resolveGenericMirror(
  url: string,
  referer: string,
  signal?: AbortSignal,
  axiosInstance?: AxiosLike,
): Promise<ResolvedMedia[]> {
  const results: ResolvedMedia[] = [];
  try {
    const page = await fetchWithVddos(url, referer, signal, axiosInstance);
    if (page.isDirectMedia && !isBlockedHost(page.finalUrl)) {
      results.push({ url: page.finalUrl, referer, cookie: page.cookie });
      return results;
    }

    const directUrls = extractDirectLinks(page.html, page.finalUrl);
    for (const u of directUrls) {
      results.push({ url: u, referer: page.finalUrl, cookie: page.cookie });
    }
  } catch {}
  return results;
}

function extractCandidates(html: string, currentUrl: string): CandidateLink[] {
  const hrefMatches = [
    ...String(html || "").matchAll(
      /<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi,
    ),
  ];

  const primaryLinks: CandidateLink[] = [];
  const otherLinks: CandidateLink[] = [];
  const seen = new Set<string>();

  for (const m of hrefMatches) {
    const href = m[1].replace(/&amp;/g, "&").trim();
    const text = m[2]
      .replace(/<[^>]+>/g, " ")
      .replace(/[{}]/g, "")
      .replace(/\s+/g, " ")
      .trim();

    if (
      !href ||
      seen.has(href) ||
      href === currentUrl ||
      isBlockedHost(href) ||
      /t\.me|telegram|whatsapp|instagram|facebook|youtube|twitter|login\.html|policy\.html|dmca\.html|contact\.html/i.test(
        href,
      )
    ) {
      continue;
    }

    if (/filesdl|hubcloud/i.test(href)) {
      seen.add(href);
      primaryLinks.push({
        href,
        label: text || (/hubcloud/i.test(href) ? "HubCloud" : "FilesDL"),
      });
    } else if (
      /linkmake\.in\/view\//i.test(href) ||
      /drive|gdflix|filepress/i.test(href)
    ) {
      seen.add(href);
      otherLinks.push({ href, label: text || "Mirror" });
    }
  }

  return [...primaryLinks, ...otherLinks];
}

async function measureSpeedMbps(
  streams: Stream[],
  parentSignal?: AbortSignal,
  axiosInstance?: AxiosLike,
): Promise<number> {
  if (!streams || streams.length === 0) return 5;
  const probe = streams.find((s) => !/pixeldrain/i.test(s.link)) || streams[0];

  const controller =
    typeof AbortController !== "undefined" ? new AbortController() : null;
  const onParentAbort = () => controller && controller.abort();
  if (parentSignal && controller) {
    if (parentSignal.aborted) return 5;
    parentSignal.addEventListener("abort", onParentAbort, { once: true });
  }

  const timer = controller
    ? setTimeout(() => {
        try {
          controller.abort();
        } catch {}
      }, 1500)
    : null;

  const t0 = Date.now();
  try {
    if (axiosInstance && typeof axiosInstance.get === "function") {
      const res = await axiosInstance.get(probe.link, {
        headers: { ...(probe.headers || {}), Range: "bytes=0-65535" },
        signal: controller ? controller.signal : parentSignal,
        timeout: 1500,
        responseType: "text",
        validateStatus: () => true,
      });
      if (res?.status === 206) {
        const elapsedSec = Math.max(0.05, (Date.now() - t0) / 1000);
        const len =
          typeof res.data === "string" ? res.data.length : 32768;
        const bytes = Math.max(len, 32768);
        return (bytes * 8) / (elapsedSec * 1000000);
      }
      const ttfbMs = Date.now() - t0;
      if (ttfbMs < 350) return 15;
      if (ttfbMs < 850) return 6;
      return 2;
    }

    const res = await fetch(probe.link, {
      headers: { ...(probe.headers || {}), Range: "bytes=0-65535" },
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
  } catch {
    return 2;
  } finally {
    if (timer) clearTimeout(timer);
    if (parentSignal && controller) {
      parentSignal.removeEventListener("abort", onParentAbort);
    }
  }
}

function getSpeedOrder(speedMbps: number): string[] {
  if (speedMbps < 2.5) return ["480p", "360p", "720p", "1080p", "2160p"];
  if (speedMbps < 7) return ["720p", "480p", "1080p", "360p", "2160p"];
  if (speedMbps < 20) return ["1080p", "720p", "2160p", "480p", "360p"];
  return ["2160p", "1080p", "720p", "480p", "360p"];
}

function sortStreamsBySpeed(streams: Stream[], speedMbps: number): Stream[] {
  if (streams.length <= 1) return streams;
  const order = getSpeedOrder(speedMbps);

  const score = (s: Stream) => {
    const q = String(s.quality || s.server || "").toLowerCase();
    let norm = "hd";
    if (q.includes("2160p") || q.includes("4k")) norm = "2160p";
    else if (q.includes("1080p")) norm = "1080p";
    else if (q.includes("720p")) norm = "720p";
    else if (q.includes("480p")) norm = "480p";
    else if (q.includes("360p")) norm = "360p";

    const idx = order.indexOf(norm);
    let rank = idx === -1 ? 10 : idx;
    if (/pixeldrain/i.test(s.link)) rank += 0.25;
    return rank;
  };

  streams.sort((a, b) => score(a) - score(b));
  streams[0].server = `Auto ⚡ · ${streams[0].server}`;
  return streams;
}

export const getStream = async function ({
  link,
  signal,
  providerContext,
  isDownload,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  providerContext?: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> {
  try {
    const axiosInstance = providerContext?.axios;
    const parts = String(link || "").split("|");
    const first = parts[0] || "";
    if (!first) return [];

    const streams: Stream[] = [];
    const seen = new Set<string>();

    const pushStream = (
      itemLabel: string,
      mediaUrl: string,
      quality: string,
      referer: string,
      cookie: string,
    ) => {
      if (!mediaUrl || seen.has(mediaUrl) || isBlockedHost(mediaUrl)) return;
      seen.add(mediaUrl);

      const streamType = /\.m3u8(\?|$)/i.test(mediaUrl)
        ? "m3u8"
        : /\.mkv(\?|$)/i.test(mediaUrl) ||
            /pixeldrain/i.test(mediaUrl) ||
            /r2\.cloudflarestorage/i.test(mediaUrl)
          ? "mkv"
          : "mp4";

      const h: Record<string, string> = { "User-Agent": UA };
      if (referer) h.Referer = referer;
      if (cookie && referer) h.Cookie = cookie;

      const tag = getProviderTag(mediaUrl);
      const cleanName = String(itemLabel || quality || "HD")
        .slice(0, 26)
        .trim();
      streams.push({
        server: `${cleanName} (${tag})`,
        link: mediaUrl,
        type: streamType,
        quality: quality as Stream["quality"],
        headers: h,
      });
    };

    const resolveSingleMirror = async (
      itemHref: string,
      itemLabel: string,
      ref: string,
    ) => {
      const qMatch = String(itemLabel || "").match(
        /(2160p|4k|1080p|720p|480p|360p)/i,
      );
      const quality = qMatch
        ? qMatch[1].toUpperCase().replace("P", "p")
        : "HD";

      let resolved: ResolvedMedia[] = [];
      if (/hubcloud/i.test(itemHref)) {
        resolved = await resolveHubCloud(itemHref, ref, signal, axiosInstance);
      } else if (/filesdl/i.test(itemHref)) {
        resolved = await resolveFilesDL(itemHref, ref, signal, axiosInstance);
      } else {
        resolved = await resolveGenericMirror(
          itemHref,
          ref,
          signal,
          axiosInstance,
        );
      }

      for (const s of resolved) {
        pushStream(itemLabel || quality, s.url, quality, s.referer, s.cookie);
      }
    };

    if (first === "auto") {
      const refUrl = parts[1] || `${BASE_URL}/`;
      const payload = parts.slice(2).join("|");
      let candidates: CandidateLink[] = [];

      if (payload.includes("::")) {
        candidates = payload
          .split(";;")
          .map((entry) => {
            const idx = entry.indexOf("::");
            if (idx === -1) return null;
            return { href: entry.slice(0, idx), label: entry.slice(idx + 2) };
          })
          .filter((x): x is CandidateLink => Boolean(x));
      } else if (payload) {
        const { html: linkmakeHtml, finalUrl: lmFinalUrl } =
          await fetchWithVddos(payload, refUrl, signal, axiosInstance);
        candidates = extractCandidates(linkmakeHtml, lmFinalUrl);
      }

      await Promise.all(
        candidates.slice(0, 5).map(async (item) => {
          try {
            await resolveSingleMirror(item.href, item.label, refUrl);
          } catch {}
        }),
      );

      if (isDownload) return streams;
      const speedMbps = await measureSpeedMbps(streams, signal, axiosInstance);
      return sortStreamsBySpeed(streams, speedMbps);
    }

    const [rawTarget, refererUrl, passedLabel] = parts;
    if (
      !/linkmake\.in\/view\//i.test(rawTarget) &&
      /filesdl|hubcloud|drive|gdflix|filepress/i.test(rawTarget)
    ) {
      await resolveSingleMirror(
        rawTarget,
        passedLabel || "HD",
        refererUrl || "https://linkmake.in/",
      );
      return streams;
    }

    const { html: linkmakeHtml, finalUrl: lmFinalUrl } = await fetchWithVddos(
      rawTarget,
      refererUrl || `${BASE_URL}/`,
      signal,
      axiosInstance,
    );

    let candidateLinks = extractCandidates(linkmakeHtml, lmFinalUrl);
    const hasPrimary = candidateLinks.some((c) =>
      /filesdl|hubcloud/i.test(c.href),
    );
    if (!hasPrimary) {
      const nestedLm = candidateLinks.find((c) =>
        /linkmake\.in\/view\//i.test(c.href),
      );
      if (nestedLm) {
        const nested = await fetchWithVddos(
          nestedLm.href,
          lmFinalUrl,
          signal,
          axiosInstance,
        );
        candidateLinks = extractCandidates(nested.html, nested.finalUrl);
      }
    }

    await Promise.all(
      candidateLinks.slice(0, 5).map(async (item) => {
        try {
          await resolveSingleMirror(item.href, item.label, lmFinalUrl);
        } catch {}
      }),
    );

    if (isDownload) return streams;
    const speedMbps = await measureSpeedMbps(streams, signal, axiosInstance);
    return sortStreamsBySpeed(streams, speedMbps);
  } catch {
    return [];
  }
};
