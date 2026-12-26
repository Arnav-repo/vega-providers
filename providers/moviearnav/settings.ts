import { ProviderContext, SettingsField } from "../types";
import { API_HOST_OPTIONS } from "./api";

export const getSettingsSchema = async function ({}: {
  providerContext: ProviderContext;
}): Promise<SettingsField[]> {
  return [
    {
      key: "apiHost",
      type: "select",
      label: "Select API Host",
      description: "Select the MovieBox API host — applies immediately.",
      options: API_HOST_OPTIONS.map((host) => ({ label: host, value: host })),
      defaultValue: API_HOST_OPTIONS[0],
    },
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
        { label: "India (IN)", value: "IN" },
        { label: "United States (US)", value: "US" },
        { label: "Nigeria (NG)", value: "NG" },
        { label: "United Kingdom (GB)", value: "GB" },
      ],
      defaultValue: "IN",
    },
  ];
};
