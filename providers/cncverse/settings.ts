import { ProviderContext, SettingsField } from "../types";
import { KV_KEYS, clearCncverseMemoryCache } from "./common";

export const getSettingsSchema = async function ({}: {
  providerContext: ProviderContext;
}): Promise<SettingsField[]> {
  return [
    {
      key: KV_KEYS.manifestUrlOverride,
      type: "text",
      label: "Custom Manifest URL (Optional)",
      description:
        "Leave empty to use the repo-controlled CNCVerse addon link from domains.json. Paste your own https://cncverse.dpdns.org/u/<id>/manifest.json to override.",
      placeholder: "https://cncverse.dpdns.org/u/.../manifest.json",
      defaultValue: "",
    },
    {
      key: KV_KEYS.preferredQuality,
      type: "select",
      label: "Preferred Quality",
      description: "Prioritize streams matching this resolution.",
      options: [
        { label: "Auto (Highest)", value: "auto" },
        { label: "4K (2160p)", value: "2160" },
        { label: "1080p", value: "1080" },
        { label: "720p", value: "720" },
        { label: "480p", value: "480" },
        { label: "360p", value: "360" },
      ],
      defaultValue: "auto",
    },
    {
      key: KV_KEYS.hideLiveTv,
      type: "toggle",
      label: "Hide Live TV in All Feed",
      description:
        "Keep Live TV / Sports catalogs out of the All (Featured) tab and genres.",
      defaultValue: false,
    },
    {
      key: KV_KEYS.maxCatalogsPerFeed,
      type: "number",
      label: "Catalogs Merged Per Tab",
      description:
        "Number of CNCVerse catalogs combined in each home category (1-8).",
      defaultValue: 3,
      min: 1,
      max: 8,
    },
    {
      key: "refresh",
      type: "button",
      label: "Refresh Addon & Manifest",
      buttonLabel: "Refresh",
      description:
        "Clears the cached domains.json link and CNCVerse manifest so changes apply immediately.",
    },
  ];
};

export const onSettingsAction = async function ({
  key,
  providerContext,
}: {
  key: string;
  providerContext: ProviderContext;
}): Promise<void> {
  if (key === "refresh") {
    clearCncverseMemoryCache();
    await providerContext.kvStore?.delete(KV_KEYS.cachedRemoteManifestUrl);
    await providerContext.kvStore?.delete(KV_KEYS.cachedManifest);
  }
};
