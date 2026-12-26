import { Info, Link, ProviderContext } from "../types";
import {
  FALLBACK_POSTER,
  StremioMeta,
  StremioVideo,
  buildRequestHeaders,
  decodeItemLink,
  encodeItemLink,
  getAddonBaseUrl,
  isSafeHttpUrl,
} from "./common";

function extractImdbId(raw?: string | null): string {
  if (!raw || typeof raw !== "string") return "";
  const match = raw.match(/\b(tt\d{5,10})\b/);
  return match ? match[1] : "";
}

function buildSeasonLinks(
  metaType: string,
  videos: StremioVideo[],
): Link[] {
  const bySeason = new Map<number, StremioVideo[]>();

  for (const video of videos) {
    if (!video || !video.id) continue;
    const seasonNum =
      typeof video.season === "number" && Number.isFinite(video.season)
        ? video.season
        : 1;
    const list = bySeason.get(seasonNum) || [];
    list.push(video);
    bySeason.set(seasonNum, list);
  }

  const seasonNumbers = Array.from(bySeason.keys()).sort((a, b) => {
    // Keep Specials (season 0) after regular seasons
    if (a === 0 && b !== 0) return 1;
    if (b === 0 && a !== 0) return -1;
    return a - b;
  });

  return seasonNumbers.map((seasonNum) => {
    const episodes = (bySeason.get(seasonNum) || []).slice().sort((a, b) => {
      const epA =
        typeof a.episode === "number"
          ? a.episode
          : typeof a.number === "number"
            ? a.number
            : 0;
      const epB =
        typeof b.episode === "number"
          ? b.episode
          : typeof b.number === "number"
            ? b.number
            : 0;
      return epA - epB;
    });

    return {
      title: seasonNum === 0 ? "Specials" : `Season ${seasonNum}`,
      directLinks: episodes.map((video, idx) => {
        const epNum =
          typeof video.episode === "number"
            ? video.episode
            : typeof video.number === "number"
              ? video.number
              : idx + 1;
        const epTitle =
          (video.title || video.name || "").trim() || `Episode ${epNum}`;
        const formattedTitle =
          /^episode\s+\d+/i.test(epTitle) || /^ep\.?\s*\d+/i.test(epTitle)
            ? epTitle
            : `Episode ${epNum} - ${epTitle}`;

        return {
          title: formattedTitle,
          link: encodeItemLink({
            type: metaType,
            id: video.id,
            title: formattedTitle,
          }),
          type: "series" as const,
          ...(video.overview || video.description
            ? { description: String(video.overview || video.description).trim() }
            : {}),
          ...(isSafeHttpUrl(video.thumbnail)
            ? { image: String(video.thumbnail).trim() }
            : {}),
        };
      }),
    };
  });
}

function resolveVegaType(rawType: string, hasMultipleVideos: boolean): "movie" | "series" {
  const lower = (rawType || "").toLowerCase();
  if (lower === "series" || lower === "tvseries" || lower === "show") {
    return "series";
  }
  if (hasMultipleVideos) {
    return "series";
  }
  return "movie";
}

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  provider?: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  const decoded = decodeItemLink(link);
  if (!decoded) {
    throw new Error("Invalid CNCVerse item link.");
  }

  const baseUrl = await getAddonBaseUrl(providerContext);
  const metaUrl = `${baseUrl}/meta/${encodeURIComponent(decoded.type)}/${encodeURIComponent(decoded.id)}.json`;

  let meta: StremioMeta | null = null;
  try {
    const response = await providerContext.axios.get(metaUrl, {
      timeout: 15000,
      headers: buildRequestHeaders(providerContext),
    });
    const data =
      typeof response.data === "string"
        ? JSON.parse(response.data)
        : response.data;
    if (data && data.meta && typeof data.meta === "object") {
      meta = data.meta as StremioMeta;
    }
  } catch {
    // Some Live TV / direct items don't expose a separate /meta endpoint; fall back cleanly.
    meta = null;
  }

  const effectiveType = meta?.type || decoded.type || "movie";
  const effectiveId = meta?.id || decoded.id;
  const videos = Array.isArray(meta?.videos)
    ? meta!.videos!.filter((v) => v && v.id)
    : [];
  const isSeriesLike = resolveVegaType(effectiveType, videos.length > 1) === "series";

  const title = String(meta?.name || decoded.title || effectiveId).trim();
  const poster = isSafeHttpUrl(meta?.poster)
    ? String(meta!.poster).trim()
    : isSafeHttpUrl(decoded.image)
      ? String(decoded.image).trim()
      : FALLBACK_POSTER;
  const background = isSafeHttpUrl(meta?.background)
    ? String(meta!.background).trim()
    : isSafeHttpUrl(decoded.background)
      ? String(decoded.background).trim()
      : poster;
  const logo = isSafeHttpUrl(meta?.logo)
    ? String(meta!.logo).trim()
    : isSafeHttpUrl(decoded.logo)
      ? String(decoded.logo).trim()
      : undefined;
  const synopsis = String(meta?.description || decoded.description || "").trim();
  const imdbId = extractImdbId(effectiveId) || extractImdbId(decoded.id);
  const rating =
    meta?.imdbRating !== undefined && meta?.imdbRating !== null
      ? String(meta.imdbRating)
      : decoded.imdbRating || undefined;

  let linkList: Link[];
  if (isSeriesLike && videos.length > 0) {
    linkList = buildSeasonLinks(effectiveType, videos);
  } else {
    const streamId = meta?.behaviorHints?.defaultVideoId || effectiveId;
    linkList = [
      {
        title: "Watch",
        quality: "Auto",
        directLinks: [
          {
            title: title || "Play",
            link: encodeItemLink({
              type: effectiveType,
              id: streamId,
              title,
            }),
            type: isSeriesLike ? "series" : "movie",
          },
        ],
      },
    ];
  }

  return {
    title,
    image: background,
    poster,
    ...(logo ? { logo } : {}),
    synopsis,
    imdbId,
    type: isSeriesLike ? "series" : "movie",
    ...(Array.isArray(meta?.genres) && meta!.genres!.length > 0
      ? { tags: meta!.genres!.map(String) }
      : {}),
    ...(Array.isArray(meta?.cast) && meta!.cast!.length > 0
      ? { cast: meta!.cast!.map(String) }
      : {}),
    ...(rating ? { rating } : {}),
    linkList,
  };
};
