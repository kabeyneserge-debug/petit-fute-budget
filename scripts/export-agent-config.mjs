/**
 * Génère supabase/functions/agent/agent-config.json (consigne + outils de l'agent)
 * à partir de src/lib/agent-tools.ts, pour que l'Edge Function utilise
 * exactement les mêmes outils que l'application. Usage : npm run agent:config
 */
import { build } from "esbuild";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tmp = path.join(mkdtempSync(path.join(tmpdir(), "pfb-")), "agent-tools.mjs");
await build({ entryPoints: [path.join(root, "src/lib/agent-tools.ts")], bundle: true, format: "esm", platform: "node", outfile: tmp, logLevel: "warning", tsconfig: path.join(root, "tsconfig.json") });
const { AGENT_SYSTEM_PROMPT, AGENT_TOOLS } = await import(pathToFileURL(tmp).href);
const out = path.join(root, "supabase/functions/agent/agent-config.json");
writeFileSync(out, JSON.stringify({ system: AGENT_SYSTEM_PROMPT, tools: AGENT_TOOLS }, null, 2) + "\n");
console.log("✓", path.relative(root, out));
