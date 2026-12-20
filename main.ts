// Lantern Skiff — Lantern Cove: an original browser flight game.
// Pilot a lantern-courier skiff from a dawn archipelago to a real-map
// Tokyo built from OpenStreetMap footprints: light the paper lanterns in
// order, watch altitude, speed and heading on the HUD, then land gently
// on the lit runway. Day/night, four seasons, weather, traffic and
// wildlife; chase and cockpit cameras. This entrypoint copies the
// playable game and its screenshots into the output directory and writes
// the judge's dossier with the vendored make.fun game library from the
// competition kit, unchanged. The realism layer in
// game/lantern-realism.js owns the lighting rig, the thin shoreline
// foam, the city detail and the HUD layer guard on quality switches.
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";

const root = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || join(root, "out");
mkdirSync(out, { recursive: true });
cpSync(join(root, "game"), join(out, "game"), { recursive: true });
cpSync(join(root, "screenshots"), join(out, "screenshots"), { recursive: true });
if (existsSync(join(root, "README.md")))
  cpSync(join(root, "README.md"), join(out, "README.md"));

writeFileSync(join(out, "dossier.json"), buildDossier(out, { text_max_bytes: 163840 }));
console.log("Lantern Cove dossier written to", out);
