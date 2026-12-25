import { Info, Link, ProviderContext } from "../types";
import { extractRawLinks, fetchSectionRaw } from "./pikashowApi";

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  providerContext: ProviderContext;
}): Promise<Info> {
  try {
    let section = "hollywood";
    let so = "";
    try {
      const parsed = JSON.parse(link);
      if (parsed.section) section = String(parsed.section);
      if (parsed.so !== undefined) so = String(parsed.so);
    } catch {
      so = link;
    }

    const arr = await fetchSectionRaw(providerContext, section);
    const obj =
      arr.find((item: any, idx: number) => {
        const itemSo =
          item?.so !== undefined && item?.so !== null && String(item.so) !== "null"
            ? String(item.so)
            : String(idx);
        return itemSo === so;
      }) || arr[0];

    if (!obj) {
      return {
        title: "",
        synopsis: "",
        image: "",
        imdbId: "",
        type: "movie",
        linkList: [],
      };
    }

    const isTv = section === "series";
    const title = String(obj.t || "Unknown").trim();
    const image = String(obj.c || "").trim();
    const synopsis = String(obj.tg || "").trim();
    const tags = String(obj.g || "")
      .split(/[,/]/)
      .map((s) => s.trim())
      .filter(Boolean);

    const linkList: Link[] = [];

    if (isTv && Array.isArray(obj.detail)) {
      obj.detail.forEach((sObj: any, sIdx: number) => {
        const sDigits = String(sObj?.season || "").replace(/\D/g, "");
        const sNum = sDigits ? parseInt(sDigits, 10) : sIdx + 1;
        const epsArr: any[] = Array.isArray(sObj?.episodes)
          ? sObj.episodes
          : [];
        const directLinks = epsArr.map((eObj: any, eIdx: number) => {
          const eDigits = String(eObj?.e || "").replace(/\D/g, "");
          const eNum = eDigits ? parseInt(eDigits, 10) : eIdx + 1;
          const rawLinks = extractRawLinks(eObj, true);
          return {
            title: `Episode ${eNum}`,
            link: JSON.stringify({
              rawLinks,
              season: String(sNum),
              episode: String(eNum),
            }),
            type: "series" as const,
          };
        });
        if (directLinks.length > 0) {
          linkList.push({
            title: `Season ${sNum}`,
            directLinks,
          });
        }
      });
    } else {
      const rawLinks = extractRawLinks(obj, false);
      linkList.push({
        title: "Movie",
        directLinks: [
          {
            title,
            link: JSON.stringify({
              rawLinks,
              season: "0",
              episode: "0",
            }),
            type: "movie",
          },
        ],
      });
    }

    return {
      title,
      synopsis,
      image,
      poster: image,
      imdbId: "",
      type: isTv ? "series" : "movie",
      tags,
      linkList,
    };
  } catch (err) {
    console.error("PikaShow getMeta error:", err);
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
