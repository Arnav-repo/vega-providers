import { Info, Link, ProviderContext } from "../types";

const BASE_URL = "https://anifam.net";

const API_HEADERS = {
  accept: "application/json",
  "x-app-version": "20",
  "x-app-platform": "android",
  "user-agent": "okhttp/4.12.0",
};

function fullUrl(path?: string | null): string {
  if (!path) return "";
  if (path.startsWith("http")) return path;
  return `${BASE_URL}${path.startsWith("/") ? "" : "/"}${path}`;
}

function isTruthy(val: any): boolean {
  if (typeof val === "boolean") return val;
  if (typeof val === "number") return val !== 0;
  if (typeof val === "string") return val.toLowerCase() === "true" || val === "1";
  return false;
}

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  const { axios } = providerContext;
  try {
    const id = link.replace(/^anifam_/, "").trim();
    const [detailRes, episodesRes] = await Promise.all([
      axios.get(`${BASE_URL}/api/v1/app/anime/${id}`, { headers: API_HEADERS }),
      axios.get(`${BASE_URL}/api/v1/app/anime/${id}/episodes`, {
        headers: API_HEADERS,
      }),
    ]);

    const detail = detailRes.data || {};
    const episodes: any[] = Array.isArray(episodesRes.data?.data)
      ? episodesRes.data.data
      : [];

    const title =
      detail.title?.trim() ||
      detail.title_jp?.trim() ||
      detail.title_romaji?.trim() ||
      `Anime #${id}`;
    const image = fullUrl(detail.poster || detail.banner);
    const poster = fullUrl(detail.banner || detail.poster);
    const synopsis = detail.synopsis || "";
    const isMovie =
      typeof detail.type === "string" &&
      detail.type.toLowerCase() === "movie" &&
      episodes.length <= 1;

    const subEpisodes = episodes.filter(
      (ep) => ep.has_sub === undefined || ep.has_sub === null || isTruthy(ep.has_sub)
    );
    const dubEpisodes = episodes.filter((ep) => isTruthy(ep.has_dub));

    const linkList: Link[] = [];

    if (subEpisodes.length > 0) {
      linkList.push({
        title: isMovie ? "Movie (Sub)" : "Sub",
        directLinks: subEpisodes.map((ep) => {
          const epNum = ep.number != null ? Math.floor(Number(ep.number)) : 1;
          const epTitle = ep.title?.trim()
            ? `Ep ${epNum}: ${ep.title.trim()}`
            : `Episode ${epNum}`;
          return {
            title: isMovie ? `${title} (Sub)` : epTitle,
            link: JSON.stringify({ episodeId: ep.id, track: "sub" }),
            type: isMovie ? "movie" : "series",
          };
        }),
      });
    }

    if (dubEpisodes.length > 0) {
      linkList.push({
        title: isMovie ? "Movie (Dub)" : "Dub",
        directLinks: dubEpisodes.map((ep) => {
          const epNum = ep.number != null ? Math.floor(Number(ep.number)) : 1;
          const epTitle = ep.title?.trim()
            ? `Ep ${epNum}: ${ep.title.trim()}`
            : `Episode ${epNum}`;
          return {
            title: isMovie ? `${title} (Dub)` : epTitle,
            link: JSON.stringify({ episodeId: ep.id, track: "dub" }),
            type: isMovie ? "movie" : "series",
          };
        }),
      });
    }

    const tags = Array.isArray(detail.genres)
      ? detail.genres.map((g: any) => g.name).filter(Boolean)
      : [];
    const cast = Array.isArray(detail.characters)
      ? detail.characters.map((c: any) => c.name).filter(Boolean).slice(0, 15)
      : [];

    return {
      title,
      synopsis,
      image,
      poster,
      imdbId: "",
      type: isMovie ? "movie" : "series",
      rating: detail.score ? String(Number(detail.score).toFixed(1)) : undefined,
      tags,
      cast,
      linkList,
    };
  } catch (err) {
    console.error("AniFam getMeta error:", err);
    return {
      title: "",
      synopsis: "",
      image: "",
      imdbId: "",
      type: "series",
      linkList: [],
    };
  }
};
