import { EpisodeLink, ProviderContext } from "../types";
import { netMirrorGetEpisodes } from "../netMirrorCommon";
import { getNehflixPrimeConfig } from "./api";

export const getEpisodes = async function ({
  url,
  providerContext,
}: {
  url: string;
  providerContext: ProviderContext;
}): Promise<EpisodeLink[]> {
  const { axios, kvStore } = providerContext;
  const parts = url.split("|");
  const seasonId = parts[0] || "";
  const title = parts[2] ? decodeURIComponent(parts[2]) : "";
  if (!seasonId) return [];

  try {
    const { baseUrl, headers } = await getNehflixPrimeConfig(providerContext);
    const episodes: EpisodeLink[] = [];
    let page = 1;
    let hasMore = true;

    while (hasMore && page <= 20) {
      const t = Math.floor(Date.now() / 1000);
      const res = await axios.get(
        `${baseUrl}/pv/episodes.php?s=${seasonId}&t=${t}&page=${page}`,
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
          link: `${ep.id}|pv|${encodeURIComponent(title || ep.t || "")}`,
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
        prefix: "pv",
        providerContext,
      });
    }
  } catch (err) {
    console.error("nehflixPrime getEpisodes error:", err);
  }

  return [];
};
