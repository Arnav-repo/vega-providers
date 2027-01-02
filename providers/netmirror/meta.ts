import { netMirrorGetMeta } from "../netMirrorCommon";
import { Info, ProviderContext } from "../types";

export const getMeta = async function ({
  link,
  providerContext,
}: {
  link: string;
  signal?: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Info> {
  return netMirrorGetMeta({
    link,
    prefix: "",
    providerContext,
  });
};
