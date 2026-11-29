// Trình chạy gọn đa nền tảng cho 5 bộ công cụ tại tools/external/ (Python/.venv do `uv` dựng + Node thuần cho pixelfx).
// Dùng qua npm scripts:
//   npm run ext:assetcat -- <lệnh assetcat...>
//   npm run ext:spritefx -- <doctor|validate|render|audit|build|gif|palette-check ...>
//   npm run ext:forge    -- <đường-dẫn-script-trong-agent-sprite-forge.py> [tham số...]
//   npm run ext:spine    -- <tên-script-trong-scripts/> [tham số...]
//   npm run ext:pixelfx  -- <list|render|check|new|act|montage|compare|sheets|gallery ...>
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const EXT_DIR = path.dirname(fileURLToPath(import.meta.url));
const WIN = process.platform === "win32";
const [tool, ...args] = process.argv.slice(2);

function venvBin(subDir, exe) {
  const folder = WIN ? "Scripts" : "bin";
  const file = WIN && !exe.endsWith(".exe") ? `${exe}.exe` : exe;
  const full = path.join(EXT_DIR, subDir, ".venv", folder, file);
  if (!existsSync(full)) {
    console.error(`[ext:${tool}] Chưa tìm thấy môi trường Python tại ${full}.\nXem hướng dẫn cài nhanh bằng uv trong tools/external/README.md.`);
    process.exit(1);
  }
  return full;
}

function run(cmd, argv, cwd) {
  const res = spawnSync(cmd, argv, { cwd, stdio: "inherit", env: { ...process.env, PYTHONUTF8: "1" } });
  process.exit(res.status ?? 1);
}

if (tool === "assetcat") {
  run(venvBin("assetcat", "assetcat"), args.length ? args : ["--help"], path.join(EXT_DIR, "assetcat"));
} else if (tool === "spritefx") {
  run(venvBin("spritefx", "python"), ["-m", "fx", ...(args.length ? args : ["--help"])], path.join(EXT_DIR, "spritefx"));
} else if (tool === "forge") {
  const dir = path.join(EXT_DIR, "agent-sprite-forge");
  if (!args.length || args[0] === "--help" || args[0] === "-h") {
    run(venvBin("agent-sprite-forge", "python"), [path.join(dir, "skills/generate2dmedia/scripts/forge_doctor.py"), "--host-tools", "none"], dir);
  }
  const script = path.isAbsolute(args[0]) ? args[0] : path.join(dir, args[0]);
  run(venvBin("agent-sprite-forge", "python"), [script, ...args.slice(1)], dir);
} else if (tool === "spine") {
  const dir = path.join(EXT_DIR, "spine-animation-ai");
  if (!args.length || args[0] === "--help" || args[0] === "-h") {
    console.log("Các script Spine Animation AI (tools/external/spine-animation-ai/scripts/):");
    console.log("  split_character.py | position_parts.py | build_spine_json.py | make_atlas.py | generate_spine_player.py");
    console.log("Ví dụ: npm run ext:spine -- make_atlas.py --help");
    process.exit(0);
  }
  const name = args[0].endsWith(".py") ? args[0] : `${args[0]}.py`;
  const script = existsSync(path.join(dir, "scripts", name)) ? path.join(dir, "scripts", name) : path.join(dir, args[0]);
  run(venvBin("spine-animation-ai", "python"), [script, ...args.slice(1)], dir);
} else if (tool === "pixelfx") {
  const dir = path.join(EXT_DIR, "pixelfx");
  const cmdMap = { list: "list.mjs", render: "render.mjs", check: "check.mjs", new: "new.mjs", act: "act.mjs", montage: "montage.mjs", compare: "compare.mjs", sheets: "sheets.mjs", gallery: "serve.mjs", serve: "serve.mjs" };
  if (!args.length || args[0] === "--help" || args[0] === "-h") {
    console.log("Các lệnh PixelFX (tools/external/pixelfx/tools/, Node thuần):");
    console.log("  list <từ-khóa> | render <id> [--sheet --no-actor] | check <id> | new <id> [--loop] | act <id> | gallery");
    console.log("Ví dụ: npm run ext:pixelfx -- list frost");
    process.exit(0);
  }
  const sub = cmdMap[args[0]] ?? (args[0].endsWith(".mjs") ? args[0] : `${args[0]}.mjs`);
  const script = path.join(dir, "tools", sub);
  if (!existsSync(script)) {
    console.error(`[ext:pixelfx] Không tìm thấy lệnh "${args[0]}". Dùng --help để xem danh sách lệnh.`);
    process.exit(2);
  }
  run(process.execPath, [script, ...args.slice(1)], dir);
} else {
  console.error("Dùng: node tools/external/run.mjs <assetcat|spritefx|forge|spine|pixelfx> [tham số...]");
  process.exit(2);
}
