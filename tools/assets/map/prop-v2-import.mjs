// Nhập vật đứng isometric mới (`prop_<name>`) cho Phòng Sandbox Dev v2:
//   node tools/assets/map/prop-v2-import.mjs --input <file> --name <sb_...> --size WxH --prompt "<mô tả>"
// Lượng tử nghiêm ngặt về bảng màu dự án (allowedColors + accentColors), vẽ viền #1a1020,
// sinh normal map `_n.png` bằng tools/assets/shared/normal.mjs, đăng ký manifest.json + CREDITS.md + credits.json.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ROOT, SPRITES, MANIFEST, OUTLINE, allowedColors, accentColors, appendManifestEntry } from "../shared/lib.mjs";

const args = process.argv.slice(2);
const opt = (f, d = "") => { const i = args.indexOf(f); return i >= 0 ? args.splice(i, 2)[1] : d; };
const input = opt("--input");
const name = opt("--name");
const sizeStr = opt("--size", "112x112");
const prompt = opt("--prompt", `Vật đứng isometric Sandbox v2 (${name})`);
const tool = opt("--tool", "Codex CLI + Agent Sprite Forge (MIT)");
const note = opt("--note", "Vật đứng môi trường Sandbox Dev v2.0, lượng tử đúng bảng màu dự án + normal map");

if (!input || !name || !/^\d+x\d+$/.test(sizeStr)) {
  console.error("Cách dùng: node tools/assets/map/prop-v2-import.mjs --input <file> --name <sb_...> --size WxH [--prompt ...]");
  process.exit(2);
}
const [w, h] = sizeStr.split("x").map(Number);
const key = `prop_${name}`;
const outFile = path.join(SPRITES, "iso", "props", `${name}.png`);

// Xuất bảng màu hợp lệ (palette.gpl + palettes/*.gpl + OUTLINE) ra file tạm cho Python
const palSet = new Set([...allowedColors(), ...accentColors(), OUTLINE]);
const palTmp = path.join(tmpdir(), `soul-prop-pal-${process.pid}.json`);
writeFileSync(palTmp, JSON.stringify([...palSet]));

const pyWin = path.join(ROOT, "tools/external/agent-sprite-forge/.venv/Scripts/python.exe");
const pyPosix = path.join(ROOT, "tools/external/agent-sprite-forge/.venv/bin/python");
const py = existsSync(pyWin) ? pyWin : existsSync(pyPosix) ? pyPosix : "python";
const builder = path.join(ROOT, "tools/assets/map/prop_v2_build.py");

const res = spawnSync(py, [builder, "--input", path.resolve(input), "--output", outFile, "--palette-json", palTmp, "--width", String(w), "--height", String(h)], { encoding: "utf8" });
try { unlinkSync(palTmp); } catch {}
if (res.status !== 0) {
  console.error(res.stderr || res.stdout);
  process.exit(res.status || 1);
}
console.log(`[prop-v2] ${key}: ${res.stdout.trim()}`);

// Sinh normal map `_n.png` chuẩn lượng tử 5-bit để Light2D chiếu sáng đẹp ngày/đêm
const nm = spawnSync(process.execPath, [path.join(ROOT, "tools/assets/shared/normal.mjs"), outFile], { stdio: "inherit" });
if (nm.status !== 0) process.exit(nm.status || 1);

// Đăng ký vào manifest.json bằng appendManifestEntry (giữ nguyên khối ui2 cuối file)
let mTxt = readFileSync(MANIFEST, "utf8");
const seen = new Set((JSON.parse(mTxt).sprites ?? []).map((e) => (typeof e === "string" ? e : e.key)));
if (!seen.has(key)) {
  mTxt = appendManifestEntry(mTxt, { key, iso: true });
  writeFileSync(MANIFEST, mTxt);
}

// Ghi công minh bạch vào art/CREDITS.md (mục AI, KHÔNG bao giờ ghi CC0)
const creditsPath = path.join(ROOT, "art/CREDITS.md");
let md = readFileSync(creditsPath, "utf8");
const eol = md.includes("\r\n") ? "\r\n" : "\n";
md = md.replace(/\r\n/g, "\n");
const head = "## Asset tạo bằng AI (Codex CLI & Agent Sprite Forge)";
const date = new Date().toLocaleDateString("sv-SE");
const cell = (s) => String(s).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
const relFile = `shared/assets/sprites/iso/props/${name}.png`;
const row = `| \`${relFile}\` | \`${key}\` | ${cell(tool)} | ${cell(prompt)} | ${date} | ${cell(note)} |`;
const lines = md.split("\n");
const idx = lines.findIndex((l) => l.includes(`| \`${key}\` |`));
if (idx >= 0) lines[idx] = row;
else {
  let j = lines.indexOf(head) + 1;
  while (j < lines.length && !lines[j].startsWith("|")) j++;
  while (j < lines.length && lines[j].startsWith("|")) j++;
  lines.splice(j, 0, row);
}
writeFileSync(creditsPath, lines.join(eol));

const cr = spawnSync(process.execPath, [path.join(ROOT, "tools/assets/shared/credits.mjs")], { stdio: "inherit" });
if (cr.status !== 0) process.exit(cr.status || 1);
console.log(`[prop-v2] hoàn tất đăng ký ${key} + normal map + credits`);
