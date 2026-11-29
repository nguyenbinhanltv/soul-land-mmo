// Nhập Biến hình Đấu Khải (dk_1..4) hoặc NPC Phương án B Phòng Tập Dev (npc_sb_<id>) vào manifest.json + CREDITS.md + credits.json:
//   node tools/assets/characters/sandbox-art-import.mjs --mode dk --tier 1..4 --input <png>
//   node tools/assets/characters/sandbox-art-import.mjs --mode npc --id sb_... --input <png>
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ROOT, SPRITES, MANIFEST, CHAR_V2_FRAME, appendManifestEntry } from "../shared/lib.mjs";

const args = process.argv.slice(2);
const opt = (flag, fallback = "") => {
  const i = args.indexOf(flag);
  return i >= 0 ? args.splice(i, 2)[1] : fallback;
};

const mode = opt("--mode");
const input = opt("--input");
const tier = opt("--tier", "4");
const id = opt("--id", "");
const tool = opt("--tool", "Codex CLI + Agent Sprite Forge (MIT)");

if (!input || (mode !== "dk" && mode !== "npc")) {
  console.error("Cách dùng: --mode <dk|npc> --input <file> [--tier 1..4 | --id sb_...]");
  process.exit(2);
}

const pyWin = path.join(ROOT, "tools/external/agent-sprite-forge/.venv/Scripts/python.exe");
const pyPosix = path.join(ROOT, "tools/external/agent-sprite-forge/.venv/bin/python");
const py = existsSync(pyWin) ? pyWin : existsSync(pyPosix) ? pyPosix : "python";
const builder = path.join(ROOT, "tools/assets/characters/single_v2_build.py");
const relSub = mode === "dk" ? "dk" : "npc_sb";
const outDir = path.join(SPRITES, "chars_v2", relSub);
const portraitOut = mode === "npc" ? path.join(ROOT, "shared/assets/ui/npc_sb", `${id}.png`) : "";

const pyArgs = [
  builder,
  "--input", path.resolve(input),
  "--mode", mode,
  "--out-dir", outDir,
  ...(mode === "dk" ? ["--tier", tier] : ["--id", id, "--portrait-out", portraitOut]),
];
const res = spawnSync(py, pyArgs, { encoding: "utf8" });
if (res.status !== 0) {
  console.error(res.stderr || res.stdout);
  process.exit(res.status || 1);
}
const info = JSON.parse(res.stdout.trim());
console.log(`[sandbox-art] ${info.prefix}:`, info.outputs.map((o) => `${o.key}(${o.size[0]}×${o.size[1]}, ${o.colors}c)`).join(", "));

// 1. Đăng ký vào manifest.json bằng appendManifestEntry
let manifestText = readFileSync(MANIFEST, "utf8");
const manifest = JSON.parse(manifestText);
const existingKeys = new Set((manifest.sprites ?? []).map((e) => (typeof e === "string" ? e : e.key)));
let changed = false;
for (const o of info.outputs) {
  if (!existingKeys.has(o.key)) {
    manifestText = appendManifestEntry(manifestText, { key: o.key, frame: [CHAR_V2_FRAME, CHAR_V2_FRAME], iso: true });
    existingKeys.add(o.key);
    changed = true;
  }
}
if (changed) writeFileSync(MANIFEST, manifestText);

// 2. Ghi công minh bạch vào art/CREDITS.md (mục Asset tạo bằng AI)
const creditsPath = path.join(ROOT, "art/CREDITS.md");
let md = readFileSync(creditsPath, "utf8");
const eol = md.includes("\r\n") ? "\r\n" : "\n";
md = md.replace(/\r\n/g, "\n");
const head = "## Asset tạo bằng AI (Codex CLI & Agent Sprite Forge)";
const date = new Date().toLocaleDateString("sv-SE");
const prompt = mode === "dk"
  ? `Toàn Thân Đấu Khải bậc ${tier} Tự (128×128 Phương án B, 5 hướng)`
  : `NPC Phòng Tập Dev v2 Phương án B (${id}, 128×128 + chân dung 112×112)`;
const note = "Tách nền, lượng tử ≤ 48 màu, viền #1a1020 bằng single_v2_build.py";
const lines = md.split("\n");
for (const o of info.outputs) {
  const file = `shared/assets/sprites/chars_v2/${relSub}/${o.key}.png`;
  const row = `| \`${file}\` | \`${o.key}\` | ${tool} | ${prompt} | ${date} | ${note} |`;
  const idx = lines.findIndex((l) => l.includes(`| \`${o.key}\` |`));
  if (idx >= 0) lines[idx] = row;
  else {
    let j = lines.indexOf(head) + 1;
    while (j < lines.length && !lines[j].startsWith("|")) j++;
    while (j < lines.length && lines[j].startsWith("|")) j++;
    lines.splice(j, 0, row);
  }
}
writeFileSync(creditsPath, lines.join(eol));

// 3. Sinh lại credits.json
const cr = spawnSync(process.execPath, [path.join(ROOT, "tools/assets/shared/credits.mjs")], { encoding: "utf8" });
if (cr.status !== 0) {
  console.error(cr.stderr || cr.stdout);
  process.exit(cr.status || 1);
}
console.log(cr.stdout.trim());
