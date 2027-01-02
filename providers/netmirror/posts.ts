import {
  NetMirrorOtt,
  netMirrorGetPosts,
  netMirrorSearch,
} from "../netMirrorCommon";
import { Post, ProviderContext } from "../types";

function parseOttFilter(
  filter: string,
  defaultOtt: NetMirrorOtt,
): { prefix: NetMirrorOtt; innerFilter: string } {
  const raw = String(filter || "").trim();
  if (raw.startsWith("ott:nf:")) {
    return { prefix: "", innerFilter: raw.slice("ott:nf:".length) || "all" };
  }
  if (raw.startsWith("ott:pv:")) {
    return { prefix: "pv", innerFilter: raw.slice("ott:pv:".length) || "all" };
  }
  if (raw.startsWith("ott:hs:")) {
    return { prefix: "hs", innerFilter: raw.slice("ott:hs:".length) || "all" };
  }
  return { prefix: defaultOtt, innerFilter: raw || "all" };
}

async function getDefaultOtt(
  providerContext: ProviderContext,
): Promise<NetMirrorOtt> {
  try {
    const val = await providerContext?.kvStore?.get<string>("ottPlatform");
    if (val === "pv" || val === "hs" || val === "") return val;
  } catch {}
  return "";
}

export const getPosts = async function ({
  filter,
  page,
  providerValue,
  signal,
  providerContext,
}: {
  filter: string;
  page: number;
  providerValue: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  const defaultOtt = await getDefaultOtt(providerContext);
  const { prefix, innerFilter } = parseOttFilter(filter, defaultOtt);
  return netMirrorGetPosts({
    filter: innerFilter,
    page,
    prefix,
    providerValue,
    signal,
    providerContext,
  });
};

export const getSearchPosts = async function ({
  searchQuery,
  page,
  providerValue,
  signal,
  providerContext,
}: {
  searchQuery: string;
  page: number;
  providerValue: string;
  signal: AbortSignal;
  providerContext: ProviderContext;
}): Promise<Post[]> {
  if (page > 1) return [];
  const defaultOtt = await getDefaultOtt(providerContext);
  return netMirrorSearch({
    searchQuery,
    page,
    prefix: defaultOtt,
    providerValue,
    signal,
    providerContext,
  });
};
