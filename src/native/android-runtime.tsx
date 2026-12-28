import { useEffect, useState } from "react";
import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { installClickSounds } from "./charm-sound";
import { SplashScreen } from "@capacitor/splash-screen";

export function AndroidRuntime() {
  const [online, setOnline] = useState(() => navigator.onLine);

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    if (!Capacitor.isNativePlatform()) {
      return () => {
        window.removeEventListener("online", onOnline);
        window.removeEventListener("offline", onOffline);
      };
    }
    const removeSounds = installClickSounds();
    void SplashScreen.hide().catch(() => undefined);
    const resume = App.addListener("appStateChange", ({ isActive }) => {
      if (isActive) {
        window.dispatchEvent(new Event("focus"));
        if (navigator.onLine) window.dispatchEvent(new Event("online"));
      }
    });
    const listener = App.addListener("backButton", ({ canGoBack }) => {
      if (document.querySelector('[role="dialog"]')) {
        document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      } else if (canGoBack) {
        window.history.back();
      } else {
        void App.exitApp();
      }
    });
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      removeSounds();
      void listener.then((handle) => handle.remove());
      void resume.then((handle) => handle.remove());
    };
  }, []);

  if (online) return null;
  return (
    <div role="status" className="fixed inset-x-0 top-0 z-[100] bg-amber-100 px-4 py-2 text-center text-sm text-amber-950">
      Sem conexão. Os dados já carregados ficam disponíveis para consulta. Reconecte para alterar.
    </div>
  );
}
