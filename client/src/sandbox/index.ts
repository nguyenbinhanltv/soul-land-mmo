// Điểm vào Phòng Tập Dev (nạp động bằng `import("./sandbox/index.ts")` chỉ khi URL có `?sandbox=1`).
// Tự đăng nhập tài khoản RAM qua POST /api/dev/sandbox-login, kết nối thẳng vào phòng `sandbox` (`phong_tap_dev`),
// và gắn đầy đủ Telemetry Bar, Debug Overlays, Debug HUD 5 tab (F9), cùng 4 ngăn kéo QA Assets.
import "./sandbox.css";
import { Client, type Room } from "colyseus.js";
import { post } from "../net.ts";
import { bufferRoomMessages } from "../roomBuffer.ts";
import type { GameScene } from "../scenes/GameScene.ts";
import { SandboxOverlays } from "./overlays.ts";
import { SandboxTelemetry } from "./telemetry.ts";
import { SandboxHud } from "./hud.ts";
import { SandboxVfxLab } from "./vfxLab.ts";
import { SandboxAudioLab } from "./audioLab.ts";
import { SandboxCharShowcase } from "./charShowcase.ts";
import { SandboxUiMatrix } from "./uiMatrix.ts";
import { SandboxPathVisuals } from "./pathVisuals.ts";
import { SandboxPathBar, type TargetBarData } from "./pathBar.ts";
import { SandboxEnvironment } from "./environment.ts";
import { SandboxNpcSystem } from "./npc.ts";
import type { PathProtoState } from "../../../shared/sandboxPaths.ts";

export interface SandboxBootDeps {
  card: HTMLElement;
  overlay: HTMLElement;
  wsUrl: string;
  waitMapId: (room: Room, ms?: number) => Promise<string>;
  play: (room: Room, roomMap: string, watch?: boolean, onSandboxReady?: (scene: GameScene) => void) => void;
}

export async function bootSandbox(deps: SandboxBootDeps) {
  const { card, overlay, wsUrl, waitMapId, play } = deps;
  overlay.dataset.screen = "loading";
  overlay.hidden = false;
  card.classList.remove("wide");
  card.innerHTML = `<h1>Đang vào Phòng Tập Dev…</h1>
    <p class="c6-loading-note">Tự đăng nhập tài khoản Dev RAM (DEV_SANDBOX=1) và mở bản đồ kiểm thử.</p>
    <div class="c6-loader" role="progressbar" aria-label="Đang tải"><i></i></div>`;

  try {
    const preset = new URLSearchParams(location.search).get("preset") ?? "max";
    const login = await post<{ token: string; roomName: string; mapId: string }>("/api/dev/sandbox-login", { preset });
    const room = await new Client(wsUrl).joinOrCreate(login.roomName || "sandbox", { token: login.token });
    bufferRoomMessages(room);
    const roomMap = await waitMapId(room).catch((e) => { room.leave().catch(() => {}); throw e; });

    play(room, roomMap, false, (scene) => mountSandboxUi(scene, room));
  } catch (e) {
    const msg = (e as Error).message || "Không thể kết nối Phòng Tập Dev.";
    card.innerHTML = `<h1>Không vào được Phòng Tập Dev</h1>
      <p class="l2-err" role="alert">${msg}</p>
      <p style="font-size:12px;opacity:.85">Đảm bảo server đang chạy bằng <code>npm run dev:sandbox</code> (biến <code>DEV_SANDBOX=1</code>).</p>
      <div class="btns"><button class="btn primary" onclick="location.reload()">Thử lại</button><a class="btn" href="/choi/">Về trang đăng nhập</a></div>`;
  }
}

function mountSandboxUi(scene: GameScene, room: Room) {
  // Dọn khung cũ nếu scene khởi động lại & bật chế độ Zero-Overlap UI Kit v2
  document.getElementById("sb-root")?.remove();
  document.body.classList.add("sb-mode");
  const root = document.createElement("div");
  root.id = "sb-root";
  root.className = "sb-root";
  document.body.append(root);

  const sendSandbox = (payload: Record<string, unknown>) => room.send("sandbox", payload);
  const warpZone = (zone: number) => sendSandbox({ op: "warp", zone });
  const resetAll = () => sendSandbox({ op: "reset" });
  const setSlowMo = (scale: number) => {
    const s = Math.max(0.1, Math.min(4, scale));
    scene.slowmo = s;
    scene.anims.globalTimeScale = s;
    scene.tweens.timeScale = s;
  };

  const overlays = new SandboxOverlays(scene);
  const env = new SandboxEnvironment(scene);
  const npcs = new SandboxNpcSystem(scene, sendSandbox, warpZone);
  const pathVisuals = new SandboxPathVisuals(scene);
  const pathBar = new SandboxPathBar(sendSandbox);
  const telemetry = new SandboxTelemetry(scene, {
    onWarp: warpZone,
    onReset: resetAll,
    onToggleHud: () => hud.toggle(),
    onSlowMo: setSlowMo,
    sendSandbox,
  });

  const vfxLab = new SandboxVfxLab(scene);
  const audioLab = new SandboxAudioLab(scene);
  const charShowcase = new SandboxCharShowcase(scene, { sendSandbox, warpZone });
  const uiMatrix = new SandboxUiMatrix(scene, telemetry);

  const drawers = { char: charShowcase, vfx: vfxLab, audio: audioLab, ui: uiMatrix } as const;
  const openDrawer = (name: keyof typeof drawers) => {
    for (const [k, d] of Object.entries(drawers)) {
      if (k === name) d.toggle(); else d.hide();
    }
  };

  const hud = new SandboxHud(scene, overlays, {
    sendSandbox,
    warpZone,
    resetAll,
    setSlowMo,
    openDrawer,
  });

  telemetry.mount(root);
  pathBar.mount(root);
  npcs.mount(root);
  hud.mount(root);
  vfxLab.mount(root);
  audioLab.mount(root);
  charShowcase.mount(root);
  uiMatrix.mount(root);

  const syncPath = (st: PathProtoState) => {
    scene.sandboxPathOverride = {
      path: st.path,
      gender: st.gender,
      mechaActive: st.path === "co_giap" && st.mechaActive,
      mechaTier: st.mechaTier,
      dauKhaiActive: st.path === "dau_khai" && st.ultT > 0,
      armorTier: st.armorTier,
    };
    pathVisuals.setState(st);
    pathBar.update(st);
    hud.onPathState(st);
  };

  // Nghe bản tin phản hồi từ SandboxRoom
  room.onMessage("sandbox", (m: Record<string, unknown>) => {
    telemetry.onSandboxMessage(m);
    if (m.k === "init") {
      if (Array.isArray(m.dummies)) overlays.setDummies(m.dummies as { bid: string; label: string }[]);
      if (m.flags && typeof m.flags === "object") hud.onFlags(m.flags as Record<string, never>);
      if (m.pathState && typeof m.pathState === "object") syncPath(m.pathState as PathProtoState);
    } else if (m.k === "pathState" && m.state && typeof m.state === "object") {
      syncPath(m.state as PathProtoState);
    } else if (m.k === "pathFx") {
      pathVisuals.onFx(m);
      if (m.skillKind === "dash") scene.triggerSelfV2Anim("dash");
      else if (m.skillKind === "parry" || m.kind === "parry" || m.kind === "perfectParry") scene.triggerSelfV2Anim("parry");
      else if (m.anim === "ult" || m.slot === "ult" || m.kind === "ult") scene.triggerSelfV2Anim("ult");
      else if (m.anim === "attack" || m.kind === "combo" || m.slot === 1) scene.triggerSelfV2Anim("attack");
      else if (m.kind === "skill") scene.triggerSelfV2Anim("cast");
    } else if (m.k === "targetBar") {
      if (m.clear) pathBar.updateTargetBar(null);
      else pathBar.updateTargetBar(m as unknown as TargetBarData);
    } else if (m.k === "flags" && m.flags && typeof m.flags === "object") {
      hud.onFlags(m.flags as Record<string, never>);
    } else if (m.k === "dps") {
      hud.onDps(m as Parameters<SandboxHud["onDps"]>[0]);
    } else if (m.k === "err" && typeof m.error === "string") {
      telemetry.pushError("console", `[SandboxRoom] ${m.error}`);
    }
  });
  sendSandbox({ op: "init" });

  // Phím tắt toàn cục Phòng Tập Dev v2:
  // Space (Combo 3 nhịp), Q/E/C/V (4 chiêu chủ động), R (Tuyệt kỹ), F (Gặp NPC gần nhất),
  // F1-F6 (chuyển khu), F9 (ẩn/hiện Inspector), F10 (Reset), Alt+1..4/R (tương thích ngược)
  const onKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if (e.key === "Escape") { npcs.closeModal(); return; }
    if (e.altKey && (e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      pathBar.triggerHotkey(Number(e.key) as 1 | 2 | 3 | 4);
      return;
    }
    if (e.altKey && (e.key === "r" || e.key === "R")) {
      e.preventDefault();
      e.stopImmediatePropagation();
      pathBar.triggerHotkey("ult");
      return;
    }
    if (!e.ctrlKey && !e.altKey && !e.metaKey) {
      const k = e.key.toLowerCase();
      if (e.code === "Space") { e.preventDefault(); e.stopImmediatePropagation(); pathBar.triggerCombo(); return; }
      if (k === "q") { e.preventDefault(); e.stopImmediatePropagation(); pathBar.triggerSkill(1); return; }
      if (k === "e") { e.preventDefault(); e.stopImmediatePropagation(); pathBar.triggerSkill(2); return; }
      if (k === "c") { e.preventDefault(); e.stopImmediatePropagation(); pathBar.triggerSkill(3); return; }
      if (k === "v") { e.preventDefault(); e.stopImmediatePropagation(); pathBar.triggerSkill(4); return; }
      if (k === "r") { e.preventDefault(); e.stopImmediatePropagation(); pathBar.triggerUlt(); return; }
      if (k === "f") { if (npcs.interactNearest()) { e.preventDefault(); e.stopImmediatePropagation(); return; } }
    }
    if (e.key === "F9") { e.preventDefault(); e.stopImmediatePropagation(); hud.toggle(); }
    else if (e.key === "F10") { e.preventDefault(); e.stopImmediatePropagation(); resetAll(); }
    else if (/^F[1-6]$/.test(e.key)) { e.preventDefault(); e.stopImmediatePropagation(); warpZone(Number(e.key.slice(1)) - 1); }
  };
  window.addEventListener("keydown", onKeyDown, true);

  const cleanup = () => {
    document.body.classList.remove("sb-mode");
    window.removeEventListener("keydown", onKeyDown, true);
    telemetry.destroy();
    pathBar.destroy();
    npcs.destroy();
    pathVisuals.destroy();
    hud.destroy();
    vfxLab.destroy();
    audioLab.destroy();
    charShowcase.destroy();
    uiMatrix.destroy();
    overlays.destroy();
    env.destroy();
    root.remove();
  };
  scene.events.once("shutdown", cleanup);
  scene.events.once("destroy", cleanup);
}
