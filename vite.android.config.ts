import { fileURLToPath, URL } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const projectRoot = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, projectRoot, "VITE_SUPABASE_");
  if (
    !env["VITE_SUPABASE_URL"] ||
    !(env["VITE_SUPABASE_PUBLISHABLE_KEY"] || env["VITE_SUPABASE_ANON_KEY"])
  ) {
    throw new Error("Configure a URL e a chave pública do Supabase no ambiente do projeto antes do build Android.");
  }
  return {
    root: fileURLToPath(new URL("./android-web", import.meta.url)),
    envDir: projectRoot,
    publicDir: fileURLToPath(new URL("./public", import.meta.url)),
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
    },
    build: {
      outDir: fileURLToPath(new URL("./dist", import.meta.url)),
      emptyOutDir: true,
    },
  };
});
