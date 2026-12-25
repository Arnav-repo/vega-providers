import { ProviderContext, Stream, TextTracks } from "../types";
import { APK_SIGN_KEY, castlePost } from "./castleApi";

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
    let movieId = link;
    let episodeId = link;
    let languageId: string | undefined;
    try {
      const parsed = JSON.parse(link);
      if (parsed.movieId) movieId = String(parsed.movieId);
      if (parsed.episodeId) episodeId = String(parsed.episodeId);
      if (parsed.languageId) languageId = String(parsed.languageId);
    } catch {
      // fallback to raw link
    }

    const body: Record<string, any> = {
      mode: "1",
      appMarket: "GuanWang",
      clientType: "1",
      woolUser: "false",
      apkSignKey: APK_SIGN_KEY,
      androidVersion: "13",
      movieId,
      episodeId,
      isNewUser: "true",
      resolution: "2",
      packageName: "com.external.castle",
    };
    if (languageId) {
      body.languageId = languageId;
    }

    const json = await castlePost(
      providerContext,
      "film-api/v2.0.1/movie/getVideo2",
      body,
      {},
      signal
    );
    const streamData = json?.data;
    const baseVideoUrl: string = streamData?.videoUrl || "";
    if (!baseVideoUrl) return [];

    const subtitles: TextTracks = Array.isArray(streamData?.subtitles)
      ? streamData.subtitles
          .filter((s: any) => s && s.url)
          .map((s: any) => {
            const url: string = s.url;
            const lower = url.toLowerCase();
            return {
              title: s.title || "English",
              language: "en",
              type: lower.includes(".srt")
                ? ("application/x-subrip" as const)
                : lower.includes(".ttml")
                  ? ("application/ttml+xml" as const)
                  : ("text/vtt" as const),
              uri: url,
            };
          })
      : [];

    const streamType = baseVideoUrl.toLowerCase().includes(".mp4")
      ? "mp4"
      : "m3u8";
    const isSignedUrl =
      /Signature=|KeyName=|Expires=/i.test(baseVideoUrl);

    const streams: Stream[] = [];

    if (!isSignedUrl && baseVideoUrl.includes("/720/")) {
      const candidate1080 = baseVideoUrl.replace("/720/", "/1080/");
      try {
        const headRes = await axios.head(candidate1080, {
          headers: { "User-Agent": "okhttp/4.9.0" },
          signal,
        });
        if (headRes.status >= 200 && headRes.status < 300) {
          streams.push({
            server: "Castle 1080p",
            link: candidate1080,
            type: streamType,
            quality: "1080",
            subtitles: subtitles.length > 0 ? subtitles : undefined,
          });
        }
      } catch {
        // 1080p not available
      }
    }

    streams.push({
      server: "Castle 720p",
      link: baseVideoUrl,
      type: streamType,
      quality: "720",
      subtitles: subtitles.length > 0 ? subtitles : undefined,
    });

    if (!isSignedUrl && baseVideoUrl.includes("/720/")) {
      streams.push({
        server: "Castle 480p",
        link: baseVideoUrl.replace("/720/", "/480/"),
        type: streamType,
        quality: "480",
        subtitles: subtitles.length > 0 ? subtitles : undefined,
      });
    }

    return streams;
  } catch (err) {
    console.error("Castle getStream error:", err);
    return [];
  }
};
