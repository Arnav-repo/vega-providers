import { ProviderContext, SettingsField } from "../types";

export const getSettingsSchema = async function ({}: {
  providerContext: ProviderContext;
}): Promise<SettingsField[]> {
  return [
    {
      key: "preferredQuality",
      type: "select",
      label: "Preferred Quality",
      description: "Prioritize streams matching this resolution",
      options: [
        { label: "Auto (Highest)", value: "auto" },
        { label: "1080p", value: "1080" },
        { label: "720p", value: "720" },
        { label: "480p", value: "480" },
        { label: "360p", value: "360" },
      ],
      defaultValue: "auto",
    },
    {
      key: "region",
      type: "select",
      label: "Region",
      description: "Content region sent to MovieBox API",
      options: [
        { label: "United States (US)", value: "US" },
        { label: "India (IN)", value: "IN" },
        { label: "Nigeria (NG)", value: "NG" },
        { label: "United Kingdom (GB)", value: "GB" },
      ],
      defaultValue: "US",
    },
  ];
};
