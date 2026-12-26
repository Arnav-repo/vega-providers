import { ProviderContext, Stream } from "../types";
import {
  KV_KEYS,
  StremioStream,
  buildRequestHeaders,
  buildStreamDrm,
  decodeItemLink,
  detectStreamQuality,
  detectStreamType,
  extractStreamHeaders,
  formatServerLabel,
  getAddonBaseUrl,
  isSafeHttpUrl,
  mapSubtitles,
  sortStreams,
} from "./common";

export const getStream = async function ({
  link,
  type,
  signal,
  providerContext,
  isDownload,
}: {
  link: string;
  type: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> {
  const decoded = decodeItemLink(link);
  const streamType = decoded?.type || type || "movie";
  const streamId = decoded?.id;
  if (!streamId) {
    throw new Error("Invalid CNCVerse stream link.");
  }

  const baseUrl = await getAddonBaseUrl(providerContext, signal);
  const streamUrl = `${baseUrl}/stream/${encodeURIComponent(streamType)}/${encodeURIComponent(streamId)}.json`;

  const response = await providerContext.axios.get(streamUrl, {
    timeout: 20000,
    signal,
    headers: buildRequestHeaders(providerContext),
  });

  const data =
    typeof response.data === "string"
      ? JSON.parse(response.data)
      : response.data;
  const rawStreams: StremioStream[] = Array.isArray(data?.streams)
    ? data.streams
    : [];

  let preferredQuality = "auto";
  try {
    const savedQuality = await providerContext.kvStore?.get<string>(
      KV_KEYS.preferredQuality,
    );
    if (savedQuality) preferredQuality = savedQuality;
  } catch {
    // Default to auto
  }

  const results: Stream[] = [];
  const seenUrls = new Set<string>();

  for (let i = 0; i < rawStreams.length; i++) {
    const entry = rawStreams[i];
    if (!entry || typeof entry !== "object") continue;

    // Skip donation/external web links and non-HTTP items (ytId/infoHash only)
    if (entry.externalUrl && !entry.url) continue;
    if (!isSafeHttpUrl(entry.url)) continue;

    const mediaUrl = String(entry.url).trim();
    if (seenUrls.has(mediaUrl)) continue;
    seenUrls.add(mediaUrl);

    const drm = buildStreamDrm(entry);
    // DRM streams are playback-only; omit them when Vega requests download streams.
    if (isDownload && drm) continue;

    const headers = extractStreamHeaders(entry);
    const subtitles = mapSubtitles(entry.subtitles);
    const streamItem: Stream = {
      server: formatServerLabel(entry, results.length),
      link: mediaUrl,
      type: detectStreamType(mediaUrl, entry),
      quality: detectStreamQuality(entry),
      ...(headers ? { headers } : {}),
      ...(subtitles ? { subtitles } : {}),
      ...(drm ? { drm } : {}),
    };

    results.push(streamItem);
  }

  return sortStreams(results, preferredQuality, Boolean(isDownload));
};
