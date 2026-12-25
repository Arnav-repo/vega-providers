import { EpisodeLink, ProviderContext } from "../types";
import { netMirrorGetEpisodes } from "../netMirrorCommon";
import { getNehflixConfig, parseLinkPayload } from "./api";

export const getEpisodes = async function ({
  url,
  providerContext,
}: {
  url: string;
  providerContext: ProviderContext;
}): Promise<EpisodeLink[]> {
  const { axios, kvStore } = providerContext;
  const { id: seasonId, title } = parseLinkPayload(url);
  if (!seasonId) return [];

  try {
    const { baseUrl, headers } = await getNehflixConfig(providerContext);
    const episodes: EpisodeLink[] = [];
    let page = 1;
    let hasMore = true;

    while (hasMore && page <= 20) {
      const t = Math.floor(Date.now() / 1000);
      const res = await axios.get(
        `${baseUrl}/episodes.php?s=${seasonId}&t=${t}&page=${page}`,
        { headers, timeout: 10000 }
      );
      const data = res.data;

      if (data?.status === "n") {
        break;
      }

      const list = Array.isArray(data?.episodes) ? data.episodes : [];
      for (const ep of list) {
        if (!ep?.id) continue;
        const epNum = ep.ep ? `E${ep.ep}` : `E${episodes.length + 1}`;
        const epTitle = ep.t ? `${epNum} - ${ep.t}` : epNum;
        episodes.push({
          title: epTitle,
          link: `${ep.id}||${encodeURIComponent(title || ep.t || "")}`,
        });
      }

      if (data?.nextPageShow === 1 && data?.nextPage) {
        page = Number(data.nextPage);
      } else {
        hasMore = false;
      }
    }

    if (episodes.length > 0) {
      return episodes;
    }

    const allowFallback =
      (await kvStore?.get<boolean>("fallbackToNetMirror")) ?? true;
    if (allowFallback) {
      return await netMirrorGetEpisodes({
        seasonId,
        prefix: "",
        providerContext,
      });
    }
  } catch (err) {
    console.error("nehflix getEpisodes error:", err);
  }

  return [];
};
