import { ProviderContext, Stream } from "../types";

const BASE_URL = "https://hicine.one";

const headers = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  Referer: BASE_URL + "/",
};

interface HostEntry {
  id?: string;
  name?: string;
  k: string;
}

interface DlOption {
  id?: string;
  name?: string;
  kind?: string;
  k?: string;
  ks?: string;
}

function guessStreamType(url: string): string {
  if (/\.m3u8(\?|$)/i.test(url)) return "m3u8";
  if (/\.mkv(\?|$)/i.test(url)) return "mkv";
  if (/\.webm(\?|$)/i.test(url)) return "webm";
  return "mp4";
}

function isDirectMediaUrl(url: string): boolean {
  return /\.(mkv|mp4|m3u8|webm)(\?|$)/i.test(url);
}

export const getStream = async function ({
  link,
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
  try {
    const { axios } = providerContext;
    let hosts: HostEntry[] = [];

    if (link.startsWith("hosts:")) {
      hosts = JSON.parse(link.slice(6));
    } else {
      const groupKey = link.startsWith("group:") ? link.slice(6) : link;
      const gRes = await axios.get(
        `${BASE_URL}/hapi/g?k=${encodeURIComponent(groupKey)}`,
        { headers, signal }
      );
      hosts = gRes.data?.items?.[0]?.hosts || [];
    }

    const streams: Stream[] = [];
    const seenUrls = new Set<string>();

    const addStream = (server: string, url: string) => {
      const clean = String(url || "").trim();
      if (!clean || seenUrls.has(clean)) return;
      seenUrls.add(clean);
      streams.push({
        server,
        link: clean,
        type: guessStreamType(clean),
      });
    };

    for (const host of hosts) {
      if (!host?.k) continue;

      let dlData: any;
      try {
        const dlRes = await axios.get(
          `${BASE_URL}/hapi/dl?k=${encodeURIComponent(host.k)}`,
          { headers, signal }
        );
        dlData = dlRes.data;
      } catch {
        continue;
      }

      if (!dlData || dlData.error || !Array.isArray(dlData.options)) {
        continue;
      }

      const hostName = host.name || host.id || "Server";

      for (const opt of dlData.options as DlOption[]) {
        const optName = opt.name || opt.id || "Direct";
        const key = opt.ks || opt.k;
        if (!key) continue;

        if (opt.kind === "direct") {
          try {
            const goRes = await axios.get(
              `${BASE_URL}/hapi/go?k=${encodeURIComponent(key)}&m=u`,
              { headers, signal }
            );
            if (goRes.data?.url) {
              addStream(`${hostName} - ${optName}`, goRes.data.url);
            }
          } catch {
            // ignore individual option failure
          }

          if (opt.ks && !isDownload) {
            try {
              const stRes = await axios.get(
                `${BASE_URL}/hapi/stream?k=${encodeURIComponent(opt.ks)}`,
                { headers, signal }
              );
              if (stRes.data?.gw && stRes.data?.t) {
                const relayUrl = `${String(stRes.data.gw).replace(/\/$/, "")}/?t=${encodeURIComponent(stRes.data.t)}`;
                addStream(`${hostName} - ${optName} (Relay)`, relayUrl);
              }
            } catch {
              // ignore relay failure
            }
          }
        } else if (opt.id === "pixel" && opt.k) {
          try {
            const goRes = await axios.get(
              `${BASE_URL}/hapi/go?k=${encodeURIComponent(opt.k)}&m=u`,
              { headers, signal }
            );
            const pUrl = String(goRes.data?.url || "");
            if (pUrl.includes("pixeldrain")) {
              addStream(
                `${hostName} - ${optName}`,
                pUrl.replace("/u/", "/api/file/")
              );
            }
          } catch {
            // ignore pixeldrain failure
          }
        } else if (opt.kind === "page" && opt.k) {
          try {
            const goRes = await axios.get(
              `${BASE_URL}/hapi/go?k=${encodeURIComponent(opt.k)}&m=u`,
              { headers, signal }
            );
            const pageUrl = String(goRes.data?.url || "").trim();
            if (!pageUrl) continue;
            if (pageUrl.includes("pixeldrain") && pageUrl.includes("/u/")) {
              addStream(
                `${hostName} - ${optName}`,
                pageUrl.replace("/u/", "/api/file/")
              );
            } else if (isDirectMediaUrl(pageUrl)) {
              addStream(`${hostName} - ${optName}`, pageUrl);
            }
          } catch {
            // ignore individual page option failure
          }
        }
      }
    }

    return streams;
  } catch (err: any) {
    console.error("Hicine getStream error:", err?.message || err);
    return [];
  }
};
