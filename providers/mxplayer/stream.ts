import { ProviderContext, Stream } from "../types";
import {
  buildWebApiUrl,
  MX_HEADERS,
  mxGetJson,
  parseStreamUrls,
} from "./mxplayerApi";

export const getStream = async function ({
  link,
  signal,
  providerContext,
}: {
  link: string;
  type: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> {
  try {
    let id = link;
    let itemType = "movie";
    let hls: string | null = null;
    let dash: string | null = null;

    try {
      const parsed = JSON.parse(link);
      if (parsed.id) id = String(parsed.id);
      if (parsed.type) itemType = String(parsed.type);
      if (parsed.hls) hls = parsed.hls;
      if (parsed.dash) dash = parsed.dash;
    } catch {
      // raw id
    }

    if (!hls && !dash) {
      const detailJson =
        (await mxGetJson(
          providerContext,
          buildWebApiUrl("/detail/video", { type: itemType, id }),
          signal
        ).catch(() => null)) ||
        (await mxGetJson(
          providerContext,
          buildWebApiUrl("/detail/video", { type: "video", id }),
          signal
        ).catch(() => null));
      const data = detailJson?.data || detailJson || {};
      const parsed = parseStreamUrls(data.stream);
      hls = parsed.hls;
      dash = parsed.dash;
    }

    const streams: Stream[] = [];
    if (hls) {
      streams.push({
        server: "MX Player HLS",
        link: hls,
        type: "m3u8",
        quality: "Auto",
        headers: {
          Referer: MX_HEADERS.Referer,
          "User-Agent": MX_HEADERS["User-Agent"],
        },
      });
    }
    if (dash) {
      streams.push({
        server: "MX Player DASH",
        link: dash,
        type: "mpd",
        quality: "Auto",
        headers: {
          Referer: MX_HEADERS.Referer,
          "User-Agent": MX_HEADERS["User-Agent"],
        },
      });
    }

    return streams;
  } catch (err) {
    console.error("MX Player getStream error:", err);
    return [];
  }
};
