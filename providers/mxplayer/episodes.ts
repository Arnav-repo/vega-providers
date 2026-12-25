import { EpisodeLink, ProviderContext } from "../types";
import {
  buildWebApiUrl,
  extractImages,
  mxGetJson,
  parseStreamUrls,
} from "./mxplayerApi";

export const getEpisodes = async function ({
  url,
  providerContext,
}: {
  url: string;
  providerContext: ProviderContext;
}): Promise<EpisodeLink[]> {
  try {
    let seasonId = url;
    try {
      const parsed = JSON.parse(url);
      if (parsed.seasonId) seasonId = String(parsed.seasonId);
    } catch {
      // raw seasonId
    }

    const episodes: EpisodeLink[] = [];
    let nextCursor = "";

    for (let page = 0; page < 4; page++) {
      const query: Record<string, string> = {
        type: "season",
        id: seasonId,
        sortOrder: "0",
      };
      if (nextCursor) {
        for (const pair of nextCursor.split("&")) {
          const idx = pair.indexOf("=");
          if (idx > 0) {
            query[decodeURIComponent(pair.slice(0, idx))] = decodeURIComponent(
              pair.slice(idx + 1)
            );
          }
        }
      }

      const root = await mxGetJson(
        providerContext,
        buildWebApiUrl("/detail/tab/tvshowepisodes", query)
      );
      const payload = root?.data || root || {};
      const items: any[] = Array.isArray(payload.items) ? payload.items : [];

      for (const ep of items) {
        const epId = String(ep.id || "");
        const epNo = ep.episodeNo || ep.episode_number || episodes.length + 1;
        const epTitle = ep.title?.trim() || `Episode ${epNo}`;
        const { backdrop } = extractImages(ep);
        const { hls, dash } = parseStreamUrls(ep.stream);

        episodes.push({
          title: `${epNo}. ${epTitle}`,
          link: JSON.stringify({
            id: epId,
            type: ep.type || "episode",
            hls,
            dash,
          }),
          image: backdrop || undefined,
        });
      }

      const nextToken = payload.next;
      if (!nextToken || nextToken === "null") break;
      nextCursor = String(nextToken);
    }

    return episodes;
  } catch (err) {
    console.error("MX Player getEpisodes error:", err);
    return [];
  }
};
