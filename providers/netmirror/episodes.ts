import { netMirrorGetEpisodes } from "../netMirrorCommon";
import { EpisodeLink, ProviderContext } from "../types";

export const getEpisodes = async function ({
  url,
  signal,
  providerContext,
}: {
  url: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<EpisodeLink[]> {
  return netMirrorGetEpisodes({
    seasonId: url,
    prefix: "",
    signal,
    providerContext,
  });
};
