import { Info, Link, ProviderContext } from "../types";
import {
  buildWebApiUrl,
  extractImages,
  mxGetJson,
  parseStreamUrls,
} from "./mxplayerApi";

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    let rawId = link;
    let itemType = "movie";
    let fallbackTitle = "";
    let fallbackImage = "";
    try {
      const parsed = JSON.parse(link);
      if (parsed.id) rawId = String(parsed.id);
      if (parsed.type) itemType = String(parsed.type).toLowerCase();
      if (parsed.title) fallbackTitle = String(parsed.title);
      if (parsed.image) fallbackImage = String(parsed.image);
    } catch {
      rawId = link.replace(/^mxplayer_/, "").trim();
    }

    const isSeasonItem = itemType === "season";
    const isTv =
      itemType === "tvshow" ||
      itemType === "show" ||
      itemType === "series" ||
      isSeasonItem;

    const detailJson = !isTv
      ? (await mxGetJson(
          providerContext,
          buildWebApiUrl("/detail/video", { type: itemType, id: rawId })
        ).catch(() => null)) ||
        (await mxGetJson(
          providerContext,
          buildWebApiUrl("/detail/video", { type: "movie", id: rawId })
        ).catch(() => null))
      : null;

    const data = detailJson?.data || detailJson || {};
    const title = String(data.title || data.name || fallbackTitle || "Unknown").trim();
    const extracted = extractImages(data);
    const poster = extracted.poster || fallbackImage;
    const backdrop = extracted.backdrop || poster;
    const synopsis = data.description || "";
    const tags = Array.isArray(data.genres) ? data.genres : [];

    const linkList: Link[] = [];

    if (isSeasonItem) {
      linkList.push({
        title: "Season 1",
        episodesLink: JSON.stringify({ seasonId: rawId }),
      });
    } else if (isTv) {
      const seasonsRoot = await mxGetJson(
        providerContext,
        buildWebApiUrl("/detail/tab/tvshowseasons", {
          type: "tvshow",
          id: rawId,
        })
      ).catch(() => null);
      const seasonsPayload = seasonsRoot?.data || seasonsRoot || {};
      const seasonItems: any[] = Array.isArray(seasonsPayload.items)
        ? seasonsPayload.items
        : [];

      if (seasonItems.length > 0) {
        for (let i = 0; i < seasonItems.length; i++) {
          const s = seasonItems[i];
          const sId = String(s.id || "");
          if (!sId) continue;
          const sNum = s.seasonNo || s.season_no || i + 1;
          linkList.push({
            title: s.title || `Season ${sNum}`,
            episodesLink: JSON.stringify({ seasonId: sId }),
          });
        }
      } else {
        const fv = data.firstVideo;
        linkList.push({
          title: "Season 1",
          directLinks: [
            {
              title: "Episode 1",
              link: JSON.stringify({
                id: fv?.id || rawId,
                type: fv?.type || "episode",
              }),
              type: "series",
            },
          ],
        });
      }
    } else {
      const { hls, dash } = parseStreamUrls(data.stream);
      linkList.push({
        title: "Movie",
        directLinks: [
          {
            title,
            link: JSON.stringify({
              id: rawId,
              type: itemType,
              hls,
              dash,
            }),
            type: "movie",
          },
        ],
      });
    }

    return {
      title,
      synopsis,
      image: poster,
      poster: backdrop,
      imdbId: "",
      type: isTv ? "series" : "movie",
      tags,
      linkList,
    };
  } catch (err) {
    console.error("MX Player getMeta error:", err);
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
