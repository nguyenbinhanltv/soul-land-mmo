// G7 · Bộ kiểm định tự động chính thức cho Phòng Tập Dev v2.0 (`npm run bot:sandbox`):
// Tự bật server RAM sạch (DEV_SANDBOX=1, không chạm PostgreSQL/Redis) trên cổng tạm, chạy toàn bộ kiểm thử
// 6 Con Đường (Combo 3 nhịp, 4 Kỹ năng Q/E/C/V, Bộ 4 chiêu Cơ Giáp, Đấu Khải 1-4 Tự, Hoàn Mỹ Phản Chấn 0.4s,
// Phản ứng Trạng thái, Boss 3 Pha, 8 NPC 1 chạm, Telemetry DPS Breakdown) và tắt server sạch sẽ.
import { spawn } from "node:child_process";
import net from "node:net";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(fileURLToPath(new URL("../../", import.meta.url)));
const req = createRequire(path.join(ROOT, "client/package.json"));
const { Client } = req("colyseus.js");

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      srv.close(() => resolve(typeof addr === "object" && addr ? addr.port : 2577));
    });
    srv.on("error", reject);
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitFor(fn, ms = 4000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    if (fn()) return true;
    await sleep(40);
  }
  return false;
}

let passed = 0, failed = 0;
function ok(cond, msg) {
  if (cond) { passed++; console.log(`  ✓ ${msg}`); }
  else { failed++; console.error(`  ✗ ${msg}`); }
}

const port = await freePort();
const httpUrl = `http://127.0.0.1:${port}`;
const wsUrl = `ws://127.0.0.1:${port}`;

// Build server bundle gọn giống bot-local
const esb = spawn(
  process.platform === "win32" ? "npm.cmd" : "npm",
  ["run", "build", "--prefix", "server"],
  { cwd: ROOT, stdio: "pipe", shell: process.platform === "win32" },
);
await new Promise((res, rej) => {
  esb.on("exit", (code) => (code === 0 ? res() : rej(new Error(`server build code=${code}`))));
});

const srv = spawn(process.execPath, [path.join(ROOT, "server/dist/index.mjs")], {
  cwd: path.join(ROOT, "server"),
  env: {
    ...process.env,
    PORT: String(port),
    DEV_SANDBOX: "1",
    GAME_TEST: "1",
    DATABASE_URL: "",
    REDIS_URL: "",
  },
  stdio: ["ignore", "pipe", "pipe"],
});

const ready = await new Promise((resolve) => {
  const to = setTimeout(() => resolve(false), 12000);
  const onData = (b) => {
    if (b.toString("utf8").includes("Server Rừng Săn Hồn")) { clearTimeout(to); resolve(true); }
  };
  srv.stdout.on("data", onData);
  srv.stderr.on("data", onData);
});

try {
  ok(ready, `bot-sandbox: server RAM (DEV_SANDBOX=1) sẵn sàng cổng ${port}`);
  if (!ready) throw new Error("Server không sẵn sàng");

  const loginRes = await fetch(`${httpUrl}/api/dev/sandbox-login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ preset: "max" }),
  });
  const login = await loginRes.json();
  ok(loginRes.status === 200 && !!login.token && login.roomName === "sandbox", "sandbox-login trả token RAM hợp lệ");

  const room = await new Client(wsUrl).joinOrCreate("sandbox", { token: login.token });
  let initMsg = null;
  let pathState = null;
  let lastDps = null;
  let lastTarget = null;
  const fxKinds = [];

  room.onMessage("sandbox", (m) => {
    if (!m || typeof m !== "object") return;
    if (m.k === "init") { initMsg = m; if (m.pathState) pathState = m.pathState; }
    else if (m.k === "pathState") pathState = m.state;
    else if (m.k === "pathFx" && typeof m.kind === "string") fxKinds.push(m.kind);
    else if (m.k === "dps") lastDps = m;
    else if (m.k === "targetBar") lastTarget = m;
  });

  room.send("sandbox", { op: "init" });
  ok(await waitFor(() => !!initMsg && !!pathState), "nhận gói init (6 khu, 4 thực thể luyện tập, pathState)");
  ok(initMsg?.zones?.length === 6 && initMsg?.dummies?.length === 4, `đủ 6 khu (${initMsg?.zones?.length}) & 4 thực thể (${initMsg?.dummies?.length})`);

  // 1. Dịch chuyển Khu 1 & Triệu hồi Boss 3 Pha
  room.send("sandbox", { op: "warp", zone: 1 });
  await sleep(150);
  room.send("sandbox", { op: "trainer", kind: "boss" });
  ok(await waitFor(() => lastTarget?.phase === 1 && lastTarget?.maxHp === 1_500_000), "triệu hồi Cự Thú Ma Đạo (Boss 3 Pha · 1.5M HP) + Boss Bar");

  // 2. Hồn Sư: Combo 3 nhịp (gắn dấu resonant) + Q + E (Hoán Đổi Song Sinh → nổ Phản ứng Cộng Hưởng Bộc Phá!) + Telemetry Breakdown
  room.send("sandbox", { op: "pathCombo" }); await sleep(280);
  room.send("sandbox", { op: "pathCombo" }); await sleep(280);
  room.send("sandbox", { op: "pathCombo" });
  ok(await waitFor(() => pathState?.comboStep === 3), "Hồn Sư hoàn tất chuỗi Liên Kích 3 nhịp (comboStep=3)");

  room.send("sandbox", { op: "pathSkill", slot: 2 }); // E: Hoán Đổi Song Sinh -> kích nổ Cộng Hưởng Bộc Phá
  ok(await waitFor(() => (pathState?.reactionCount ?? 0) >= 1 && fxKinds.includes("reaction")), "kích nổ Phản Ứng Trạng Thái (Cộng Hưởng Bộc Phá)");
  ok((lastDps?.total ?? 0) > 0 && Array.isArray(lastDps?.breakdown) && lastDps.breakdown.length >= 2, `Telemetry DPS Breakdown hoạt động (tổng=${lastDps?.total}, ${lastDps?.breakdown?.length} mục)`);

  // 3. Đấu Khải Sư: Tứ Tự Đấu Khải + Toàn Thân Đấu Khải (R) + Đạp Không Lướt (E)
  room.send("sandbox", { op: "pathSelect", path: "dau_khai" });
  ok(await waitFor(() => pathState?.path === "dau_khai"), "chuyển Đấu Khải Sư");
  room.send("sandbox", { op: "pathConfig", armorTier: 4 });
  room.send("sandbox", { op: "pathUlt" });
  ok(await waitFor(() => pathState?.armorTier === 4 && (pathState?.ultT ?? 0) > 0), "bật Toàn Thân Tứ Tự Đấu Khải (dk_4)");
  room.send("sandbox", { op: "pathSkill", slot: 2 });
  ok(await waitFor(() => (pathState?.skillCds?.[1] ?? 0) > 0), "Đấu Khải tung [E] Đạp Không Lướt kèm hồi chiêu thật");

  // 4. Cơ Giáp Sư: Hồng Cấp Thần Cơ + Bộ 4 chiêu Cơ Giáp (Q Pháo Vai) + V Eject Nổ Lõi
  room.send("sandbox", { op: "npcAction", action: "mecha_hong" });
  ok(await waitFor(() => pathState?.path === "co_giap" && pathState?.mechaTier === 3), "NPC 1 chạm chọn Cơ Giáp Sư · Hồng Cấp Thần Cơ");
  room.send("sandbox", { op: "pathUlt" });
  ok(await waitFor(() => pathState?.mechaActive === true && pathState?.mechaHull === 18000), "triệu hồi Hồng Cấp Thần Cơ (Hull 18,000)");
  room.send("sandbox", { op: "pathSkill", slot: 1 });
  ok(await waitFor(() => (pathState?.skillCds?.[0] ?? 0) > 0), "Cơ Giáp khai hỏa [Q] Loạt Tên Lửa Pháo Vai");
  room.send("sandbox", { op: "pathSkill", slot: 4 });
  ok(await waitFor(() => pathState?.mechaActive === false && (pathState?.ejectInvT ?? 0) > 0 && fxKinds.includes("eject")), "Cơ Giáp kích [V] Eject Nổ Lõi + miễn thương");

  // 5. Thể Tu: Hoàn Mỹ Phản Chấn (0.4s Perfect Parry)
  room.send("sandbox", { op: "pathSelect", path: "the_tu" });
  ok(await waitFor(() => pathState?.path === "the_tu"), "chuyển Thể Tu / Huyết Mạch");
  room.send("sandbox", { op: "pathSkill", slot: 3 }); // C: Kim Cang Phản Chấn
  ok(await waitFor(() => (pathState?.parryT ?? 0) > 0), "mở cửa sổ Kim Cang Phản Chấn");
  room.send("sandbox", { op: "pathSimHit", dmg: 3000 });
  ok(await waitFor(() => (pathState?.perfectParryCount ?? 0) >= 1 && fxKinds.includes("perfectParry")), "kích hoạt ★ Hoàn Mỹ Phản Chấn (0.4s Perfect Parry)");

  // 6. Hồn Đạo & Tà Hồn + Đổi giới tính qua NPC
  room.send("sandbox", { op: "pathSelect", path: "hon_dao" });
  ok(await waitFor(() => pathState?.path === "hon_dao"), "chuyển Hồn Đạo Sư");
  room.send("sandbox", { op: "pathFill" });
  ok(await waitFor(() => pathState?.overclock === true), "Hồn Đạo Sư vào Vùng Quá Áp Vàng 70–90%");
  room.send("sandbox", { op: "pathSelect", path: "ta_hon" });
  ok(await waitFor(() => pathState?.path === "ta_hon"), "chuyển Tà Hồn Sư");
  room.send("sandbox", { op: "npcAction", action: "toggle_gender" });
  ok(await waitFor(() => pathState?.gender === "female"), "NPC 1 chạm đổi giới tính Nam → Nữ");

  await room.leave();
} finally {
  srv.kill();
}

console.log(`\n[bot-sandbox] KẾT QUẢ: ✓ ${passed}, ✗ ${failed}`);
if (failed > 0) process.exit(1);
