import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
// @ts-expect-error type error without @types/node package
import { readFileSync } from "node:fs";

/**
 * Puhelinsovellus (mobile/, #104): erillinen PWA, joka julkaistaan GitHub Pagesiin
 * osoitteeseen /treenisovellus/ (#107). `npm run dev:mobile` → http://localhost:1430/treenisovellus/
 */
export default defineConfig({
  root: "mobile",
  base: "/treenisovellus/",
  plugins: [react(), serviceWorker()],
  build: { outDir: "../dist-mobile", emptyOutDir: true },
  server: { port: 1430, strictPort: true },
});

/**
 * Kirjoittaa sw.js:ään buildin tiedostolistan ja version, jotta service worker voi
 * tallentaa koko sovelluksen jo ensimmäisellä avauksella (offline kaupassa).
 */
function serviceWorker(): Plugin {
  return {
    name: "ostoslista-sw",
    apply: "build",
    generateBundle(_, bundle) {
      const files = Object.keys(bundle).filter((f) => !f.endsWith(".map"));
      const assets = ["./", ...files, "manifest.webmanifest", "icons/icon.svg", "icons/apple-touch-icon.png", "icons/icon-192.png", "icons/icon-512.png"];
      const version = files.filter((f) => f.startsWith("assets/")).sort().join("|");
      const source = (readFileSync("mobile/sw.js", "utf8") as string)
        .replace("self.__ASSETS__", JSON.stringify(assets))
        .replace("self.__VERSION__", JSON.stringify(hash(version)));
      this.emitFile({ type: "asset", fileName: "sw.js", source });
    },
  };
}

function hash(s: string): string {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
