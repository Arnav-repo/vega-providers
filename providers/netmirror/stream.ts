import { netMirrorGetStream } from "../netMirrorCommon";
import { ProviderContext, Stream } from "../types";

export const getStream = async function ({
  link,
  type,
  signal,
  providerContext,
  isDownload,
}: {
  link: string;
  type?: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
  isDownload?: boolean;
}): Promise<Stream[]> {
  return netMirrorGetStream({
    id: link,
    type,
    prefix: "",
    signal,
    providerContext,
    isDownload,
  });
};
