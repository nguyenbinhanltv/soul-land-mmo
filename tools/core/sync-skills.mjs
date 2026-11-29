// Đồng bộ & kiểm định Agent Skills đa nền tảng (SSOT: .agents/skills/ → .claude/skills/).
// Hỗ trợ đồng thời mọi harness:
//   - Antigravity, OpenAI Codex, Gemini CLI, Cursor, OpenCode, Copilot, Windsurf: đọc trực tiếp .agents/skills/ + AGENTS.md (+ GEMINI.md)
//   - Claude Code: đọc .claude/skills/ + CLAUDE.md
//
// Cách dùng:
//   node tools/core/sync-skills.mjs          (hoặc `npm run skills:sync`): đồng bộ .agents/skills/ → .claude/skills/
//   node tools/core/sync-skills.mjs --check  (hoặc `npm run skills:check`, chạy trong `npm run check`): kiểm frontmatter & khớp 1-1
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../..", import.meta.url)));
const SRC = path.join(ROOT, ".agents", "skills");
const MIRRORS = [path.join(ROOT, ".claude", "skills")];

const SKIP = new Set([".venv", "__pycache__", ".DS_Store", "Thumbs.db"]);

function listFiles(baseDir, rel = "", out = new Map()) {
  if (!existsSync(baseDir)) return out;
  for (const e of readdirSync(path.join(baseDir, rel), { withFileTypes: true })) {
    if (SKIP.has(e.name)) continue;
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) listFiles(baseDir, r, out);
    else if (e.isFile()) out.set(r, readFileSync(path.join(baseDir, r)));
  }
  return out;
}

/** Kiểm định YAML frontmatter chuẩn Agent Skills (name chữ thường nối gạch ngang khớp thư mục, description không rỗng). */
function validateSkills(baseDir) {
  const errors = [];
  if (!existsSync(baseDir)) return [`Thiếu thư mục chuẩn ${path.relative(ROOT, baseDir)}`];
  const dirs = readdirSync(baseDir, { withFileTypes: true }).filter((d) => d.isDirectory() && !SKIP.has(d.name)).map((d) => d.name).sort();
  if (!dirs.length) errors.push("Không có skill nào trong .agents/skills/");
  for (const dir of dirs) {
    const file = path.join(baseDir, dir, "SKILL.md");
    if (!existsSync(file)) { errors.push(`${dir}: thiếu SKILL.md`); continue; }
    const text = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
    const m = text.match(/^---\n([\s\S]*?)\n---/);
    if (!m) { errors.push(`${dir}/SKILL.md: thiếu YAML frontmatter --- ... ---`); continue; }
    const fm = m[1];
    const nameMatch = fm.match(/^name:\s*["']?([^"'\n]+?)["']?\s*$/m);
    const name = nameMatch?.[1]?.trim();
    if (!name) errors.push(`${dir}/SKILL.md: thiếu trường name`);
    else if (!/^[a-z0-9-]+$/.test(name)) errors.push(`${dir}/SKILL.md: name "${name}" phải là chữ thường và dấu gạch ngang`);
    else if (name !== dir) errors.push(`${dir}/SKILL.md: name "${name}" không khớp tên thư mục "${dir}"`);
    if (!/^description:\s*\S/m.test(fm)) errors.push(`${dir}/SKILL.md: thiếu trường description`);
  }
  return { count: dirs.length, errors };
}

function diffMirror(srcFiles, dstDir) {
  const dstFiles = listFiles(dstDir);
  const diffs = [];
  for (const [rel, buf] of srcFiles) {
    const other = dstFiles.get(rel);
    if (!other) diffs.push(`thiếu ${rel}`);
    else if (!buf.equals(other)) diffs.push(`khác nội dung ${rel}`);
  }
  for (const rel of dstFiles.keys()) {
    if (!srcFiles.has(rel)) diffs.push(`thừa ${rel}`);
  }
  return diffs;
}

const checkMode = process.argv.includes("--check");
const { count, errors } = validateSkills(SRC);
if (errors.length) {
  console.error(`[skills] Lỗi frontmatter (${errors.length}):\n  - ${errors.join("\n  - ")}`);
  process.exit(1);
}

const srcFiles = listFiles(SRC);

if (checkMode) {
  let bad = 0;
  for (const dst of MIRRORS) {
    const diffs = diffMirror(srcFiles, dst);
    if (diffs.length) {
      bad++;
      console.error(`[skills] ${path.relative(ROOT, dst)} lệch ${diffs.length} tệp so với .agents/skills/ (chạy npm run skills:sync):\n  - ${diffs.slice(0, 10).join("\n  - ")}`);
    }
  }
  if (bad) process.exit(1);
  console.log(`[skills] OK: ${count} skill hợp lệ, đồng bộ 1-1 giữa .agents/skills/ và .claude/skills/ (${srcFiles.size} tệp).`);
} else {
  for (const dst of MIRRORS) {
    rmSync(dst, { recursive: true, force: true });
    mkdirSync(dst, { recursive: true });
    cpSync(SRC, dst, { recursive: true, filter: (p) => !SKIP.has(path.basename(p)) });
    const diffs = diffMirror(srcFiles, dst);
    if (diffs.length) {
      console.error(`[skills] Đồng bộ lỗi tới ${path.relative(ROOT, dst)}: ${diffs.join(", ")}`);
      process.exit(1);
    }
  }
  console.log(`[skills] Đã đồng bộ ${count} skill (${srcFiles.size} tệp) từ .agents/skills/ → .claude/skills/.`);
}
