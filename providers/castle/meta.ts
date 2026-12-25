import { Info, Link, ProviderContext } from "../types";
import { castleGet } from "./castleApi";

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    const cleanId = link.replace(/^castle_/, "").trim();
    const json = await castleGet(providerContext, "film-api/v1.9.9/movie", {
      movieId: cleanId,
    });
    const data = json?.data || {};

    const title = String(data.title || data.name || "Unknown").trim();
    const image =
      data.coverVerticalImage || data.coverImage || data.coverHorizontalImage || "";
    const poster = data.coverHorizontalImage || image;
    const synopsis = data.briefIntroduction || data.introduction || "";
    const movieType = Number(data.movieType ?? 2);
    const isTv = movieType === 1 || movieType === 3 || movieType === 5;

    const tags = Array.isArray(data.tags)
      ? data.tags.map((t: any) => t?.name || t).filter(Boolean)
      : [];
    const cast = Array.isArray(data.actors)
      ? data.actors.slice(0, 10).map((a: any) => a?.name).filter(Boolean)
      : [];

    const episodes: any[] = Array.isArray(data.episodes) ? data.episodes : [];
    const seasons: any[] = Array.isArray(data.seasons) ? data.seasons : [];

    const linkList: Link[] = [];

    if (seasons.length > 0) {
      let matchedCurrent = false;
      for (let i = 0; i < seasons.length; i++) {
        const s = seasons[i];
        const sNum = s.number ?? i + 1;
        const sMovieId = String(s.movieId || cleanId);
        const isCurrent =
          (!matchedCurrent && sMovieId === cleanId) ||
          (!matchedCurrent &&
            i === 0 &&
            episodes.length > 0 &&
            !seasons.some((x: any) => String(x.movieId) === cleanId));

        if (isCurrent && episodes.length > 0) {
          matchedCurrent = true;
          linkList.push({
            title: `Season ${sNum}`,
            directLinks: episodes.map((ep: any, idx: number) => {
              const epNum = ep.number ?? idx + 1;
              return {
                title: ep.title?.trim() || `Episode ${epNum}`,
                link: JSON.stringify({
                  movieId: sMovieId,
                  episodeId: String(ep.id || sMovieId),
                }),
                type: isTv ? "series" : "movie",
              };
            }),
          });
        } else {
          linkList.push({
            title: `Season ${sNum}`,
            episodesLink: JSON.stringify({
              movieId: sMovieId,
              isTv,
            }),
          });
        }
      }
    } else if (episodes.length > 0) {
      linkList.push({
        title: isTv ? "Season 1" : "Movie",
        directLinks: episodes.map((ep: any, idx: number) => {
          const epNum = ep.number ?? idx + 1;
          return {
            title: isTv ? ep.title?.trim() || `Episode ${epNum}` : title,
            link: JSON.stringify({
              movieId: cleanId,
              episodeId: String(ep.id || cleanId),
            }),
            type: isTv ? "series" : "movie",
          };
        }),
      });
    } else {
      linkList.push({
        title: isTv ? "Season 1" : "Movie",
        directLinks: [
          {
            title,
            link: JSON.stringify({
              movieId: cleanId,
              episodeId: cleanId,
            }),
            type: isTv ? "series" : "movie",
          },
        ],
      });
    }

    return {
      title,
      synopsis,
      image,
      poster,
      imdbId: "",
      type: isTv ? "series" : "movie",
      rating: data.score ? String(Number(data.score).toFixed(1)) : undefined,
      tags,
      cast,
      linkList,
    };
  } catch (err) {
    console.error("Castle getMeta error:", err);
    return {
      title: "",
      synopsis: "",
      image: "",
      imdbId: "",
      type: "movie",
      linkList: [],
    };
  }
};
