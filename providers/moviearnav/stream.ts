import { ProviderContext, Stream, TextTracks } from "../types";
import { decodeBase64String, getGuestToken, mobileRequest, WEB_DOMAINS } from "./api";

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
  if (lower.includes("macdn.aoneroom.com/other/") && (!duration || duration <= 30)) {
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

function normalizeQuality(raw: unknown): string | undefined {
  const s = String(raw || "");
  for (const q of ["2160", "1440", "1080", "720", "480", "360", "240"]) {
    if (s.includes(q)) return q;
  }
  return undefined;
}

function mapSubtitles(rawSubs: any[] = []): TextTracks {
  const tracks: TextTracks = [];
  const seen = new Set<string>();
  for (const sub of rawSubs) {
    const uri = String(sub?.url || sub?.subUrl || "").trim();
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    const title = String(sub?.lanName || sub?.lan || sub?.language || "Subtitle").trim();
    const language = String(sub?.lan || "en").trim();
    const type = /\.vtt(\?|$)/i.test(uri)
      ? "text/vtt"
      : "application/x-subrip";
    tracks.push({ title, language, type, uri });
  }
  return tracks;
}

export const getStream = async function ({
  link,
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
    const { axios, kvStore } = providerContext;
    let payload: {
      subjectId: string;
      se?: number;
      ep?: number;
      detailPath?: string;
      resourceId?: string;
    };

    try {
      payload = JSON.parse(link);
    } catch {
      payload = { subjectId: String(link || "").trim(), se: 0, ep: 0 };
    }

    const subjectId = String(payload.subjectId || "").trim();
    if (!subjectId) return [];

    const se = Number(payload.se || 0);
    const ep = Number(payload.ep || 0);
    const detailPath = payload.detailPath || "";
    const resourceId = payload.resourceId || "";
    const preferredQuality = (await kvStore.get<string>("preferredQuality")) || "auto";

    const streams: Stream[] = [];
    const seenUrls = new Set<string>();
    let subtitles: TextTracks = [];

    const addStream = (
      server: string,
      url: string,
      opts: {
        format?: string;
        quality?: string;
        signCookie?: string;
        headers?: Record<string, string>;
        duration?: number;
      } = {}
    ) => {
      const clean = String(url || "").trim();
      if (!clean || isDummyClip(clean, opts.duration) || seenUrls.has(clean)) return;
      seenUrls.add(clean);

      const streamHeaders: Record<string, string> = {
        "User-Agent": "ExoPlayerLib/2.19.1",
        ...(opts.headers || {}),
      };
      if (opts.signCookie) {
        streamHeaders["Cookie"] = opts.signCookie;
      }

      streams.push({
        server,
        link: clean,
        type: guessStreamType(clean, opts.format),
        ...(opts.quality ? { quality: opts.quality } : {}),
        ...(subtitles.length > 0 ? { subtitles } : {}),
        headers: streamHeaders,
      });
    };

    const token = await getGuestToken(providerContext, false, signal);

    // 1. Try Web BFF domains (direct MP4 & DASH with signed cookies)
    for (const domain of WEB_DOMAINS) {
      try {
        const webHeaders: Record<string, string> = {
          "User-Agent":
            "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/154.0.0.0 Mobile Safari/537.36",
          Referer: `${domain}/movies/${detailPath}?id=${subjectId}&type=/movie/detail&lang=en`,
          Accept: "application/json",
          "x-client-info": '{"timezone":"Asia/Calcutta"}',
          "x-request-lang": "en",
          "x-vip-restrict": "0",
          "x-no-high-risk-restrict": "0",
          "x-source": "moviebox",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        };

        const playUrl = `${domain}/wefeed-h5api-bff/subject/play?subjectId=${encodeURIComponent(
          subjectId
        )}&se=${se}&ep=${ep}&detailPath=${encodeURIComponent(
          detailPath
        )}&streamSignType=1&supportCodecs%5Bhevc%5D=1&supportCodecs%5Bh264%5D=1`;

        const res = await axios.get(playUrl, { headers: webHeaders, signal, timeout: 10000 });
        const data = res.data?.data;
        if (!data) continue;

        if (Array.isArray(data.captions) && data.captions.length > 0) {
          subtitles = mapSubtitles(data.captions);
        }

        const rawStreams = Array.isArray(data.streams) ? data.streams : [];
        for (const st of rawStreams) {
          const signCookie = String(st?.signCookie || "");
          const bypassUrl = extractUrlPrefixFromCookie(signCookie);
          const quality = normalizeQuality(st?.resolutions);
          const hostName = domain.replace(/^https?:\/\//, "");

          if (bypassUrl) {
            addStream(`MovieBox (${hostName} DASH)`, bypassUrl, {
              format: "DASH",
              quality,
              signCookie,
              headers: { Referer: `${domain}/`, Origin: domain },
            });
          }
          addStream(`MovieBox (${hostName})`, st?.url, {
            format: st?.format,
            quality,
            signCookie,
            duration: Number(st?.duration || 0),
            headers: { Referer: `${domain}/`, Origin: domain },
          });
        }

        const dashItems = Array.isArray(data.dash) ? data.dash : [];
        for (const d of dashItems) {
          const signCookie = String(d?.signCookie || "");
          const bypassUrl = extractUrlPrefixFromCookie(signCookie);
          const finalUrl = bypassUrl || d?.url;
          const quality = normalizeQuality(d?.resolutions);
          const hostName = domain.replace(/^https?:\/\//, "");
          addStream(`MovieBox (${hostName} DASH)`, finalUrl, {
            format: "DASH",
            quality,
            signCookie,
            headers: { Referer: `${domain}/`, Origin: domain },
          });
        }

        if (streams.length > 0) break;
      } catch {
        // try next web domain
      }
    }

    // 2. Try Mobile BFF (play-info/v2 & play-info & resource/v2)
    try {
      const qResource = resourceId ? `&resourceId=${encodeURIComponent(resourceId)}` : "";
      const playPath = `/wefeed-mobile-bff/subject-api/play-info/v2?ep=${ep}&se=${se}&subjectId=${encodeURIComponent(
        subjectId
      )}${qResource}`;
      const res = await mobileRequest(providerContext, "GET", playPath, undefined, signal);
      const data = res?.data || {};
      const globalCookie = String(data.signCookie || res?.signCookie || "");

      if (subtitles.length === 0 && Array.isArray(data.subTitleList)) {
        subtitles = mapSubtitles(data.subTitleList);
      }

      const mobileStreams = Array.isArray(data.streams)
        ? data.streams
        : Array.isArray(data.streamList)
        ? data.streamList
        : [];

      for (const st of mobileStreams) {
        const signCookie = String(st?.signCookie || globalCookie || "");
        const bypassUrl = extractUrlPrefixFromCookie(signCookie);
        const quality = normalizeQuality(st?.resolutions);
        if (bypassUrl) {
          addStream("MovieBox Mobile (DASH)", bypassUrl, {
            format: "DASH",
            quality,
            signCookie,
            headers: { Referer: "https://api6.aoneroom.com/" },
          });
        }
        addStream("MovieBox Mobile", st?.url, {
          format: st?.format,
          quality,
          signCookie,
          duration: Number(st?.duration || 0),
          headers: { Referer: "https://api6.aoneroom.com/" },
        });
      }
    } catch {
      // ignore mobile fallback errors
    }

    // 3. Sort streams: preferredQuality first, then highest resolution, and MP4 first if isDownload
    const qualityScore = (q?: string) => {
      if (!q) return 0;
      const n = parseInt(q, 10);
      return Number.isNaN(n) ? 0 : n;
    };

    streams.sort((a, b) => {
      if (isDownload) {
        const aMp4 = a.type === "mp4" ? 1 : 0;
        const bMp4 = b.type === "mp4" ? 1 : 0;
        if (aMp4 !== bMp4) return bMp4 - aMp4;
      }
      if (preferredQuality !== "auto") {
        const aPref = a.quality === preferredQuality ? 1 : 0;
        const bPref = b.quality === preferredQuality ? 1 : 0;
        if (aPref !== bPref) return bPref - aPref;
      }
      return qualityScore(b.quality) - qualityScore(a.quality);
    });

    return streams;
  } catch (err: any) {
    console.error("MovieBox getStream error:", err?.message || err);
    return [];
  }
};
