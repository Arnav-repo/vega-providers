import { EpisodeLink, ProviderContext } from "../types";
import { castleGet } from "./castleApi";

export const getEpisodes = async function ({
  url,
  providerContext,
}: {
  url: string;
  providerContext: ProviderContext;
}): Promise<EpisodeLink[]> {
  try {
    let movieId = url;
    try {
      const parsed = JSON.parse(url);
      if (parsed.movieId) movieId = String(parsed.movieId);
    } catch {
      // use raw url as movieId
    }

    const json = await castleGet(providerContext, "film-api/v1.9.9/movie", {
      movieId,
    });
    const episodes: any[] = Array.isArray(json?.data?.episodes)
      ? json.data.episodes
      : [];

    return episodes.map((ep: any, idx: number) => {
      const epNum = ep.number ?? idx + 1;
      return {
        title: ep.title?.trim() || `Episode ${epNum}`,
        link: JSON.stringify({
          movieId,
          episodeId: String(ep.id || movieId),
        }),
        image: ep.coverImage || undefined,
      };
    });
  } catch (err) {
    console.error("Castle getEpisodes error:", err);
    return [];
  }
};
