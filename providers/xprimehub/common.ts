import { ProviderContext, Stream } from "../types";
import { gofileExtractor } from "../extractors/gofile";
import { transferitExtractor } from "../extractors/transferit";
import { buzzheavierExtractor } from "../extractors/buzzheavier";

export const DEFAULT_BASE_URL = "https://xprimehub.rest";
export const DEFAULT_UA =
  "Mozilla/5.0 (Linux; Android 13; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

const LEGACY_HOSTS = ["xprimehub.pics"];

export interface NexdriveEpisode {
  number: number;
  title: string;
  links: string[];
}

export async function getBaseUrl(
  providerContext?: ProviderContext,
): Promise<string> {
  try {
    const override = await providerContext?.kvStore?.get<string>(
      "baseUrlOverride",
    );
    const trimmed = String(override || "").trim().replace(/\/+$/, "");
    if (/^https?:\/\/[^/\s]+/i.test(trimmed)) {
      return trimmed;
    }
  } catch {
    // Ignore kvStore read failures and use default domain
  }
  return DEFAULT_BASE_URL;
}

export function getHeaders(
  providerContext?: ProviderContext,
  referer?: string,
): Record<string, string> {
  const base: Record<string, string> = {
    ...(providerContext?.commonHeaders || {}),
  };
  if (!base["User-Agent"] && !base["user-agent"]) {
    base["User-Agent"] = DEFAULT_UA;
  }
  if (!base["Accept-Language"] && !base["accept-language"]) {
    base["Accept-Language"] = "en-US,en;q=0.9";
  }
  if (referer) {
    base["Referer"] = referer;
  }
  return base;
}

export function resolveUrl(href: string, baseUrl: string): string {
  const raw = String(href || "").trim();
  if (!raw) return "";
  if (/^data:/i.test(raw)) return "";

  let resolved = raw;
  if (raw.startsWith("//")) {
    resolved = `https:${raw}`;
  } else if (raw.startsWith("/")) {
    resolved = `${baseUrl.replace(/\/+$/, "")}${raw}`;
  } else if (!/^https?:\/\//i.test(raw)) {
    try {
      resolved = new URL(raw, `${baseUrl.replace(/\/+$/, "")}/`).href;
    } catch {
      resolved = `${baseUrl.replace(/\/+$/, "")}/${raw.replace(/^\/+/, "")}`;
    }
  }

  // Upgrade known redirected legacy domains to the active baseUrl
  try {
    const parsed = new URL(resolved);
    if (LEGACY_HOSTS.includes(parsed.hostname.toLowerCase())) {
      const target = new URL(baseUrl);
      parsed.protocol = target.protocol;
      parsed.host = target.host;
      resolved = parsed.href;
    }
  } catch {
    // Leave resolved string as-is if URL parsing fails
  }

  return resolved;
}

export function cleanText(input: string): string {
  return String(input || "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function cleanTitle(raw: string, stripPrefix = true): string {
  let title = cleanText(raw)
    .replace(/\|\s*Free Download\s*$/i, "")
    .replace(/\s*[-–|]\s*XprimeHub\s*$/i, "")
    .trim();
  if (stripPrefix) {
    title = title.replace(/^Download\s+/i, "").trim();
  }
  return title;
}

export function extractQualityLabel(text: string): string {
  const input = String(text || "");
  if (/\b(2160p|4K)\b/i.test(input)) return "4K";
  if (/\b1080p\b/i.test(input)) return "1080p";
  if (/\b720p\b/i.test(input)) return "720p";
  if (/\b480p\b/i.test(input)) return "480p";
  if (/\b360p\b/i.test(input)) return "360p";
  return "";
}

export function normalizeStreamQuality(
  text: string,
): "360" | "480" | "720" | "1080" | "2160" | undefined {
  const match = String(text || "").match(
    /\b(2160p?|4K|1080p?|720p?|480p?|360p?)\b/i,
  );
  if (!match) return undefined;
  const val = match[1].toLowerCase().replace(/p$/, "");
  if (val === "4k" || val === "2160") return "2160";
  if (val === "1080" || val === "720" || val === "480" || val === "360") {
    return val;
  }
  return undefined;
}

export function qualitySortWeight(
  label: string,
  preferredQuality?: string,
): number {
  const normalized = normalizeStreamQuality(label);
  const pref = String(preferredQuality || "auto")
    .toLowerCase()
    .replace(/p$/, "");

  if (pref && pref !== "auto" && normalized === pref) {
    return 0;
  }
  switch (normalized) {
    case "2160":
      return 1;
    case "1080":
      return 2;
    case "720":
      return 3;
    case "480":
      return 4;
    case "360":
      return 5;
    default:
      return 6;
  }
}

export function extractFileSize(text: string): string {
  const match = String(text || "").match(
    /\[\s*(\d+(?:\.\d+)?\s*(?:GB|MB)(?:\/E)?)\s*\]?/i,
  );
  return match ? cleanText(match[1]).toUpperCase() : "";
}

export function detectStreamType(url: string, fallback = "mkv"): string {
  const lower = String(url || "").toLowerCase();
  if (/\.m3u8(\?|$|&)/i.test(lower)) return "m3u8";
  if (/\.mp4(\?|$|&|%22)/i.test(lower) || /filename%3d.*\.mp4/i.test(lower)) {
    return "mp4";
  }
  if (/\.webm(\?|$|&|%22)/i.test(lower)) return "webm";
  if (/\.mkv(\?|$|&|%22)/i.test(lower) || /filename%3d.*\.mkv/i.test(lower)) {
    return "mkv";
  }
  return fallback;
}

export function isDirectMediaUrl(url: string): boolean {
  return /\.(mp4|m3u8|mkv|webm)(\?|$)/i.test(String(url || ""));
}

export function isNexdriveUrl(url: string): boolean {
  return /nexdrive\.[a-z]+/i.test(String(url || ""));
}

export function decodeBase64(str: string): string {
  const cleaned = String(str || "").trim();
  if (!cleaned) return "";
  if (typeof Buffer !== "undefined") {
    return Buffer.from(cleaned, "base64").toString("utf-8");
  }
  return atob(cleaned);
}

export function isCloudflareChallenge(status: number, body: unknown): boolean {
  if (status !== 403 && status !== 503) return false;
  const html = typeof body === "string" ? body : "";
  return /just a moment|_cf_chl_opt|challenges\.cloudflare\.com/i.test(html);
}

export async function fetchPage(
  url: string,
  options: {
    headers: Record<string, string>;
    signal?: AbortSignal;
    timeout?: number;
  },
  providerContext: ProviderContext,
): Promise<{ html: string; finalUrl: string; status: number }> {
  const { axios, openWebView } = providerContext;
  const timeout = options.timeout ?? 15000;
  const headers = { ...options.headers };

  let res = await axios.get(url, {
    headers,
    signal: options.signal,
    timeout,
    validateStatus: (s: number) => s >= 200 && s < 500,
  });

  let html = typeof res.data === "string" ? res.data : String(res.data || "");

  if (isCloudflareChallenge(res.status, html) && typeof openWebView === "function") {
    let origin = url;
    try {
      origin = new URL(url).origin;
    } catch {
      // keep url
    }
    const wafResult = await openWebView(url, {
      title: "Verification required",
      description: "Complete the check to load this source.",
      headers: { ...headers, Referer: `${origin}/` },
      waitForCookie: "cf_clearance",
      timeoutMs: 45000,
    });
    if (wafResult?.userAgent) {
      headers["User-Agent"] = wafResult.userAgent;
    }
    if (wafResult?.cookies) {
      headers["Cookie"] = headers["Cookie"]
        ? `${headers["Cookie"]}; ${wafResult.cookies}`
        : wafResult.cookies;
    }
    if (wafResult?.data && !isCloudflareChallenge(403, wafResult.data)) {
      return {
        html: wafResult.data,
        finalUrl: wafResult.url || url,
        status: 200,
      };
    }
    res = await axios.get(url, {
      headers,
      signal: options.signal,
      timeout,
      validateStatus: (s: number) => s >= 200 && s < 500,
    });
    html = typeof res.data === "string" ? res.data : String(res.data || "");
  }

  const finalUrl =
    (res.request as any)?.res?.responseUrl || (res.config as any)?.url || url;

  return { html, finalUrl, status: res.status };
}

function isUsefulMirrorHref(href: string): boolean {
  if (!href || href.startsWith("#") || href.startsWith("javascript:")) {
    return false;
  }
  if (
    /vglist|t\.me\/|telegram|whatsapp|disclaimer|dmca|about-us|contact-us|\/category\/|nexdrive\.[a-z]+\/?$/i.test(
      href,
    )
  ) {
    return false;
  }
  return /^https?:\/\//i.test(href);
}

export function getMirrorPriority(href: string): number {
  const lower = href.toLowerCase();
  if (lower.includes("hubcloud")) return 1;
  if (lower.includes("fastdl")) return 2;
  if (lower.includes("vcloud")) return 3;
  if (lower.includes("vegadrive")) return 4;
  if (lower.includes("pixeldrain")) return 5;
  if (lower.includes("gofile")) return 6;
  if (lower.includes("transfer.it")) return 7;
  if (lower.includes("buzzheavier")) return 8;
  if (lower.includes("filebee") || lower.includes("filepress")) return 9;
  if (lower.includes("gdtot") || lower.includes("dropgalaxy") || lower.includes("dgdrive")) {
    return 10;
  }
  return 20;
}

export function parseEpisodeNumber(text: string): number | null {
  const cleaned = cleanText(text);
  const match =
    cleaned.match(/\bepisodes?\s*[:#\-]?\s*(\d{1,3})\b/i) ||
    cleaned.match(/\bep\.?\s*[:#\-]?\s*(\d{1,3})\b/i) ||
    cleaned.match(/\bS\d{1,2}\s*E(\d{1,3})\b/i);
  if (!match) return null;
  const num = parseInt(match[1], 10);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export function parseNexdriveEpisodes(
  html: string,
  cheerio: ProviderContext["cheerio"],
  pageUrl: string,
): NexdriveEpisode[] {
  const $ = cheerio.load(html);
  const container = $(".entry-inner, .entry-content, article").first();
  if (!container.length) return [];

  const episodeMap = new Map<number, NexdriveEpisode>();
  let currentEp: number | null = null;

  container.find("h2, h3, h4, h5, p, div").each((_, el) => {
    const tag = (el as any).tagName?.toLowerCase() || "";
    const $el = $(el);

    // Avoid double-visiting container divs that wrap child paragraphs/headings
    if (tag === "div" && $el.find("h2, h3, h4, h5, p").length > 0) {
      return;
    }

    const text = cleanText($el.text());
    const anchors = $el.find("a[href]");

    if (anchors.length === 0) {
      const epNum = parseEpisodeNumber(text);
      if (epNum !== null) {
        currentEp = epNum;
        if (!episodeMap.has(epNum)) {
          episodeMap.set(epNum, {
            number: epNum,
            title: `Episode ${epNum}`,
            links: [],
          });
        }
      }
      return;
    }

    // Some pages put "Episode 1" text inside the same paragraph as links
    const inlineEp = parseEpisodeNumber(text);
    const epForRow = inlineEp ?? currentEp;
    if (epForRow === null) return;

    if (!episodeMap.has(epForRow)) {
      episodeMap.set(epForRow, {
        number: epForRow,
        title: `Episode ${epForRow}`,
        links: [],
      });
    }
    const entry = episodeMap.get(epForRow)!;

    anchors.each((__, a) => {
      const rawHref = $(a).attr("href")?.trim() || "";
      const href = resolveUrl(rawHref, pageUrl);
      if (!isUsefulMirrorHref(href)) return;
      if (!entry.links.includes(href)) {
        entry.links.push(href);
      }
    });
  });

  return Array.from(episodeMap.values())
    .filter((ep) => ep.links.length > 0)
    .map((ep) => ({
      ...ep,
      links: ep.links.sort(
        (a, b) => getMirrorPriority(a) - getMirrorPriority(b),
      ),
    }))
    .sort((a, b) => a.number - b.number);
}

export function extractNexdriveLinks(
  html: string,
  cheerio: ProviderContext["cheerio"],
  pageUrl: string,
  targetEpisode?: number,
): string[] {
  if (typeof targetEpisode === "number" && targetEpisode > 0) {
    const episodes = parseNexdriveEpisodes(html, cheerio, pageUrl);
    const matched = episodes.find((e) => e.number === targetEpisode);
    if (matched && matched.links.length > 0) {
      return matched.links;
    }
  }

  const $ = cheerio.load(html);
  const found: string[] = [];
  const seen = new Set<string>();

  const selector =
    $(".entry-inner a[href]").length > 0
      ? ".entry-inner a[href]"
      : ".entry-content a[href], a[href]";

  $(selector).each((_, el) => {
    const rawHref = $(el).attr("href")?.trim() || "";
    const href = resolveUrl(rawHref, pageUrl);
    if (!isUsefulMirrorHref(href) || seen.has(href)) return;
    if (
      /hubcloud|vcloud|fastdl|vegadrive|pixeldrain|gofile|transfer\.it|buzzheavier/i.test(
        href,
      )
    ) {
      seen.add(href);
      found.push(href);
    }
  });

  return found.sort((a, b) => getMirrorPriority(a) - getMirrorPriority(b));
}

export function buildPixeldrainApiUrl(url: string): string | null {
  const match =
    url.match(/^(https?:\/\/pixeldrain\.[a-z]+)\/(?:u|api\/file)\/([a-zA-Z0-9_-]+)/i) ||
    url.match(/^(https?:\/\/pixeld\.[a-z]+)\/(?:u|api\/file)\/([a-zA-Z0-9_-]+)/i);
  if (!match) return null;
  return `${match[1]}/api/file/${match[2]}`;
}

export function extractFastDlDirectUrl(html: string): string | null {
  if (!html || /File is Deleted or UnAvailable/i.test(html)) {
    return null;
  }
  const reurlMatch = html.match(/var\s+reurl\s*=\s*['"]([^'"]+)['"]/i);
  if (!reurlMatch?.[1]) return null;

  let target = reurlMatch[1].trim();
  const linkParamMatch = target.match(/[?&]link=(https?:\/\/.+)$/i);
  if (linkParamMatch?.[1]) {
    target = linkParamMatch[1];
    try {
      if (/%2F/i.test(target) || /%3A/i.test(target)) {
        target = decodeURIComponent(target);
      }
    } catch {
      // Keep raw URL if decoding fails
    }
  }

  return /^https?:\/\//i.test(target) ? target : null;
}

export function extractVCloudStage2Url(
  html: string,
  currentUrl: string,
): string | null {
  const doubleAtobMatch = html.match(
    /atob\(\s*atob\(\s*['"]([^'"]+)['"]\s*\)\s*\)/i,
  );
  if (doubleAtobMatch?.[1]) {
    try {
      const decoded = decodeBase64(decodeBase64(doubleAtobMatch[1])).trim();
      if (decoded) return resolveUrl(decoded, currentUrl);
    } catch {
      // continue to other patterns
    }
  }

  const varUrlMatch = html.match(
    /(?:var|let|const)\s+url\s*=\s*['"]([^'"]+)['"]/i,
  );
  if (varUrlMatch?.[1]) {
    const rawVal = varUrlMatch[1].trim();
    if (rawVal.includes("r=")) {
      try {
        const decoded = decodeBase64(rawVal.split("r=")[1]).trim();
        if (/^https?:\/\//i.test(decoded)) return decoded;
      } catch {
        // ignore bad base64
      }
    }
    if (/^https?:\/\//i.test(rawVal) || rawVal.startsWith("/")) {
      return resolveUrl(rawVal, currentUrl);
    }
  }

  return null;
}

export async function resolveFastDl(
  url: string,
  referer: string,
  signal: AbortSignal | undefined,
  providerContext: ProviderContext,
): Promise<Stream[]> {
  try {
    const { html } = await fetchPage(
      url,
      {
        headers: getHeaders(providerContext, referer),
        signal,
        timeout: 12000,
      },
      providerContext,
    );
    const direct = extractFastDlDirectUrl(html);
    if (!direct) return [];
    return [
      {
        server: "G-Direct (FastDL)",
        link: direct,
        type: detectStreamType(direct, "mkv"),
      },
    ];
  } catch {
    return [];
  }
}

export async function resolveHubCloudOrVCloud(
  url: string,
  referer: string,
  signal: AbortSignal | undefined,
  providerContext: ProviderContext,
): Promise<Stream[]> {
  const { axios, cheerio } = providerContext;
  const streams: Stream[] = [];
  const seen = new Set<string>();
  const addStream = (stream: Stream | null) => {
    if (!stream?.link || seen.has(stream.link)) return;
    seen.add(stream.link);
    streams.push(stream);
  };

  let origin = "";
  try {
    origin = new URL(url).origin;
  } catch {
    origin = "";
  }

  const stage1 = await fetchPage(
    url,
    {
      headers: getHeaders(providerContext, referer),
      signal,
      timeout: 15000,
    },
    providerContext,
  );
  if (stage1.status >= 400 || isCloudflareChallenge(stage1.status, stage1.html)) {
    return [];
  }

  const $1 = cheerio.load(stage1.html);
  const stage2Url =
    extractVCloudStage2Url(stage1.html, stage1.finalUrl || url) ||
    resolveUrl(
      $1("#download").attr("href") ||
        $1(".fa-file-download.fa-lg").parent().attr("href") ||
        "",
      origin || stage1.finalUrl || url,
    );

  let stage2Html = stage1.html;
  let stage2FinalUrl = stage1.finalUrl || url;

  if (stage2Url && stage2Url !== url && stage2Url !== stage1.finalUrl) {
    try {
      const stage2 = await fetchPage(
        stage2Url,
        {
          headers: getHeaders(providerContext, stage1.finalUrl || url),
          signal,
          timeout: 15000,
        },
        providerContext,
      );
      if (
        stage2.status < 400 &&
        !isCloudflareChallenge(stage2.status, stage2.html)
      ) {
        stage2Html = stage2.html;
        stage2FinalUrl = stage2.finalUrl || stage2Url;
      }
    } catch {
      // Keep stage1Html as fallback in case direct links exist there
    }
  }

  const $ = cheerio.load(stage2Html);
  const quality = normalizeStreamQuality(
    $("h5, h4, .card-header, title").first().text(),
  );

  // Explicit intent literal (legacy vcloud pages)
  const intentLiteral = stage2Html.match(
    /createIntentURL\(\{\s*host:\s*['"](https?:\/\/[^'"]+)['"]/i,
  );
  if (intentLiteral?.[1]) {
    const link = intentLiteral[1].trim();
    addStream({
      server: "V-Cloud Direct",
      link,
      type: detectStreamType(link, "mkv"),
      ...(quality ? { quality } : {}),
    });
  }

  // Primary R2 / FSLv2 button (#s3)
  const s3Href = $("#s3").attr("href")?.trim();
  if (s3Href && /^https?:\/\//i.test(s3Href)) {
    const label = s3Href.includes("r2.cloudflarestorage.com")
      ? "HubCloud R2 (Fast)"
      : "HubCloud Direct";
    addStream({
      server: label,
      link: s3Href,
      type: detectStreamType(s3Href, "mkv"),
      ...(quality ? { quality } : {}),
    });
  }

  // Legacy V-Cloud FSL button (#fsl)
  const fslHref = $("#fsl").attr("href")?.trim();
  if (fslHref && /^https?:\/\//i.test(fslHref)) {
    const isDirect = /\.(mkv|mp4|webm)(\?|$)/i.test(fslHref);
    const fslFinal = isDirect ? fslHref : `${fslHref}1${new Date().getMinutes()}`;
    addStream({
      server: "V-Cloud FSL",
      link: fslFinal,
      type: detectStreamType(fslFinal, "mkv"),
      ...(quality ? { quality } : {}),
    });
  }

  // Pixeldrain (#pxl-1 or matching anchor)
  const pxlCandidates: string[] = [];
  const pxlIdHref = $("#pxl-1").attr("href")?.trim();
  if (pxlIdHref) pxlCandidates.push(pxlIdHref);

  const anchors = $(
    "a.btn-success, a.btn-danger, a.btn-secondary, a[href*='pixeld'], a[href*='gofile.io'], a[href*='transfer.it'], a[href*='buzzheavier'], a[href*='cloudflarestorage.com'], a[href*='hubcdn']",
  );

  const extraTasks: Promise<void>[] = [];
  anchors.each((_, el) => {
    const href = $(el).attr("href")?.trim() || "";
    if (!href || !/^https?:\/\//i.test(href)) return;
    const lower = href.toLowerCase();

    if (lower.includes("/tg/go") || lower.includes("t.me/")) return;

    if (lower.includes("pixeld")) {
      pxlCandidates.push(href);
      return;
    }

    if (lower.includes("cloudflarestorage.com")) {
      addStream({
        server: "CF R2 (Fast)",
        link: href,
        type: detectStreamType(href, "mkv"),
        ...(quality ? { quality } : {}),
      });
      return;
    }

    if (lower.includes("hubcdn") && !lower.includes("/?id=")) {
      addStream({
        server: "HubCDN",
        link: href,
        type: detectStreamType(href, "mkv"),
        ...(quality ? { quality } : {}),
      });
      return;
    }

    if (lower.includes("gofile.io/d/")) {
      const gfId = href.match(/\/d\/([a-zA-Z0-9_-]+)/)?.[1];
      if (gfId) {
        extraTasks.push(
          gofileExtractor(gfId, axios, providerContext)
            .then((res) => {
              if (res?.link && res?.token) {
                addStream({
                  server: "Gofile",
                  link: res.link,
                  type: detectStreamType(res.link, "mkv"),
                  ...(quality ? { quality } : {}),
                  headers: {
                    "User-Agent":
                      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                    Referer: "https://gofile.io/",
                    Cookie: `accountToken=${res.token}`,
                  },
                });
              }
            })
            .catch(() => {
              // ignore individual mirror failure
            }),
        );
      }
      return;
    }

    if (lower.includes("transfer.it/t/")) {
      const trId = href.match(/\/t\/([a-zA-Z0-9_-]+)/)?.[1];
      if (trId) {
        extraTasks.push(
          transferitExtractor(
            trId,
            axios,
            getHeaders(providerContext)["User-Agent"],
          )
            .then((ddl) => {
              if (ddl) {
                addStream({
                  server: "Transfer.it",
                  link: ddl,
                  type: detectStreamType(ddl, "mp4"),
                  ...(quality ? { quality } : {}),
                });
              }
            })
            .catch(() => {
              // ignore individual mirror failure
            }),
        );
      }
      return;
    }

    if (lower.includes("buzzheavier.com/")) {
      extraTasks.push(
        buzzheavierExtractor(href, axios, providerContext)
          .then((res) => {
            if (res) {
              addStream({
                ...res,
                ...(quality ? { quality } : {}),
              });
            }
          })
          .catch(() => {
            // ignore individual mirror failure
          }),
      );
      return;
    }

    if (lower.includes("fastdl") && lower.includes("embed")) {
      extraTasks.push(
        resolveFastDl(href, stage2FinalUrl, signal, providerContext).then(
          (list) => list.forEach(addStream),
        ),
      );
    }
  });

  for (const pxlHref of pxlCandidates) {
    const apiUrl = buildPixeldrainApiUrl(pxlHref);
    if (apiUrl) {
      addStream({
        server: "Pixeldrain",
        link: apiUrl,
        type: "mkv",
        ...(quality ? { quality } : {}),
      });
    }
  }

  if (extraTasks.length > 0) {
    await Promise.all(extraTasks);
  }

  return streams;
}

export function sortStreams(
  streams: Stream[],
  opts: {
    isDownload?: boolean;
    preferredQuality?: string;
    preferredServer?: string;
  } = {},
): Stream[] {
  const seen = new Set<string>();
  const unique = streams.filter((s) => {
    if (!s?.link || seen.has(s.link)) return false;
    seen.add(s.link);
    return true;
  });

  const prefServer = String(opts.preferredServer || "auto")
    .toLowerCase()
    .trim();

  const serverPriority = (name: string): number => {
    const s = name.toLowerCase();
    if (prefServer && prefServer !== "auto" && s.includes(prefServer)) {
      return 0;
    }
    if (opts.isDownload) {
      if (s.includes("r2") || s.includes("cf r2") || s.includes("storage")) {
        return 1;
      }
      if (s.includes("pixeldrain")) return 2;
      if (s.includes("gofile")) return 3;
      if (s.includes("transfer")) return 4;
      if (s.includes("buzzheavier")) return 5;
      if (s.includes("g-direct") || s.includes("fastdl")) return 6;
      if (s.includes("fsl") || s.includes("hubcloud direct") || s.includes("v-cloud")) {
        return 7;
      }
      if (s.includes("hubcdn")) return 8;
      return 10;
    }
    // Streaming order: fastest direct resumable hosts first
    if (s.includes("r2") || s.includes("cf r2") || s.includes("storage")) {
      return 1;
    }
    if (s.includes("pixeldrain")) return 2;
    if (s.includes("hubcloud direct") || s.includes("v-cloud direct") || s.includes("fsl")) {
      return 3;
    }
    if (s.includes("gofile")) return 4;
    if (s.includes("transfer")) return 5;
    if (s.includes("buzzheavier")) return 6;
    if (s.includes("hubcdn")) return 7;
    if (s.includes("g-direct") || s.includes("fastdl")) return 8;
    return 10;
  };

  return unique.sort((a, b) => {
    const sp = serverPriority(a.server) - serverPriority(b.server);
    if (sp !== 0) return sp;
    return (
      qualitySortWeight(a.quality || "", opts.preferredQuality) -
      qualitySortWeight(b.quality || "", opts.preferredQuality)
    );
  });
}
