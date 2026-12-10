import { fileURLToPath, URL } from "node:url";
import { readFile } from "node:fs/promises";
import process from "node:process";
import { build } from "esbuild"; // Vite's existing build dependency.

const [id] = process.argv.slice(2);
if (process.argv.length !== 3 || !/^winner-\d{4,}$/.test(id ?? "")) {
  process.stderr.write("Usage: node scripts/winner_whatsapp.mjs winner-NNNN\n");
  process.exitCode = 1;
} else {
  const dataUrl = new URL("../src/winners/data.json", import.meta.url);
  const { outputFiles } = await build({
    entryPoints: [fileURLToPath(new URL("../src/winners/data.ts", import.meta.url))],
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
  });
  const { validateWinners } = await import("data:text/javascript," + encodeURIComponent(outputFiles[0].text));
  const archive = validateWinners(JSON.parse(await readFile(dataUrl, "utf8")));
  const winner = archive.presentationEnabled && archive.records.find(record => record.id === id);
  if (!winner) {
    process.stderr.write("No publishable winner with that ID. Check the reviewed dataset.\n");
    process.exitCode = 1;
  } else {
    const site = "https://nusuk.abdallahgaber.dev";
    process.stdout.write([
      "تحدي نسك ٢٠٢٦ | إعلان فائز بالعمرة",
      "",
      `مبارك لـ ${winner.displayName}!`,
      ...(winner.announcedOn ? [`تاريخ الإعلان: ${winner.announcedOn}`] : []),
      `الإعلان الرسمي: ${winner.announcementUrl}`,
      `أرشيف الفائزين: ${site}/ar/winners/2026/`,
      "",
      "أكواد نسك | مشروع مجتمعي مستقل",
      "",
      "2026 Nusuk Challenge | Umrah winner announcement",
      "",
      `Congratulations, ${winner.displayName}!`,
      ...(winner.announcedOn ? [`Announcement date: ${winner.announcedOn}`] : []),
      `Official announcement: ${winner.announcementUrl}`,
      `Winners archive: ${site}/en/winners/2026/`,
      "",
      "Nusuk Codes Hub | Independent community project",
    ].join("\n") + "\n");
  }
}
