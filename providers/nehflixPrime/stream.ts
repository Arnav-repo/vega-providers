import { ProviderContext, Stream, TextTracks } from "../types";
import { netMirrorGetStream } from "../netMirrorCommon";
import { getNehflixPrimeConfig, NEHFLIX_UA } from "./api";

const MOBILE_UA =
  "Mozilla/5.0 (Linux; Android 13; Pixel 5 Build/TQ3A.230901.001; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/144.0.7559.132 Safari/537.36 /OS.Gatu v3.0";
const MOBILE_HLS_BASE = "https://net52.cc";

async function isPlayableM3u8(
  axios: ProviderContext["axios"],
  url: string,
  headers: Record<string, string>,
  signal?: AbortSignal
): Promise<boolean> {
  try {
    const res = await axios.get(url, { headers, signal, timeout: 6000 });
    return typeof res.data === "string" && res.data.includes("#EXTM3U");
  } catch {
    return false;
  }
}

export const getStream = async function ({
  link,
  type,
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
  const { axios, kvStore } = providerContext;
  const parts = link.split("|");
  const id = parts[0] || "";
  const title = parts[2] ? decodeURIComponent(parts[2]) : "";
  if (!id) return [];

  let collectedSubtitles: TextTracks = [];

  try {
    const { baseUrl, cookie, headers } =
      await getNehflixPrimeConfig(providerContext);
    const tm = Math.floor(Date.now() / 1000);
    const res = await axios.get(
      `${baseUrl}/pv/playlist.php?id=${id}&t=${encodeURIComponent(title)}&tm=${tm}`,
      { headers, signal, timeout: 10000 }
    );

    const items = Array.isArray(res.data) ? res.data : [];
    const streams: Stream[] = [];

    for (const item of items) {
      const subtitles: TextTracks = [];
      if (Array.isArray(item?.tracks)) {
        for (const tr of item.tracks) {
          if (tr?.kind === "captions" && tr?.file) {
            let subUrl = String(tr.file);
            if (subUrl.startsWith("//")) subUrl = `https:${subUrl}`;
            else if (subUrl.startsWith("/")) subUrl = `${baseUrl}${subUrl}`;
            subtitles.push({
              title: tr.label || "Subtitles",
              language: tr.label || "en",
              type: subUrl.endsWith(".srt")
                ? "application/x-subrip"
                : "text/vtt",
              uri: subUrl,
            });
          }
        }
      }
      if (subtitles.length > 0 && collectedSubtitles.length === 0) {
        collectedSubtitles = subtitles;
      }

      const sources = Array.isArray(item?.sources) ? item.sources : [];
      for (const src of sources) {
        const file = String(src?.file || "");
        if (!file || file.includes("in=unknown::gs")) continue;
        const streamUrl = file.startsWith("http")
          ? file
          : `${baseUrl}${file.startsWith("/") ? "" : "/"}${file}`;
        const label = String(src?.label || "Auto");
        const quality =
          label.includes("1080") || label === "Full HD"
            ? "1080"
            : label.includes("720") || label === "Mid HD"
            ? "720"
            : label.includes("480") || label === "Low HD"
            ? "480"
            : undefined;

        streams.push({
          server: `Nehflix Prime ${label}`,
          link: streamUrl,
          type: "m3u8",
          quality,
          subtitles: subtitles.length > 0 ? subtitles : undefined,
          headers: {
            "User-Agent": NEHFLIX_UA,
            Referer: `${baseUrl}/pv`,
            Origin: baseUrl,
            Cookie: cookie,
          },
        });
      }
    }

    if (
      streams.length > 0 &&
      (await isPlayableM3u8(axios, streams[0].link, streams[0].headers, signal))
    ) {
      return streams;
    }

    const allowFallback =
      (await kvStore?.get<boolean>("fallbackToNetMirror")) ?? true;
    if (allowFallback) {
      const mobileUrl = `${MOBILE_HLS_BASE}/mobile/pv/hls/${id}.m3u8`;
      const mobileHeaders = {
        "User-Agent": MOBILE_UA,
        Referer: `${MOBILE_HLS_BASE}/home`,
        Origin: MOBILE_HLS_BASE,
        Accept: "application/json, text/plain, */*",
        Cookie: "hd=on; ott=pv",
      };
      if (await isPlayableM3u8(axios, mobileUrl, mobileHeaders, signal)) {
        return [
          {
            server: "Nehflix Prime HLS",
            link: mobileUrl,
            type: "m3u8",
            quality: "1080",
            subtitles:
              collectedSubtitles.length > 0 ? collectedSubtitles : undefined,
            headers: mobileHeaders,
          },
        ];
      }

      const nmStreams = await netMirrorGetStream({
        id,
        type,
        prefix: "pv",
        signal,
        providerContext,
        isDownload,
      });
      if (nmStreams.length > 0 && collectedSubtitles.length > 0) {
        return nmStreams.map((s) => ({
          ...s,
          subtitles: s.subtitles?.length ? s.subtitles : collectedSubtitles,
        }));
      }
      return nmStreams;
    }
  } catch (err) {
    console.error("nehflixPrime getStream error:", err);
  }

  return [];
};
