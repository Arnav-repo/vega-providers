import { ProviderContext, Stream, TextTracks } from "../types";
import { movieboxRequest } from "./movieboxApi";

export const getStream = async function ({
  link,
  type,
  signal,
  providerContext,
}: {
  link: string;
  type: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> {
  try {
    let subjectId = link;
    let se = type === "series" ? 1 : 0;
    let ep = type === "series" ? 1 : 0;
    try {
      const parsed = JSON.parse(link);
      if (parsed.subjectId) subjectId = String(parsed.subjectId);
      if (parsed.se !== undefined) se = Number(parsed.se);
      if (parsed.ep !== undefined) ep = Number(parsed.ep);
    } catch {
      // use raw link
    }

    const params = {
      subjectId,
      se: String(se),
      ep: String(ep),
    };

    let resp = await movieboxRequest(
      providerContext,
      "GET",
      "/wefeed-mobile-bff/subject-api/play-info/v2",
      params,
      undefined,
      signal
    );

    let data = resp?.data || {};
    let rawStreams: any[] = Array.isArray(data.streams)
      ? data.streams
      : Array.isArray(data.streamList)
        ? data.streamList
        : [];

    if (rawStreams.length === 0) {
      resp = await movieboxRequest(
        providerContext,
        "GET",
        "/wefeed-tv-bff/subject/play-info/v2",
        params,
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

    const globalCookie = resp?.signCookie || data?.signCookie || "";
    const firstStreamId = rawStreams[0]?.id || rawStreams[0]?.streamId || "";

    let subtitles: TextTracks = [];
    if (firstStreamId) {
      try {
        const capResp = await movieboxRequest(
          providerContext,
          "GET",
          "/wefeed-mobile-bff/subject-api/get-stream-captions",
          { subjectId, streamId: String(firstStreamId) },
          undefined,
          signal
        );
        const capData = capResp?.data || {};
        const extList: any[] = Array.isArray(capData.extCaptions)
          ? capData.extCaptions
          : Array.isArray(capData.list)
            ? capData.list
            : [];
        subtitles = extList
          .filter((c) => c && c.url)
          .map((c) => {
            const url: string = c.url;
            const lower = url.toLowerCase();
            return {
              title: c.lanName || c.lan || "English",
              language: c.lan || "en",
              type: lower.includes(".vtt")
                ? ("text/vtt" as const)
                : lower.includes(".ttml")
                  ? ("application/ttml+xml" as const)
                  : ("application/x-subrip" as const),
              uri: url,
            };
          });
      } catch {
        // subtitles optional
      }
    }

    const streams: Stream[] = [];
    for (const s of rawStreams) {
      const url: string = s.url || "";
      if (!url) continue;
      const res = s.resolutions || s.resolution || "";
      const quality = res ? String(res).replace(/p$/i, "") : "Auto";
      const cookie = s.signCookie || globalCookie;
      const streamType = url.toLowerCase().includes(".m3u8") ? "m3u8" : "mp4";
      streams.push({
        server: `MovieBox ${quality}p`,
        link: url,
        type: streamType,
        quality,
        subtitles: subtitles.length > 0 ? subtitles : undefined,
        headers: cookie ? { Cookie: cookie } : undefined,
      });
    }

    return streams;
  } catch (err) {
    console.error("MovieBox getStream error:", err);
    return [];
  }
};
