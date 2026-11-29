// Thanh Telemetry (chỉ số trực tiếp) + bộ thu thập lỗi Console / 404 toàn cục của Phòng Tập Dev.
import Phaser from "phaser";
import type { GameScene } from "../scenes/GameScene.ts";

export interface TelemetryHooks {
  onWarp: (zone: number) => void;
  onReset: () => void;
  onToggleHud: () => void;
  onSlowMo: (scale: number) => void;
  sendSandbox: (payload: Record<string, unknown>) => void;
}

export interface ErrorEntry {
  at: string;
  kind: "console" | "error" | "promise" | "asset";
  msg: string;
}

export class SandboxTelemetry {
  readonly el: HTMLDivElement;
  readonly errors: ErrorEntry[] = [];
  private fpsSamples: number[] = [];
  private rttMs = 0;
  private srvTick = 0;
  private srvPatch = 0;
  private srvEntities = 0;
  private timer = 0;
  private errDrawer: HTMLDivElement;
  private slowScale = 1;
  private origConsoleError: typeof console.error;
  private onWinErr: (e: ErrorEvent) => void;
  private onRej: (e: PromiseRejectionEvent) => void;
  private onResErr: (e: Event) => void;
  private onFrame: (_t: number, dt: number) => void;

  constructor(private scene: GameScene, private hooks: TelemetryHooks) {
    this.el = document.createElement("div");
    this.el.className = "sb-tele";
    this.el.innerHTML = `
      <span class="sb-badge ok" title="Khung hình hiện tại / 1% thấp nhất">FPS <b data-k="fps">--</b></span>
      <span class="sb-badge" title="Trình dựng Phaser">GPU <b data-k="ren">--</b></span>
      <span class="sb-badge" title="Số texture đang giữ / Display objects">TEX <b data-k="tex">--</b></span>
      <span class="sb-badge" title="Bộ nhớ JS Heap (nếu trình duyệt hỗ trợ)">RAM <b data-k="ram">--</b></span>
      <span class="sb-badge" title="Độ trễ khứ hồi tới SandboxRoom">RTT <b data-k="rtt">--</b></span>
      <span class="sb-badge" title="Server tick / patch trung bình (ms)">SRV <b data-k="srv">--</b></span>
      <span class="sb-badge" data-k="errBadge" title="Bấm xem nhật ký lỗi Console / 404">Lỗi <b data-k="errCount">0</b></span>
      <span class="sb-sep"></span>
      <span class="sb-row" style="gap:3px">
        ${[0, 1, 2, 3, 4, 5].map((z) => `<button type="button" class="sb-btn sm" data-warp="${z}" title="Dịch chuyển tới Khu ${z} (F${z + 1})">K${z}</button>`).join("")}
      </span>
      <span class="sb-sep"></span>
      <select class="sb-select" data-k="slow" style="width:60px;flex:0 0 auto;padding:2px 4px;font-size:11px" title="Tốc độ mô phỏng Slow-Mo">
        <option value="0.25">0.25×</option>
        <option value="0.5">0.5×</option>
        <option value="1" selected>1×</option>
        <option value="2">2×</option>
      </select>
      <button type="button" class="sb-btn sm danger" data-act="reset" title="Đặt lại toàn bộ trạng thái (F10)">Reset</button>
      <button type="button" class="sb-btn sm primary" data-act="hud" title="Ẩn/hiện bảng Debug (F9)">Debug (F9)</button>
    `;

    this.errDrawer = document.createElement("div");
    this.errDrawer.className = "sb-drawer hidden";
    this.errDrawer.style.width = "min(560px, calc(100vw - 24px))";
    this.errDrawer.innerHTML = `
      <div class="sb-drawer-head">
        <span class="sb-hud-title">Nhật ký Lỗi Console / 404 Asset</span>
        <div class="sb-row">
          <button type="button" class="sb-btn sm" data-act="clearErr">Xóa</button>
          <button type="button" class="sb-btn sm" data-act="closeErr">Đóng</button>
        </div>
      </div>
      <div class="sb-drawer-body"><div class="sb-logbox" data-k="errLog">Chưa ghi nhận lỗi nào.</div></div>
    `;

    // Sự kiện nút bấm
    this.el.querySelectorAll<HTMLButtonElement>("[data-warp]").forEach((b) => {
      b.onclick = () => this.hooks.onWarp(Number(b.dataset.warp));
    });
    this.el.querySelector<HTMLButtonElement>("[data-act='reset']")!.onclick = () => this.hooks.onReset();
    this.el.querySelector<HTMLButtonElement>("[data-act='hud']")!.onclick = () => this.hooks.onToggleHud();
    this.el.querySelector<HTMLSelectElement>("[data-k='slow']")!.onchange = (e) => {
      this.slowScale = Number((e.target as HTMLSelectElement).value) || 1;
      this.hooks.onSlowMo(this.slowScale);
    };
    this.el.querySelector<HTMLElement>("[data-k='errBadge']")!.onclick = () => {
      this.errDrawer.classList.toggle("hidden");
      this.renderErrors();
    };
    this.errDrawer.querySelector<HTMLButtonElement>("[data-act='closeErr']")!.onclick = () => this.errDrawer.classList.add("hidden");
    this.errDrawer.querySelector<HTMLButtonElement>("[data-act='clearErr']")!.onclick = () => {
      this.errors.length = 0;
      this.renderErrors();
      this.refresh();
    };

    // Thu thập lỗi tự động: console.error, window.error, unhandledrejection, lỗi tải resource (img/audio 404)
    this.origConsoleError = console.error.bind(console);
    console.error = (...args: unknown[]) => {
      this.pushError("console", args.map((a) => (a instanceof Error ? a.message : String(a))).join(" "));
      this.origConsoleError(...args);
    };
    this.onWinErr = (e) => this.pushError("error", `${e.message} (${e.filename}:${e.lineno})`);
    this.onRej = (e) => this.pushError("promise", String(e.reason));
    this.onResErr = (e) => {
      const t = e.target as HTMLElement | null;
      const src = (t as HTMLImageElement | null)?.src || (t as HTMLScriptElement | null)?.src;
      if (src) this.pushError("asset", `404/lỗi tải: ${src}`);
    };
    window.addEventListener("error", this.onWinErr);
    window.addEventListener("unhandledrejection", this.onRej);
    window.addEventListener("error", this.onResErr, true);

    scene.load.on(Phaser.Loader.Events.FILE_LOAD_ERROR, (file: Phaser.Loader.File) => {
      this.pushError("asset", `Phaser 404: ${file.key} (${file.url})`);
    });

    this.onFrame = (_t, dt) => {
      if (dt > 0) {
        this.fpsSamples.push(1000 / dt);
        if (this.fpsSamples.length > 90) this.fpsSamples.shift();
      }
    };
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.onFrame);

    this.timer = window.setInterval(() => {
      this.hooks.sendSandbox({ op: "ping", t: performance.now() });
      this.hooks.sendSandbox({ op: "perf" });
      this.refresh();
    }, 1000);
    this.refresh();
  }

  mount(root: HTMLElement) {
    root.append(this.el, this.errDrawer);
  }

  onSandboxMessage(m: Record<string, unknown>) {
    if (m.k === "pong" && typeof m.t === "number") {
      this.rttMs = Math.round(performance.now() - m.t);
    } else if (m.k === "perf") {
      this.srvTick = Number(m.tick) || 0;
      this.srvPatch = Number(m.patch) || 0;
      this.srvEntities = (Number(m.players) || 0) + (Number(m.beasts) || 0) + (Number(m.drops) || 0);
    }
  }

  pushError(kind: ErrorEntry["kind"], msg: string) {
    const at = new Date().toLocaleTimeString("vi-VN", { hour12: false });
    this.errors.push({ at, kind, msg: msg.slice(0, 260) });
    if (this.errors.length > 100) this.errors.shift();
    if (!this.errDrawer.classList.contains("hidden")) this.renderErrors();
  }

  private renderErrors() {
    const box = this.errDrawer.querySelector<HTMLElement>("[data-k='errLog']")!;
    if (!this.errors.length) { box.textContent = "Chưa ghi nhận lỗi nào."; return; }
    box.textContent = this.errors.map((e) => `[${e.at}] [${e.kind.toUpperCase()}] ${e.msg}`).join("\n");
  }

  private refresh() {
    const q = (k: string) => this.el.querySelector<HTMLElement>(`[data-k='${k}']`)!;
    const fps = Math.round(this.scene.game.loop.actualFps || 0);
    const sorted = [...this.fpsSamples].sort((a, b) => a - b);
    const low1 = sorted.length ? Math.round(sorted[Math.max(0, Math.floor(sorted.length * 0.05))]) : fps;
    const fpsEl = q("fps");
    fpsEl.textContent = `${fps} / ${low1}`;
    fpsEl.parentElement!.className = `sb-badge ${fps >= 50 ? "ok" : fps >= 30 ? "warn" : "err"}`;

    q("ren").textContent = this.scene.game.renderer.type === Phaser.WEBGL ? "WebGL" : "Canvas";
    const texCount = this.scene.textures.getTextureKeys().length;
    const objCount = this.scene.children.list.length;
    q("tex").textContent = `${texCount} / ${objCount}`;

    const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
    q("ram").textContent = mem ? `${(mem.usedJSHeapSize / 1048576).toFixed(0)}MB` : "n/a";
    q("rtt").textContent = `${this.rttMs}ms`;
    q("srv").textContent = `${this.srvTick.toFixed(1)}+${this.srvPatch.toFixed(1)}ms (${this.srvEntities})`;

    const errB = q("errBadge");
    q("errCount").textContent = String(this.errors.length);
    errB.className = this.errors.length ? "sb-badge err" : "sb-badge ok";
  }

  destroy() {
    clearInterval(this.timer);
    console.error = this.origConsoleError;
    window.removeEventListener("error", this.onWinErr);
    window.removeEventListener("unhandledrejection", this.onRej);
    window.removeEventListener("error", this.onResErr, true);
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.onFrame);
    this.el.remove();
    this.errDrawer.remove();
  }
}
