import { EpisodeLink, ProviderContext } from "../types";
import { throwProviderError } from "../providerErrors";
import {
  enrichCinemetaEpisodes,
  getCinemetaMeta,
  readCinemetaContext,
} from "../getCinemetaMeta";
import { enrichEpisodesWithSkipTimings } from "../theintrodb";

const headers = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36 Edg/149.0.0.0",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  Pragma: "no-cache",
  "Cache-Control": "no-cache",
};

async function getWithWAF(
  url: string,
  axios: any,
  openWebView: any,
  reqHeaders: Record<string, string>,
): Promise<any> {
  const baseUrl = url.split("/").slice(0, 3).join("/");
  try {
    return await axios.get(url, {
      headers: { ...reqHeaders, Referer: baseUrl },
    });
  } catch (error: any) {
    if (error.response?.status === 403 && openWebView) {
      const wafResult = await openWebView(baseUrl, {
        title: "Solve the captcha below and click done",
        description: "Required to bypass anti-bot protection.",
        headers: { ...reqHeaders, Referer: baseUrl },
        waitForCookie: "cf_clearance",
      });
      return await axios.get(url, {
        headers: {
          ...reqHeaders,
          Referer: baseUrl,
          Cookie: wafResult.cookies || wafResult.cookie,
        },
      });
    }
    throw error;
  }
}

export const getEpisodes = async function ({
  url,
  providerContext,
}: {
  url: string;
  providerContext: ProviderContext;
}): Promise<EpisodeLink[]> {
  try {
    const { axios, cheerio, openWebView } = providerContext;
    const context = readCinemetaContext(url);
    const res = await getWithWAF(
      context.requestUrl,
      axios,
      openWebView,
      headers,
    );
    const $ = cheerio.load(res.data);
    const episodes: EpisodeLink[] = [];

    let epCount = 1;
    $("a.dl-btn").each((_, el) => {
      const href = $(el).attr("href");
      if (href) {
        episodes.push({
          title: `Episode ${epCount}`,
          link: href,
        });
        epCount++;
      }
    });

    const quickDownload = await providerContext.kvStore?.get<boolean>("kmMovies_quickDownload");
    if (!context.imdbId || !context.season) {
      return episodes.map((e) => ({
        ...e,
        quickDownload: quickDownload ?? true,
      }));
    }

    let enriched = episodes;
    try {
      const cinemeta = await getCinemetaMeta(
        context.imdbId,
        "series",
        providerContext,
      );
      if (cinemeta) {
        enriched = enrichCinemetaEpisodes(
          episodes,
          cinemeta.videos || [],
          context.season,
        );
      }
    } catch (e) {
      console.warn("KMMovies: Cinemeta episode lookup failed", e);
    }

    const skipTimings = await providerContext.kvStore?.get<boolean>("kmMovies_skipTimings");
    if (skipTimings ?? true) {
      try {
        enriched = await enrichEpisodesWithSkipTimings(
          enriched,
          context.imdbId,
          context.season,
          providerContext,
        );
      } catch (e) {
        console.warn("KMMovies: Skip timings lookup failed", e);
      }
    }
    return enriched.map((e) => ({
      ...e,
      quickDownload: quickDownload ?? true,
    }));
  } catch (err) {
    throwProviderError("KMMovies", "episodes", err);
  }
};
