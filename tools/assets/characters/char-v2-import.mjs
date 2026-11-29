// Nhập 1 bộ Nhân Vật Chính Mới v2 (Phương án B · 128×128, 7 động tác × 5 hướng) hoặc Cơ Giáp Khổng Lồ (160×160, 5 động tác × 5 hướng):
//   node tools/assets/characters/char-v2-import.mjs --input <file> --path <hon_su|...> --sex <m|f> [--tool "..."] [--prompt "..."]
//   node tools/assets/characters/char-v2-import.mjs --input <file> --mode mecha --tier <hoang|tu|hac|hong> [--tool "..."] [--prompt "..."]
// Tự chạy char_v2_build.py bằng venv của Agent Sprite Forge, đăng ký đủ key vào manifest.json (appendManifestEntry),
// ghi công minh bạch vào art/CREDITS.md (mục AI, KHÔNG bao giờ ghi CC0), và chạy credits.mjs sinh lại credits.json.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { ROOT, SPRITES, MANIFEST, CHAR_V2_FRAME, CHAR_V2_ANIMS, MECHA_V2_FRAME, MECHA_V2_ANIMS, appendManifestEntry } from "../shared/lib.mjs";

const args = process.argv.slice(2);
const opt = (flag, fallback = "") => {
  const i = args.indexOf(flag);
  return i >= 0 ? args.splice(i, 2)[1] : fallback;
};
const has = (flag) => {
  const i = args.indexOf(flag);
  if (i >= 0) { args.splice(i, 1); return true; }
  return false;
};

const input = opt("--input");
const mode = opt("--mode", "char");
const pathId = opt("--path");
const sex = opt("--sex");
const tier = opt("--tier");
const tool = opt("--tool", "Codex CLI + Agent Sprite Forge (MIT)");
const isMecha = mode === "mecha";
const prompt = opt("--prompt", isMecha
  ? `Cơ Giáp Khổng Lồ v2 bậc ${tier} (160×160, 5 hướng, 5 động tác)`
  : `Nhân vật chính v2 Phương án B (${pathId}_${sex}), 128×128, 5 hướng, 7 động tác`);
const note = opt("--note", isMecha
  ? "Cơ Giáp Khổng Lồ 160×160, cắt & dựng hoạt ảnh tất định bằng char_v2_build.py"
  : "Phương án B dáng cao thanh tú 1:5.5–1:6, cắt & dựng hoạt ảnh tất định bằng char_v2_build.py");
const previewDir = opt("--preview-dir", "");
const noFlipNe = has("--no-flip-ne");
const bgTol = opt("--bg-tol", "34");

if (!input || (isMecha ? !/^(hoang|tu|hac|hong)$/.test(tier) : (!pathId || !/^[mf]$/.test(sex)))) {
  console.error("Cách dùng: node tools/assets/characters/char-v2-import.mjs --input <file> [--mode char --path <id> --sex <m|f> | --mode mecha --tier <hoang|tu|hac|hong>]");
  process.exit(2);
}

const pyWin = path.join(ROOT, "tools/external/agent-sprite-forge/.venv/Scripts/python.exe");
const pyPosix = path.join(ROOT, "tools/external/agent-sprite-forge/.venv/bin/python");
const py = existsSync(pyWin) ? pyWin : existsSync(pyPosix) ? pyPosix : "python";
const builder = path.join(ROOT, "tools/assets/characters/char_v2_build.py");
const outDir = path.join(SPRITES, "chars_v2", isMecha ? "mecha" : pathId);

const pyArgs = [
  builder,
  "--input", path.resolve(input),
  "--mode", mode,
  ...(isMecha ? ["--tier", tier] : ["--path", pathId, "--sex", sex]),
  "--out-dir", outDir,
  "--bg-tol", bgTol,
];
if (noFlipNe) pyArgs.push("--no-flip-ne");
if (previewDir) pyArgs.push("--preview-dir", path.resolve(previewDir));

const res = spawnSync(py, pyArgs, { encoding: "utf8" });
if (res.status !== 0) {
  console.error(res.stderr || res.stdout);
  process.exit(res.status || 1);
}
const info = JSON.parse(res.stdout.trim());
console.log(`[char-v2] đã dựng ${info.outputs.length} sheet cho ${info.prefix} (scale=${info.scale}):`,
  info.outputs.map((o) => `${o.key}(${o.size[0]}×${o.size[1]}, ${o.colors}c)`).join(", "));

const animKeys = Object.keys(isMecha ? MECHA_V2_ANIMS : CHAR_V2_ANIMS);
const frameSize = isMecha ? MECHA_V2_FRAME : CHAR_V2_FRAME;
const keyOf = (anim) => isMecha ? `mecha_${tier}_${anim}` : `char_${pathId}_${sex}_${anim}`;
const relDir = isMecha ? "mecha" : pathId;

// 1. Đăng ký vào shared/assets/sprites/manifest.json bằng appendManifestEntry
//    (giữ nguyên khối UI Kit viết gọn ở cuối để `ui:import --check` luôn đạt 100%).
let manifestText = readFileSync(MANIFEST, "utf8");
const manifest = JSON.parse(manifestText);
const existingKeys = new Set((manifest.sprites ?? []).map((e) => (typeof e === "string" ? e : e.key)));
let manifestChanged = false;
for (const anim of animKeys) {
  const key = keyOf(anim);
  if (!existingKeys.has(key)) {
    const entry = { key, frame: [frameSize, frameSize], iso: true };
    manifestText = appendManifestEntry(manifestText, entry);
    existingKeys.add(key);
    manifestChanged = true;
  }
}
if (manifestChanged) writeFileSync(MANIFEST, manifestText);

// 2. Ghi công minh bạch vào art/CREDITS.md (mục Asset tạo bằng AI — tự khớp credits.mjs)
const creditsPath = path.join(ROOT, "art/CREDITS.md");
let md = readFileSync(creditsPath, "utf8");
const eol = md.includes("\r\n") ? "\r\n" : "\n";
md = md.replace(/\r\n/g, "\n");
const head = "## Asset tạo bằng AI (Codex CLI & Agent Sprite Forge)";
const intro = "Nhân vật chính mới v2 (Phương án B — dáng cao thanh tú 128×128 và Cơ Giáp Khổng Lồ 160×160, Q61 / `docs/art/nhan-vat-v2.md`) tạo concept 5 góc xoay bằng Codex CLI / Antigravity rồi tách nền, lượng tử bảng màu, vẽ viền `#1a1020` và dựng hoạt ảnh tất định bằng `tools/assets/characters/char_v2_build.py` (dựa trên môi trường Python của Agent Sprite Forge, MIT). Ảnh nguồn RAW lưu ngoài Git tại `../Soul_Land_ArtSrc/_inbox/`.";

if (!md.includes(head)) {
  md = md.replace(
    "## Asset bên ngoài",
    `${head}\n\n${intro}\n\n| File | Key | Công cụ | Mô tả / prompt | Ngày | Ghi chú |\n|---|---|---|---|---|---|\n\n## Asset bên ngoài`,
  );
}
const date = new Date().toLocaleDateString("sv-SE");
const cell = (s) => String(s).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
const lines = md.split("\n");
for (const anim of animKeys) {
  const key = keyOf(anim);
  const file = `shared/assets/sprites/chars_v2/${relDir}/${key}.png`;
  const row = `| \`${file}\` | \`${key}\` | ${cell(tool)} | ${cell(prompt)} | ${date} | ${cell(note)} |`;
  const existing = lines.findIndex((l) => l.includes(`| \`${key}\` |`));
  if (existing >= 0) lines[existing] = row;
  else {
    let j = lines.indexOf(head) + 1;
    while (j < lines.length && !lines[j].startsWith("|")) j++;
    while (j < lines.length && lines[j].startsWith("|")) j++;
    lines.splice(j, 0, row);
  }
}
writeFileSync(creditsPath, lines.join(eol));

// 3. Sinh lại shared/assets/credits/credits.json
const cr = spawnSync(process.execPath, [path.join(ROOT, "tools/assets/shared/credits.mjs")], { stdio: "inherit" });
if (cr.status !== 0) process.exit(cr.status || 1);
console.log(`[char-v2] hoàn tất đăng ký manifest + CREDITS + credits.json cho ${info.prefix}`);
