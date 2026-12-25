import { ProviderContext, Stream, TextTracks } from "../types";
import { netMirrorGetStream } from "../netMirrorCommon";
import { getNehflixPrimeConfig, NEHFLIX_UA } from "./api";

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
    let hasInvalidToken = false;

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

      const sources = Array.isArray(item?.sources) ? item.sources : [];
      for (const src of sources) {
        const file = String(src?.file || "");
        if (!file) continue;
        if (file.includes("in=unknown::gs")) {
          hasInvalidToken = true;
          continue;
        }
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

    if (streams.length > 0) {
      return streams;
    }

    if (hasInvalidToken || streams.length === 0) {
      const allowFallback =
        (await kvStore?.get<boolean>("fallbackToNetMirror")) ?? true;
      if (allowFallback) {
        return await netMirrorGetStream({
          id,
          type,
          prefix: "pv",
          signal,
          providerContext,
          isDownload,
        });
      }
    }
  } catch (err) {
    console.error("nehflixPrime getStream error:", err);
  }

  return [];
};
