import { ProviderContext, Stream } from "../types";

const BASE_URL = "https://www.pornhub.org";

function toAbsoluteUrl(url: string): string {
  if (!url) return "";
  if (url.startsWith("http://") || url.startsWith("https://")) return url;
  if (url.startsWith("//")) return `https:${url}`;
  return `${BASE_URL}${url.startsWith("/") ? "" : "/"}${url}`;
}

function extractFlashvars(html: string): any {
  const match = html.match(/var\s+flashvars_\d+\s*=\s*(\{[\s\S]*?\});\s*\n/);
  if (!match) return null;
  try {
    return JSON.parse(match[1]);
  } catch {
    return null;
  }
}

function normalizeQuality(raw: unknown, fallbackUrl?: string): string {
  if (typeof raw === "number" && raw > 0) return String(raw);
  if (typeof raw === "string" && /^\d{3,4}$/.test(raw.trim())) {
    return raw.trim();
  }
  if (fallbackUrl) {
    const match = fallbackUrl.match(/(2160|1440|1080|720|480|360|240)p?/i);
    if (match) return match[1];
  }
  return "720";
}

function buildCookieHeader(setCookieHeader: unknown): string {
  if (!setCookieHeader) return "";
  const list = Array.isArray(setCookieHeader)
    ? setCookieHeader
    : [String(setCookieHeader)];
  return list
    .map((c) => String(c).split(";")[0].trim())
    .filter(Boolean)
    .join("; ");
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
  const { axios, commonHeaders } = providerContext;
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
    const cookieHeader = buildCookieHeader(res.headers?.["set-cookie"]);
    const flashvars = extractFlashvars(html);
    const mediaDefs: any[] = Array.isArray(flashvars?.mediaDefinitions)
      ? flashvars.mediaDefinitions
      : [];

    for (const def of mediaDefs) {
      if (!def || typeof def.videoUrl !== "string" || !def.videoUrl) continue;

      if (def.format === "hls") {
        const videoUrl = toAbsoluteUrl(def.videoUrl);
        if (!seen.has(videoUrl)) {
          seen.add(videoUrl);
          const q = normalizeQuality(def.quality || def.height, videoUrl);
          streams.push({
            server: `Pornhub HLS (${q}p)`,
            link: videoUrl,
            type: "m3u8",
            quality: q,
            headers: streamHeaders,
          });
        }
      } else if (def.format === "mp4") {
        if (def.remote && def.videoUrl.includes("/video/get_media")) {
          try {
            const mp4Res = await axios.get(toAbsoluteUrl(def.videoUrl), {
              headers: {
                ...commonHeaders,
                Referer: url,
                ...(cookieHeader ? { Cookie: cookieHeader } : {}),
              },
              signal,
            });
            if (Array.isArray(mp4Res.data)) {
              for (const item of mp4Res.data) {
                if (
                  item &&
                  typeof item.videoUrl === "string" &&
                  item.videoUrl &&
                  !seen.has(item.videoUrl)
                ) {
                  seen.add(item.videoUrl);
                  const q = normalizeQuality(item.quality, item.videoUrl);
                  streams.push({
                    server: `Pornhub MP4 (${q}p)`,
                    link: item.videoUrl,
                    type: "mp4",
                    quality: q,
                    headers: streamHeaders,
                  });
                }
              }
            }
          } catch {
            // Remote MP4 endpoint may require browser cookies; HLS streams still work.
          }
        } else if (!seen.has(def.videoUrl) && def.videoUrl.includes(".mp4")) {
          seen.add(def.videoUrl);
          const q = normalizeQuality(def.quality || def.height, def.videoUrl);
          streams.push({
            server: `Pornhub MP4 (${q}p)`,
            link: def.videoUrl,
            type: "mp4",
            quality: q,
            headers: streamHeaders,
          });
        }
      }
    }

    if (streams.length === 0) {
      const m3u8Matches =
        html.match(/https?:\/\/[^"'\s<>\\]+\.m3u8[^"'\s<>\\]*/g) || [];
      for (const rawUrl of m3u8Matches) {
        const cleanUrl = rawUrl.replace(/\\\//g, "/");
        if (!seen.has(cleanUrl)) {
          seen.add(cleanUrl);
          const q = normalizeQuality(undefined, cleanUrl);
          streams.push({
            server: `Pornhub HLS (${q}p)`,
            link: cleanUrl,
            type: "m3u8",
            quality: q,
            headers: streamHeaders,
          });
        }
      }
    }

    streams.sort((a, b) => {
      if (isDownload) {
        if (a.type === "mp4" && b.type !== "mp4") return -1;
        if (a.type !== "mp4" && b.type === "mp4") return 1;
      } else {
        if (a.type === "m3u8" && b.type !== "m3u8") return -1;
        if (a.type !== "m3u8" && b.type === "m3u8") return 1;
      }
      return (Number(b.quality) || 0) - (Number(a.quality) || 0);
    });

    return streams;
  } catch (err) {
    console.error("pornhub getStream error:", err);
    return [];
  }
};
