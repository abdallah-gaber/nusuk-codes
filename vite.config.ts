import { archivePath } from "./src/winners/archive2026";
import { archiveDocument } from "./src/winners/archiveDocument";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { languages, pathLanguage } from "./src/i18n";
import { localizedHtml } from "./src/localeMetadata";
import { validateWinners } from "./src/winners/data";
import winners from "./src/winners/data.json";
import { resolveSeasonStatus, season, validateSeasonDates } from "./src/season";

const seasonStatus = resolveSeasonStatus(process.env.NUSUK_SEASON_STATUS);
const archived = seasonStatus === "archived";
const releaseRecovery = readFileSync(resolve("src/releaseRecovery.js"), "utf8");
validateSeasonDates(season.verifiedDates);

function languagePages(): Plugin {
  let output = "";
  return {
    name: "static-language-pages",
    configResolved(config) { output = resolve(config.root, config.build.outDir); },
    transformIndexHtml(html, context) {
      const lang = pathLanguage((context.originalUrl || context.path).split("?")[0]) || "ar";
      return localizedHtml(html, lang, process.env.VERCEL_ENV === "preview", archived)
        .replace("<!-- release-recovery -->", () => '<script>' + releaseRecovery + '</script>');
    },
    configurePreviewServer(server) {
      server.middlewares.use((request, _response, next) => {
        const path = (request.url || "/").split("?")[0];
        const language = pathLanguage(path);
        if (language) request.url = (request.url || "/").replace(path, "/" + language + "/index.html");
        next();
      });
    },
    writeBundle(_, bundle) {
      const index = bundle["index.html"];
      if (!index || index.type !== "asset") throw new Error("Missing built HTML");
      for (const language of languages) {
        const folder = resolve(output, language);
        mkdirSync(folder, { recursive: true });
        const archiveFolder = resolve(output, "." + archivePath(language));
        mkdirSync(archiveFolder, { recursive: true });
        const client = Object.values(bundle).find(asset => asset.type === "chunk" && asset.name === "archiveClient");
        if (!client) throw new Error("Missing archive client");
        const css = [...String(index.source).matchAll(/<link[^>]*rel="stylesheet"[^>]*href="([^"]+)"/g)].map(match => match[1]);
        writeFileSync(resolve(archiveFolder, "index.html"), archiveDocument(language, validateWinners(winners), seasonStatus, css, "/" + client.fileName, process.env.VERCEL_ENV === "preview", releaseRecovery));
        writeFileSync(resolve(folder, "index.html"), localizedHtml(String(index.source), language, process.env.VERCEL_ENV === "preview", archived));
      }
    },
  };
}
export default defineConfig({
  build: {rollupOptions: {input: {index:resolve("index.html"), archiveClient:resolve("src/winners/archiveClient.tsx")}}},
  define: {
    "import.meta.env.VITE_DEPLOYMENT_ENV": JSON.stringify(process.env.VERCEL_ENV || ""),
    __SEASON_STATUS__: JSON.stringify(seasonStatus),
    __WINNERS_ENABLED__: JSON.stringify(validateWinners(winners).presentationEnabled),
  },
  plugins: [react(), tailwindcss(), languagePages()],
});
