import { ProviderContext, SettingsField } from "../types";
import { DEFAULT_BASE_URL } from "./common";

export const getSettingsSchema = async function ({}: {
  providerContext: ProviderContext;
}): Promise<SettingsField[]> {
  return [
    {
      key: "baseUrlOverride",
      type: "text",
      label: "Custom Domain / Mirror URL",
      description: `Optional mirror URL override (defaults to ${DEFAULT_BASE_URL})`,
      placeholder: DEFAULT_BASE_URL,
      defaultValue: "",
    },
    {
      key: "preferredQuality",
      type: "select",
      label: "Preferred Quality",
      description: "Sort matching resolution first when multiple options exist",
      options: [
        { label: "Auto (Highest)", value: "auto" },
        { label: "1080p", value: "1080" },
        { label: "720p", value: "720" },
        { label: "480p", value: "480" },
      ],
      defaultValue: "auto",
    },
    {
      key: "preferredServer",
      type: "select",
      label: "Preferred Stream Server",
      description: "Prioritize a specific resolved host when available",
      options: [
        { label: "Auto (Recommended)", value: "auto" },
        { label: "HubCloud R2", value: "r2" },
        { label: "Pixeldrain", value: "pixeldrain" },
        { label: "Gofile", value: "gofile" },
        { label: "Transfer.it", value: "transfer" },
        { label: "FastDL", value: "fastdl" },
      ],
      defaultValue: "auto",
    },
  ];
};
