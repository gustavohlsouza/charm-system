import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "br.com.avorax.agendacharm",
  appName: "Charm",
  webDir: "dist",
  plugins: { LocalNotifications: { smallIcon: "ic_stat_charm" } },
};

export default config;
