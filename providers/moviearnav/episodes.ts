import { EpisodeLink, ProviderContext } from "../types";
import { mobileRequest } from "./api";

export const getEpisodes = async function ({
  url,
  signal,
  providerContext,
}: {
  url: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<EpisodeLink[]> {
  try {
    let payload: {
      subjectId: string;
      se: number;
      maxEp?: number;
      detailPath?: string;
    };

    try {
      payload = JSON.parse(url);
    } catch {
      return [];
    }

    const { subjectId, se, detailPath = "" } = payload;
    let maxEp = Number(payload.maxEp || 0);

    if (!maxEp && subjectId) {
      const seasonRes = await mobileRequest(
        providerContext,
        "GET",
        `/wefeed-mobile-bff/subject-api/season-info?subjectId=${encodeURIComponent(subjectId)}`,
        undefined,
        signal
      );
      const seasons = Array.isArray(seasonRes?.data?.seasons)
        ? seasonRes.data.seasons
        : [];
      const found = seasons.find((s: any) => Number(s?.se) === Number(se));
      maxEp = Number(found?.maxEp || 0);
    }

    const episodes: EpisodeLink[] = [];
    for (let ep = 1; ep <= maxEp; ep++) {
      episodes.push({
        title: `Episode ${ep}`,
        link: JSON.stringify({
          subjectId,
          se,
          ep,
          detailPath,
        }),
      });
    }

    return episodes;
  } catch (err: any) {
    console.error("MovieBox getEpisodes error:", err?.message || err);
    return [];
  }
};
