import { ProviderContext, SkipInterval, Stream, TextTracks } from "../types";

const BASE_URL = "https://anifam.net";

const API_HEADERS = {
  accept: "application/json",
  "content-type": "application/json",
  "x-app-version": "20",
  "x-app-platform": "android",
  "user-agent": "okhttp/4.12.0",
};

function mapSubtitles(subs: any[]): TextTracks {
  if (!Array.isArray(subs)) return [];
  return subs
    .filter((s) => s && s.url)
    .map((s) => {
      const label = s.label?.trim();
      let title = "English";
      if (label) {
        title =
          label.toLowerCase().includes("english") &&
          label.toLowerCase().includes("subtitled by")
            ? "English"
            : label;
      } else if (s.lang) {
        title = s.lang.toLowerCase() === "en" ? "English" : s.lang.toUpperCase();
      }
      const url: string = s.url;
      const lower = url.toLowerCase();
      const type: "application/x-subrip" | "application/ttml+xml" | "text/vtt" =
        lower.includes(".srt")
          ? "application/x-subrip"
          : lower.includes(".ttml")
            ? "application/ttml+xml"
            : "text/vtt";
      return {
        title,
        language: s.lang || "en",
        type,
        uri: url,
      };
    });
}

function mapSkip(skip: any): SkipInterval[] {
  const intervals: SkipInterval[] = [];
  if (Array.isArray(skip?.intro) && skip.intro.length >= 2) {
    const [from, to] = skip.intro;
    if (typeof from === "number" && typeof to === "number" && to > from) {
      intervals.push({ title: "Intro", from, to });
    }
  }
  if (Array.isArray(skip?.outro) && skip.outro.length >= 2) {
    const [from, to] = skip.outro;
    if (typeof from === "number" && typeof to === "number" && to > from) {
      intervals.push({ title: "Outro", from, to });
    }
  }
  return intervals;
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
  const { axios } = providerContext;
  try {
    let episodeId = link;
    let track = "sub";
    try {
      const parsed = JSON.parse(link);
      if (parsed.episodeId) episodeId = String(parsed.episodeId);
      if (parsed.track) track = parsed.track;
    } catch {
      // link is already an episodeId
    }

    const playRes = await axios.post(
      `${BASE_URL}/api/v1/app/episodes/${episodeId}/play`,
      { track },
      { headers: API_HEADERS, signal }
    );

    const sources: any[] = Array.isArray(playRes.data?.sources)
      ? playRes.data.sources
      : [];

    const streams: Stream[] = [];
    const seenUrls = new Set<string>();

    for (const src of sources) {
      let resolved = src;
      if (!resolved?.url && resolved?.server_id != null) {
        try {
          const r = await axios.post(
            `${BASE_URL}/api/v1/app/episodes/${episodeId}/resolve`,
            { server_id: resolved.server_id, track },
            { headers: API_HEADERS, signal }
          );
          if (r.data?.url) {
            resolved = r.data;
          }
        } catch {
          // ignore individual server resolve failure
        }
      }

      if (!resolved?.url || seenUrls.has(resolved.url)) continue;
      seenUrls.add(resolved.url);

      const streamUrl: string = resolved.url;
      const streamType =
        resolved.kind === "mp4" || streamUrl.toLowerCase().includes(".mp4")
          ? "mp4"
          : "m3u8";
      const subtitles = mapSubtitles(resolved.subtitles || []);
      const skip = mapSkip(resolved.skip);
      const serverName = resolved.server || `Server ${resolved.server_id || 1}`;

      let maxQuality = "Auto";
      if (Array.isArray(resolved.qualities) && resolved.qualities.length > 0) {
        const heights = resolved.qualities
          .map((q: any) => Number(q.height))
          .filter((h: number) => !isNaN(h) && h > 0);
        if (heights.length > 0) {
          maxQuality = String(Math.max(...heights));
        }
      }

      streams.push({
        server: `${serverName} (${track.toUpperCase()})`,
        link: streamUrl,
        type: streamType,
        quality: maxQuality as any,
        subtitles: subtitles.length > 0 ? subtitles : undefined,
        headers: resolved.media_headers || undefined,
        skip: skip.length > 0 ? skip : undefined,
      });
    }

    return streams;
  } catch (err) {
    console.error("AniFam getStream error:", err);
    return [];
  }
};
