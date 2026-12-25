import { ProviderContext, SettingsField } from "../types";

export const getSettingsSchema = async function ({
  providerContext,
}: {
  providerContext: ProviderContext;
}): Promise<SettingsField[]> {
  return [
    {
      key: "t_hash_t",
      type: "text",
      label: "Session Cookie (t_hash_t)",
      description:
        "Optional: Override the t_hash_t cookie used with net11.cc if the remote config token expires.",
      placeholder: "e.g. cbdd7b9e...",
      defaultValue: "",
    },
    {
      key: "baseUrlOverride",
      type: "text",
      label: "Custom Mirror Domain",
      description: "Custom domain override (default: https://net11.cc)",
      placeholder: "https://net11.cc",
      defaultValue: "",
    },
    {
      key: "fallbackToNetMirror",
      type: "toggle",
      label: "Auto-fallback to NetMirror Mobile",
      description:
        "If net11.cc rejects the session cookie, automatically fall back to NetMirror mobile auto-unlock.",
      defaultValue: true,
    },
  ];
};
