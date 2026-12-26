import { ProviderContext, Stream } from "../types";

const BASE_URL = "https://xhamster.com";

function toAbsoluteUrl(url: string): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (url.startsWith("//")) return `https:${url}`;
  return `${BASE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

function detectQuality(url: string): string {
  const match = url.match(/(2160|1440|1080|720|480|360|240)p/i);
  return match ? match[1] : "720";
}

export const getStream = async function ({
  link,
  signal,
  providerContext,
  isDownload,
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

    // 1. HLS (.m3u8) from preload link or inline HTML
    $('link[rel="preload"]').each((_, el) => {
      const href = $(el).attr("href");
      if (href && href.includes(".m3u8") && !seen.has(href)) {
        seen.add(href);
        streams.push({
          server: "xHamster HLS",
          link: href,
          type: "m3u8",
          quality: detectQuality(href),
          headers: streamHeaders,
        });
      }
    });

    const m3u8Matches = html.match(/https?:\/\/[^"'\s<>]+\.m3u8[^"'\s<>]*/g) || [];
    for (const m3u8Url of m3u8Matches) {
      if (!seen.has(m3u8Url)) {
        seen.add(m3u8Url);
        streams.push({
          server: "xHamster HLS",
          link: m3u8Url,
          type: "m3u8",
          quality: detectQuality(m3u8Url),
          headers: streamHeaders,
        });
      }
    }

    // 2. Direct MP4 from <noscript><video> fallback or inline HTML
    $("video.player-container__no-script-video, video source, video").each(
      (_, el) => {
        const src = $(el).attr("src");
        if (src && src.includes(".mp4") && !seen.has(src)) {
          seen.add(src);
          const q = detectQuality(src);
          streams.push({
            server: `xHamster MP4 (${q}p)`,
            link: src,
            type: "mp4",
            quality: q,
            headers: streamHeaders,
          });
        }
      },
    );

    const mp4Matches = html.match(/https?:\/\/[^"'\s<>]+\.mp4(?:\?[^"'\s<>]*)?/g) || [];
    for (const mp4Url of mp4Matches) {
      if (
        !seen.has(mp4Url) &&
        mp4Url.includes("xhcdn.com") &&
        !mp4Url.includes("/thumb-") &&
        !mp4Url.includes("_TPL_") &&
        !mp4Url.includes("/media=hls")
      ) {
        seen.add(mp4Url);
        const q = detectQuality(mp4Url);
        streams.push({
          server: `xHamster MP4 (${q}p)`,
          link: mp4Url,
          type: "mp4",
          quality: q,
          headers: streamHeaders,
        });
      }
    }

    if (isDownload) {
      streams.sort((a, b) => {
        if (a.type === "mp4" && b.type !== "mp4") return -1;
        if (a.type !== "mp4" && b.type === "mp4") return 1;
        return 0;
      });
    } else {
      streams.sort((a, b) => {
        if (a.type === "m3u8" && b.type !== "m3u8") return -1;
        if (a.type !== "m3u8" && b.type === "m3u8") return 1;
        return 0;
      });
    }

    return streams;
  } catch (err) {
    console.error("xhamster getStream error:", err);
    return [];
  }
};
