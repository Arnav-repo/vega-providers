import { ProviderContext, Stream, TextTracks } from "../types";
import { decodeBase64String, mobileRequest } from "./api";

const DUMMY_PATTERNS = [
  "notice.mp4",
  "1c7de0bd3393702d9191801f15f88f8d",
  "9a0461bc39da389663bf3dbb17091d3f",
  "80da52722ee7de7a4303290af6783424",
  "b164fbfb4347792950bdfbfb563d39d9",
];

function isDummyClip(url: string, duration?: number): boolean {
  if (!url) return true;
  const lower = url.toLowerCase();
  if (DUMMY_PATTERNS.some((p) => lower.includes(p))) return true;
  if (lower.includes("macdn.aoneroom.com/other/") && duration !== undefined && duration > 0 && duration <= 30) {
    return true;
  }
  return false;
}

function extractUrlPrefixFromCookie(signCookie: string, preferHls = false): string | null {
  if (!signCookie) return null;
  const m = signCookie.match(/urlprefix=([^;,\s]+)/i);
  if (!m?.[1]) return null;
  try {
    const decoded = decodeBase64String(decodeURIComponent(m[1]));
    if (!decoded.startsWith("http")) return null;
    const base = decoded.endsWith("/") ? decoded : `${decoded}/`;
    return `${base}${preferHls ? "index.m3u8" : "index.mpd"}`;
  } catch {
    return null;
  }
}

function guessStreamType(url: string, format?: string): string {
  const f = String(format || "").toUpperCase();
  if (f === "HLS" || /\.m3u8(\?|$)/i.test(url)) return "m3u8";
  if (f === "DASH" || /\.mpd(\?|$)/i.test(url)) return "mpd";
  if (/\.mkv(\?|$)/i.test(url)) return "mkv";
  if (/\.webm(\?|$)/i.test(url)) return "webm";
  return "mp4";
}

function normalizeQuality(raw: unknown): string {
  const s = String(raw || "").replace(/p$/i, "").trim();
  for (const q of ["2160", "1440", "1080", "720", "480", "360", "240"]) {
    if (s === q) return q;
  }
  return s || "Auto";
}

function highestResValue(raw: unknown): number {
  const s = String(raw || "");
  for (const q of [2160, 1440, 1080, 720, 480, 360, 240]) {
    if (s.includes(String(q))) return q;
  }
  return 0;
}

function mapSubtitles(rawSubs: any[] = []): TextTracks {
  const tracks: TextTracks = [];
  const seen = new Set<string>();
  for (const sub of rawSubs) {
    const uri = String(sub?.url || sub?.subUrl || "").trim();
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    const title = String(sub?.lanName || sub?.lan || sub?.language || "English").trim();
    const language = String(sub?.lan || "en").trim();
    const lower = uri.toLowerCase();
    const type = lower.includes(".vtt")
      ? ("text/vtt" as const)
      : lower.includes(".ttml")
        ? ("application/ttml+xml" as const)
        : ("application/x-subrip" as const);
    tracks.push({ title, language, type, uri });
  }
  return tracks;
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
  signal?: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> {
  try {
    const { kvStore } = providerContext;
    let subjectId = link;
    let se = type === "series" ? 1 : 0;
    let ep = type === "series" ? 1 : 0;
    let resourceId = "";

    try {
      const parsed = JSON.parse(link);
      if (parsed.subjectId) subjectId = String(parsed.subjectId);
      if (parsed.se !== undefined) se = Number(parsed.se);
      if (parsed.ep !== undefined) ep = Number(parsed.ep);
      if (parsed.resourceId) resourceId = String(parsed.resourceId);
    } catch {
      subjectId = String(link || "").trim();
    }

    if (!subjectId) return [];

    let preferredQuality = "auto";
    try {
      if (kvStore) {
        preferredQuality = (await kvStore.get<string>("preferredQuality")) || "auto";
      }
    } catch {
      // optional kvStore
    }

    const resParam = resourceId ? `&resourceId=${encodeURIComponent(resourceId)}` : "";
    let resp = await mobileRequest(
      providerContext,
      "GET",
      `/wefeed-mobile-bff/subject-api/play-info/v2?subjectId=${encodeURIComponent(
        subjectId
      )}&se=${se}&ep=${ep}${resParam}`,
      undefined,
      signal
    );

    let data = resp?.data || {};
    let rawStreams: any[] = Array.isArray(data.streams)
      ? data.streams
      : Array.isArray(data.streamList)
        ? data.streamList
        : [];

    // Fallback to TV BFF if mobile play-info/v2 returned no streams
    if (rawStreams.length === 0) {
      resp = await mobileRequest(
        providerContext,
        "GET",
        `/wefeed-tv-bff/subject/play-info/v2?subjectId=${encodeURIComponent(
          subjectId
        )}&se=${se}&ep=${ep}`,
        undefined,
        signal
      );
      data = resp?.data || {};
      rawStreams = Array.isArray(data.streams)
        ? data.streams
        : Array.isArray(data.streamList)
          ? data.streamList
          : [];
    }

    const globalCookie = String(resp?.signCookie || data?.signCookie || "");
    const firstStreamId = rawStreams[0]?.id || rawStreams[0]?.streamId || "";

    let subtitles: TextTracks = [];
    if (Array.isArray(data.subTitleList) && data.subTitleList.length > 0) {
      subtitles = mapSubtitles(data.subTitleList);
    }
    if (subtitles.length === 0 && firstStreamId) {
      try {
        const capResp = await mobileRequest(
          providerContext,
          "GET",
          `/wefeed-mobile-bff/subject-api/get-stream-captions?subjectId=${encodeURIComponent(
            subjectId
          )}&streamId=${encodeURIComponent(String(firstStreamId))}`,
          undefined,
          signal
        );
        const capData = capResp?.data || {};
        const extList: any[] = Array.isArray(capData.extCaptions)
          ? capData.extCaptions
          : Array.isArray(capData.list)
            ? capData.list
            : [];
        subtitles = mapSubtitles(extList);
      } catch {
        // subtitles optional
      }
    }

    const streams: Stream[] = [];
    const seenUrls = new Set<string>();

    for (const s of rawStreams) {
      const rawUrl = String(s?.url || "").trim();
      const cookie = String(s?.signCookie || globalCookie || "");
      const duration = Number(s?.duration || 0);
      const bypassUrl = isDummyClip(rawUrl, duration)
        ? extractUrlPrefixFromCookie(cookie)
        : null;
      const finalUrl = bypassUrl || rawUrl;

      if (!finalUrl || isDummyClip(finalUrl, duration) || seenUrls.has(finalUrl)) {
        continue;
      }
      seenUrls.add(finalUrl);

      const quality = normalizeQuality(s?.resolutions || s?.resolution);
      const streamType = guessStreamType(finalUrl, s?.format);

      streams.push({
        server: `MovieArnav ${quality === "Auto" ? "Auto" : `${quality}p`}`,
        link: finalUrl,
        type: streamType,
        quality,
        subtitles: subtitles.length > 0 ? subtitles : undefined,
        headers: cookie ? { Cookie: cookie } : undefined,
      });
    }

    streams.sort((a, b) => {
      if (isDownload) {
        const aMp4 = a.type === "mp4" ? 1 : 0;
        const bMp4 = b.type === "mp4" ? 1 : 0;
        if (aMp4 !== bMp4) return bMp4 - aMp4;
      }
      if (preferredQuality !== "auto") {
        const aPref = String(a.quality || "").includes(preferredQuality) ? 1 : 0;
        const bPref = String(b.quality || "").includes(preferredQuality) ? 1 : 0;
        if (aPref !== bPref) return bPref - aPref;
      }
      return highestResValue(b.quality) - highestResValue(a.quality);
    });

    return streams;
  } catch (err: any) {
    console.error("MovieArnav getStream error:", err?.message || err);
    return [];
  }
};
