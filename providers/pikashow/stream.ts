import { ProviderContext, Stream } from "../types";

const WEBVIEW_UA =
  "Mozilla/5.0 (Linux; Android 13; sdk_gphone_x86_64 Build/TE1A.220922.010; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/103.0.5060.71 Mobile Safari/537.36";
const SAFARI_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 13_5_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/13.1.1 Mobile/15E148 Safari/604.1";

function rewriteEmbedHost(url: string, targetHost: string): string {
  return url
    .replace(/https?:\/\/fuckhimfuckyou\.com/gi, targetHost)
    .replace(/https?:\/\/awsindstream\.com/gi, targetHost)
    .replace(/https?:\/\/quske451vub\.com/gi, targetHost)
    .replace(/https?:\/\/hetka452fer\.com/gi, targetHost);
}

function extractPlayerConfig(html: string): { key?: string; file?: string } | null {
  const patterns = [
    /let\s+p3\s*=\s*(\{[\s\S]*?\});/,
    /var\s+p3\s*=\s*(\{[\s\S]*?\});/,
    /pcData\s*=\s*(\{[\s\S]*?\});/,
    /new\s+HDVBPlayer\s*\(\s*(\{[\s\S]*?\})\s*\)/,
  ];
  for (const pat of patterns) {
    const m = html.match(pat);
    if (m?.[1]) {
      try {
        return JSON.parse(m[1]);
      } catch {
        // try next
      }
    }
  }
  return null;
}

async function postPlaylistToken(
  providerContext: ProviderContext,
  origin: string,
  embedUrl: string,
  csrfKey: string,
  tokenOrUrl: string,
  signal?: AbortSignal
): Promise<string | null> {
  const { axios } = providerContext;
  const clean = tokenOrUrl.replace(/^\/+/, "");
  const candidates = tokenOrUrl.startsWith("http")
    ? [tokenOrUrl]
    : clean.startsWith("playlist/") && clean.endsWith(".txt")
      ? [`${origin}/${clean}`]
      : clean.startsWith("playlist/")
        ? [`${origin}/${clean}`, `${origin}/${clean}.txt`]
        : clean.endsWith(".txt")
          ? [`${origin}/playlist/${clean}`]
          : [`${origin}/playlist/${clean}.txt`, `${origin}/playlist/${clean}`];

  for (const url of candidates) {
    try {
      const res = await axios.post(url, "", {
        headers: {
          "User-Agent": WEBVIEW_UA,
          Origin: origin,
          Referer: embedUrl,
          "X-CSRF-TOKEN": csrfKey,
        },
        responseType: "text",
        signal,
      });
      const text = String(res.data || "").trim();
      if (text) return text;
    } catch {
      // try next
    }
  }
  return null;
}

async function resolveStreamtape(
  providerContext: ProviderContext,
  rawUrl: string,
  signal?: AbortSignal
): Promise<Stream[]> {
  const { axios } = providerContext;
  const candidates = Array.from(
    new Set([
      rawUrl.replace(/streamtape\.com/gi, "streamtape.site"),
      rawUrl,
    ])
  );
  const tokenRegex =
    /document\.getElementById\(['"](?:robotlink|norobotlink)['"]\)\.innerHTML\s*=\s*['"]([^'"]+)['"]\s*\+\s*\(['"]([^'"]+)['"]\)(?:\.substring\((\d+)\))?/;

  for (const pageUrl of candidates) {
    try {
      const res = await axios.get(pageUrl, {
        headers: { "User-Agent": WEBVIEW_UA },
        signal,
      });
      const html = String(res.data || "");
      const m = html.match(tokenRegex);
      if (!m) continue;
      const part1 = m[1];
      const part2 = m[2];
      const subIdx = m[3] ? parseInt(m[3], 10) : 0;
      let videoUrl = (part1 + part2.slice(subIdx)).trim();
      if (videoUrl.startsWith("//")) videoUrl = `https:${videoUrl}`;
      else if (videoUrl.startsWith("/"))
        videoUrl = `https://streamtape.site${videoUrl}`;
      if (videoUrl.startsWith("http")) {
        return [
          {
            server: "Streamtape",
            link: `${videoUrl}&stream=1`,
            type: "mp4",
            quality: "Auto",
            headers: { "User-Agent": WEBVIEW_UA },
          },
        ];
      }
    } catch {
      // ignore
    }
  }
  return [];
}

function collectTracksRecursive(
  arr: any[],
  out: Array<{ title: string; file: string }>
) {
  for (const obj of arr) {
    if (!obj) continue;
    if (obj.file) {
      out.push({
        title: obj.title || `Track ${out.length + 1}`,
        file: obj.file,
      });
    }
    if (Array.isArray(obj.folder)) {
      collectTracksRecursive(obj.folder, out);
    }
  }
}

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
  const { axios } = providerContext;
  try {
    let rawLinks: Array<{ label: string; url: string }> = [];
    let season = "0";
    let episode = "0";
    try {
      const parsed = JSON.parse(link);
      if (Array.isArray(parsed.rawLinks)) rawLinks = parsed.rawLinks;
      if (parsed.season !== undefined) season = String(parsed.season);
      if (parsed.episode !== undefined) episode = String(parsed.episode);
    } catch {
      rawLinks = [{ label: "Server 1", url: link }];
    }

    const streams: Stream[] = [];

    for (const { label, url: rawUrl } of rawLinks) {
      if (!rawUrl || /youtube\.com|youtu\.be/i.test(rawUrl)) continue;

      if (/streamtape\./i.test(rawUrl)) {
        const stStreams = await resolveStreamtape(providerContext, rawUrl, signal);
        streams.push(...stStreams);
        continue;
      }

      if (rawUrl.includes("pikachu.app&?sinku") || rawUrl.includes("/play/")) {
        const cleaned = rawUrl
          .replace("d=pikachu.app", "d=allmovielandapp.app")
          .replace("&?sinku", "")
          .replace("?sinku", "");
        const candidates = Array.from(
          new Set([
            rewriteEmbedHost(cleaned, "https://quske451vub.com"),
            rewriteEmbedHost(cleaned, "https://hetka452fer.com"),
            cleaned,
          ])
        );

        for (const embedUrl of candidates) {
          try {
            const originMatch = embedUrl.match(/^(https?:\/\/[^/]+)/);
            const origin = originMatch ? originMatch[1] : "";
            if (!origin) continue;
            const res = await axios.get(embedUrl, {
              headers: {
                "User-Agent": WEBVIEW_UA,
                Referer: `${origin}/`,
              },
              signal,
            });
            const cfg = extractPlayerConfig(String(res.data || ""));
            if (!cfg?.file) continue;

            const bodyText = await postPlaylistToken(
              providerContext,
              origin,
              embedUrl,
              cfg.key || "",
              cfg.file,
              signal
            );
            if (!bodyText) continue;

            const headers = {
              Referer: `${origin}/`,
              Origin: origin,
              "User-Agent": SAFARI_UA,
            };

            if (bodyText.includes(".m3u8") && !bodyText.startsWith("[")) {
              streams.push({
                server: label,
                link: bodyText.replace(/^"|"$/g, ""),
                type: "m3u8",
                quality: "Auto",
                headers,
              });
              break;
            }

            if (bodyText.startsWith("[")) {
              const arr = JSON.parse(bodyText);
              const tracks: Array<{ title: string; file: string }> = [];
              if (Array.isArray(arr)) {
                const hasFolders = arr.some((x) => Array.isArray(x?.folder));
                if (!hasFolders) {
                  collectTracksRecursive(arr, tracks);
                } else {
                  const sNodes = arr.filter(
                    (n) =>
                      season === "0" ||
                      String(n?.id) === season ||
                      String(n?.title || "")
                        .toLowerCase()
                        .includes(`season ${season}`)
                  );
                  const nodesToScan = sNodes.length > 0 ? sNodes : arr;
                  const epNodes: any[] = [];
                  const fallbackNodes: any[] = [];
                  for (const sn of nodesToScan) {
                    if (!Array.isArray(sn?.folder)) continue;
                    for (const en of sn.folder) {
                      fallbackNodes.push(en);
                      if (
                        episode === "0" ||
                        String(en?.episode) === episode ||
                        String(en?.id || "").endsWith(`-${episode}`)
                      ) {
                        epNodes.push(en);
                      }
                    }
                  }
                  collectTracksRecursive(
                    epNodes.length > 0 ? epNodes : fallbackNodes,
                    tracks
                  );
                }
              }

              for (const t of tracks) {
                const finalUrl =
                  t.file.startsWith("http") && !t.file.includes("/playlist/")
                    ? t.file
                    : (
                        await postPlaylistToken(
                          providerContext,
                          origin,
                          embedUrl,
                          cfg.key || "",
                          t.file,
                          signal
                        )
                      )?.replace(/^"|"$/g, "");
                if (finalUrl && finalUrl.startsWith("http")) {
                  streams.push({
                    server:
                      tracks.length > 1 ? `${t.title} (${label})` : label,
                    link: finalUrl,
                    type: finalUrl.toLowerCase().includes(".mp4")
                      ? "mp4"
                      : "m3u8",
                    quality: "Auto",
                    headers,
                  });
                }
              }
              if (streams.length > 0) break;
            }
          } catch {
            // try next candidate
          }
        }
        continue;
      }

      if (
        rawUrl.includes("/e/") &&
        !rawUrl.includes(".m3u8") &&
        !rawUrl.includes(".mp4")
      ) {
        continue;
      }

      streams.push({
        server: label,
        link: rawUrl,
        type: rawUrl.toLowerCase().includes(".mp4") ? "mp4" : "m3u8",
        quality: "Auto",
      });
    }

    return streams;
  } catch (err) {
    console.error("PikaShow getStream error:", err);
    return [];
  }
};
