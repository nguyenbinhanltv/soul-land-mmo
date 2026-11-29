// Khởi chạy nhanh Phòng Tập Dev (Dev Sandbox / Test Gym) bằng 1 lệnh: `npm run dev:sandbox`.
// Chạy song song server (DEV_SANDBOX=1 GAME_TEST=1, RAM sạch không đụng DATABASE_URL) và client Vite,
// in ra đường dẫn vào thẳng Phòng Tập Dev (http://localhost:5173/choi/?sandbox=1), tự dọn cả hai tiến trình khi Ctrl+C.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../../", import.meta.url)));
const SERVER_PORT = process.env.PORT || "2567";
const CLIENT_PORT = process.env.VITE_PORT || "5173";
const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";

// Server môi trường RAM sạch: đặt rỗng DATABASE_URL & REDIS_URL để Node `--env-file-if-exists=.env` không nạp lại DB thật
const serverEnv = {
  ...process.env,
  DEV_SANDBOX: "1",
  GAME_TEST: "1",
  PERF_LOG: "1",
  PORT: SERVER_PORT,
  DATABASE_URL: "",
  REDIS_URL: "",
};

console.log("================================================================");
console.log("🧪 PHÒNG TẬP DEV (DEV SANDBOX / TEST GYM) — RỪNG SĂN HỒN");
console.log(`   Server (RAM + DEV_SANDBOX=1): http://localhost:${SERVER_PORT}`);
console.log(`   Mở trình duyệt vào thẳng:     http://localhost:${CLIENT_PORT}/choi/?sandbox=1`);
console.log("   Phím tắt: F9 mở/ẩn Bảng Debug · F1–F6 dịch chuyển khu · F10 Reset");
console.log("================================================================");

const children = [];
const launch = (label, args, cwd, env) => {
  const p = spawn(npmCmd, args, { cwd, env, stdio: "inherit", shell: process.platform === "win32" });
  children.push(p);
  p.on("exit", (code, sig) => {
    if (stopping) return;
    console.error(`[dev:sandbox] ${label} đã thoát (code=${code}, sig=${sig}). Đang dừng tiến trình còn lại…`);
    shutdown(code || 1);
  });
  return p;
};

let stopping = false;
function shutdown(code = 0) {
  if (stopping) return;
  stopping = true;
  for (const c of children) {
    try { if (c.exitCode === null) c.kill(); } catch {}
  }
  setTimeout(() => process.exit(code), 300);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));

launch("server", ["run", "dev"], path.join(ROOT, "server"), serverEnv);
launch("client", ["run", "dev", "--", "--port", CLIENT_PORT], path.join(ROOT, "client"), { ...process.env });
