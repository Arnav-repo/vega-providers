import { ProviderContext, SettingsField } from "../types";

export const getSettingsSchema = async function ({
  providerContext,
}: {
  providerContext: ProviderContext;
}): Promise<SettingsField[]> {
  return [
    {
      key: "ottPlatform",
      type: "select",
      label: "Default Search Platform",
      description: "OTT platform used when searching in NetMirror",
      options: [
        { label: "Netflix", value: "" },
        { label: "Prime Video", value: "pv" },
        { label: "Disney+ Hotstar", value: "hs" },
      ],
      defaultValue: "",
    },
    {
      key: "baseUrlOverride",
      type: "text",
      label: "Custom Mirror Domain",
      description: "Optional custom NetMirror domain override",
      placeholder: "https://net90.cc",
      defaultValue: "",
    },
    {
      key: "t_hash_t",
      type: "text",
      label: "Session Cookie (t_hash_t)",
      description: "Optional manual t_hash_t session cookie",
      placeholder: "e.g. cbdd7b9e...",
      defaultValue: "",
    },
  ];
};
