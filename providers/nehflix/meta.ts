import { Info, Link, ProviderContext } from "../types";
import { netMirrorGetMeta } from "../netMirrorCommon";
import {
  getBackdropUrl,
  getNehflixConfig,
  getPosterUrl,
  parseLinkPayload,
} from "./api";

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  const { axios, kvStore } = providerContext;
  const { id, title: linkTitle, image: linkImage } = parseLinkPayload(link);

  const fallbackMeta: Info = {
    title: linkTitle || "Unknown",
    synopsis: "",
    image: linkImage || getPosterUrl(id),
    poster: getBackdropUrl(id),
    imdbId: "",
    type: "movie",
    linkList: [
      {
        title: linkTitle || "Movie",
        directLinks: [
          {
            title: linkTitle || "Movie",
            link: `${id}||${encodeURIComponent(linkTitle || "")}`,
            type: "movie",
          },
        ],
      },
    ],
  };

  if (!id) return fallbackMeta;

  try {
    const { baseUrl, headers } = await getNehflixConfig(providerContext);
    const t = Math.floor(Date.now() / 1000);
    const res = await axios.get(`${baseUrl}/post.php?id=${id}&t=${t}`, {
      headers,
      timeout: 10000,
    });
    const data = res.data;

    if (data && data.status !== "n" && data.title) {
      const title = String(data.title || linkTitle || "");
      const synopsis = String(data.desc || "");
      const tags: string[] = [];
      if (data.year) tags.push(String(data.year));
      if (typeof data.genre === "string") {
        data.genre.split(",").forEach((g: string) => {
          const trimmed = g.trim();
          if (trimmed) tags.push(trimmed);
        });
      }
      const cast =
        typeof data.cast === "string"
          ? data.cast
              .split(",")
              .map((c: string) => c.trim())
              .filter(Boolean)
          : [];

      const linkList: Link[] = [];
      let type: "movie" | "series" = "movie";

      if (Array.isArray(data.season) && data.season.length > 0) {
        type = "series";
        for (const s of data.season) {
          const sId = s?.id;
          if (!sId) continue;
          const sLabel = s.s ? `Season ${s.s}` : `Season ${linkList.length + 1}`;
          linkList.push({
            title: sLabel,
            episodesLink: `${sId}||${encodeURIComponent(title)}`,
          });
        }
      } else if (Array.isArray(data.episodes) && data.episodes.length > 0 && data.episodes[0]) {
        type = "series";
        linkList.push({
          title: "Season 1",
          directLinks: data.episodes
            .filter((ep: any) => ep && ep.id)
            .map((ep: any, idx: number) => ({
              title: ep.t ? `E${ep.ep || idx + 1} - ${ep.t}` : `Episode ${idx + 1}`,
              link: `${ep.id}||${encodeURIComponent(title)}`,
              type: "series" as const,
            })),
        });
      } else {
        type = "movie";
        linkList.push({
          title: title || "Movie",
          directLinks: [
            {
              title: title || "Movie",
              link: `${id}||${encodeURIComponent(title)}`,
              type: "movie",
            },
          ],
        });
      }

      return {
        title,
        synopsis,
        image: linkImage || getPosterUrl(id),
        poster: getBackdropUrl(id),
        imdbId: "",
        type,
        tags,
        cast,
        linkList,
      };
    }

    // Fallback to NetMirror mobile auto-unlock if net11.cc returned Invalid User
    const allowFallback =
      (await kvStore?.get<boolean>("fallbackToNetMirror")) ?? true;
    if (allowFallback) {
      const nmMeta = await netMirrorGetMeta({
        link: `${id}||${encodeURIComponent(linkTitle)}`,
        prefix: "",
        providerContext,
      });
      if (nmMeta && nmMeta.title) {
        return {
          ...nmMeta,
          title:
            nmMeta.title !== "Unknown Title"
              ? nmMeta.title
              : linkTitle || nmMeta.title,
          image: linkImage || nmMeta.image,
        };
      }
    }
  } catch (err) {
    console.error("nehflix getMeta error:", err);
  }

  return fallbackMeta;
};
