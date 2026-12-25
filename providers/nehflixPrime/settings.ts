import { ProviderContext, SettingsField } from "../types";

export const getSettingsSchema = async function ({
  providerContext,
}: {
  providerContext: ProviderContext;
}): Promise<SettingsField[]> {
  return [
    {
      key: "t_hash_p",
      type: "text",
      label: "Prime Video Session Cookie (t_hash_p)",
      description:
        "Optional: Override the t_hash_p cookie used with net11.cc/pv if the remote config token expires.",
      placeholder: "e.g. ea005344...",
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
        "If net11.cc/pv rejects the session cookie, automatically fall back to NetMirror mobile auto-unlock.",
      defaultValue: true,
    },
  ];
};
