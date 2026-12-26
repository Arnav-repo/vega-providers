import { ProviderContext, Stream } from "../types";

const BASE_URL = "https://ulluseries.net";

function toAbsoluteUrl(url: string): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (url.startsWith("//")) return `https:${url}`;
  return `${BASE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

function normalizeVideoUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\\\//g, "/");
  if (!trimmed) return "";
  const abs = toAbsoluteUrl(trimmed);
  return abs.replace(/ /g, "%20");
}

function extractQuality(url: string): string {
  const match = url.match(/(2160|1440|1080|720|480|360)p?/i);
  return match ? match[1] : "720";
}

export const getStream = async function ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  type: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> {
  const { axios, cheerio, commonHeaders } = providerContext;
  const url = toAbsoluteUrl(link);
  const streams: Stream[] = [];
  const seen = new Set<string>();

  const streamHeaders = {
    Referer: `${BASE_URL}/`,
    "User-Agent":
      commonHeaders?.["User-Agent"] ||
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  };

  const addStream = (rawUrl: string, serverLabel: string) => {
    const cleanUrl = normalizeVideoUrl(rawUrl);
    if (!cleanUrl || seen.has(cleanUrl)) return;
    seen.add(cleanUrl);
    const isHls = cleanUrl.toLowerCase().includes(".m3u8");
    const quality = extractQuality(cleanUrl);
    streams.push({
      server: serverLabel,
      link: cleanUrl,
      type: isHls ? "m3u8" : "mp4",
      quality,
      headers: streamHeaders,
    });
  };

  try {
    const res = await axios.get(url, {
      headers: {
        ...commonHeaders,
        Referer: `${BASE_URL}/`,
      },
      signal,
    });
    const html: string = res.data;
    const $ = cheerio.load(html);

    // 1. Direct <video> and <source> tags (xplayer)
    $("video#my-video, video").each((_, el) => {
      const src = $(el).attr("src") || $(el).attr("data-src") || "";
      if (src) addStream(src, "UlluSeries Direct");
      $(el)
        .find("source")
        .each((__, sEl) => {
          const sSrc = $(sEl).attr("src") || $(sEl).attr("data-src") || "";
          if (sSrc) addStream(sSrc, "UlluSeries Direct");
        });
    });

    // 2. JSON-LD VideoObject contentUrl fallback
    if (streams.length === 0) {
      $('script[type="application/ld+json"]').each((_, el) => {
        const text = $(el).html() || "";
        if (!text.includes("contentUrl")) return;
        try {
          const parsed = JSON.parse(text);
          if (parsed && typeof parsed.contentUrl === "string") {
            addStream(parsed.contentUrl, "UlluSeries Direct");
          }
        } catch {
          // ignore malformed JSON-LD
        }
      });
    }

    // 3. Raw regex fallback for .mp4 / .m3u8 URLs
    if (streams.length === 0) {
      const mediaMatches =
        html.match(/https?:\/\/[^"'\s<>\\]+\.(?:mp4|m3u8)[^"'\s<>\\]*/gi) || [];
      for (const raw of mediaMatches) {
        addStream(raw, "UlluSeries Direct");
      }
    }

    return streams;
  } catch (err) {
    console.error("ulluseries getStream error:", err);
    return [];
  }
};
