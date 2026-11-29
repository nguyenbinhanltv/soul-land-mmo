// Ngăn kéo Sân khấu Nhân vật, Võ Hồn, Phụ Thể, Pháp Tướng & 67 Hồn Thú (Khu 4 — Phòng Tập Dev).
// Cho phép xoay 8 hướng trực tiếp, đổi clip animation, tốc độ, phóng đại pixel-crisp, và sinh thẳng lên Khu 4.
import { BEASTS, BOSSES, NPCS, VOHON } from "../../../shared/data.ts";
import type { GameScene } from "../scenes/GameScene.ts";

const DIRS = ["s", "se", "e", "ne", "n", "nw", "w", "sw"] as const;

export interface CharShowcaseHooks {
  sendSandbox: (payload: Record<string, unknown>) => void;
  warpZone: (zone: number) => void;
}

export class SandboxCharShowcase {
  readonly el: HTMLDivElement;
  private rotTimer = 0;
  private dirIdx = 0;
  private manifestKeys = new Set<string>();
  private loaded = false;

  constructor(private scene: GameScene, private hooks: CharShowcaseHooks) {
    this.el = document.createElement("div");
    this.el.className = "sb-drawer hidden";
    this.el.innerHTML = `
      <div class="sb-drawer-head">
        <span class="sb-hud-title">Khu 4 · Sân Khấu 8 Hướng Nhân Vật, Võ Hồn, NPC & 67 Hồn Thú</span>
        <div class="sb-row">
          <button type="button" class="sb-btn sm primary" data-act="goK4">Tới Khu 4</button>
          <button type="button" class="sb-btn sm" data-act="close">Đóng</button>
        </div>
      </div>
      <div class="sb-drawer-body">
        <div class="sb-sec">
          <div class="sb-sec-title">1. Hồn Sư · 25 Võ Hồn · Phụ Thể · Vũ Khí · Pháp Tướng</div>
          <div class="sb-row">
            <select class="sb-select" data-k="vhSel">${VOHON.map((v) => `<option value="${v.id}">${v.name} (${v.rarity} · ${v.he})</option>`).join("")}</select>
            <button type="button" class="sb-btn primary" data-act="applyVh">Đổi Võ Hồn</button>
            <button type="button" class="sb-btn" data-act="ava">Bật/Tắt Chân Thân</button>
          </div>
          <div class="sb-row">
            <label class="sb-pill-note">Ngoại hình nhanh:</label>
            <select class="sb-select" data-k="sex" style="max-width:75px"><option value="0">Nam</option><option value="1">Nữ</option></select>
            <select class="sb-select" data-k="hair" style="max-width:85px">${[0, 1, 2, 3].map((i) => `<option value="${i}">Tóc #${i}</option>`).join("")}</select>
            <select class="sb-select" data-k="outfit" style="max-width:95px">${[0, 1, 2, 3, 4, 5].map((i) => `<option value="${i}">Áo #${i}</option>`).join("")}</select>
            <button type="button" class="sb-btn sm" data-act="applyLooks">Áp dụng</button>
          </div>
          <div class="sb-row">
            <button type="button" class="sb-btn sm" data-act="turnLeft">&lt;- Xoay trái</button>
            <button type="button" class="sb-btn sm" data-act="turnRight">Xoay phải -&gt;</button>
            <button type="button" class="sb-btn sm" data-act="autoTurn">Tự xoay 8 hướng</button>
            <span class="sb-badge" data-k="dirBadge">Hướng: s</span>
            <a class="sb-btn sm" href="?thu=phuthe" target="_blank" style="text-decoration:none">Soi Phụ Thể -&gt;</a>
            <a class="sb-btn sm" href="?thu=vukhi" target="_blank" style="text-decoration:none">Soi Vũ Khí -&gt;</a>
            <a class="sb-btn sm" href="?thu=phaptuong" target="_blank" style="text-decoration:none">Soi Pháp Tướng -&gt;</a>
          </div>
        </div>

        <div class="sb-sec">
          <div class="sb-sec-title">2. Kho 67 Hồn Thú & 30 Boss (Kiểm Sheet / Fallback / Sinh Khu 4)</div>
          <div class="sb-row">
            <input class="sb-input" data-k="beastSearch" placeholder="Tìm hồn thú / boss theo tên hoặc mã…">
            <select class="sb-select" data-k="beastKind" style="max-width:130px">
              <option value="beast">67 Hồn Thú</option>
              <option value="boss">30 Boss/Tinh Anh</option>
              <option value="npc">20 NPC</option>
            </select>
            <span class="sb-badge" data-k="beastCount">67</span>
          </div>
          <div class="sb-list" data-k="beastList"></div>
        </div>
      </div>
    `;

    this.el.querySelector<HTMLButtonElement>("[data-act='close']")!.onclick = () => this.hide();
    this.el.querySelector<HTMLButtonElement>("[data-act='goK4']")!.onclick = () => this.hooks.warpZone(4);
    this.el.querySelector<HTMLButtonElement>("[data-act='applyVh']")!.onclick = () => {
      const vohon = this.el.querySelector<HTMLSelectElement>("[data-k='vhSel']")!.value;
      this.hooks.sendSandbox({ op: "vohon", vohon, level: 99, rings: 9, stars: 5 });
    };
    this.el.querySelector<HTMLButtonElement>("[data-act='ava']")!.onclick = () => {
      this.hooks.sendSandbox({ op: "chanthan" });
    };
    this.el.querySelector<HTMLButtonElement>("[data-act='applyLooks']")!.onclick = () => {
      const sex = Number(this.el.querySelector<HTMLSelectElement>("[data-k='sex']")!.value);
      const hair = Number(this.el.querySelector<HTMLSelectElement>("[data-k='hair']")!.value);
      const outfitCol = Number(this.el.querySelector<HTMLSelectElement>("[data-k='outfit']")!.value);
      this.hooks.sendSandbox({ op: "looks", looks: { mode: "preset", sex, hair, hairCol: hair, outfitCol, skin: 0 } });
    };
    this.el.querySelector<HTMLButtonElement>("[data-act='turnLeft']")!.onclick = () => this.stepDir(-1);
    this.el.querySelector<HTMLButtonElement>("[data-act='turnRight']")!.onclick = () => this.stepDir(1);
    this.el.querySelector<HTMLButtonElement>("[data-act='autoTurn']")!.onclick = (e) => {
      const btn = e.target as HTMLButtonElement;
      if (this.rotTimer) {
        clearInterval(this.rotTimer); this.rotTimer = 0; btn.classList.remove("active");
      } else {
        btn.classList.add("active");
        this.rotTimer = window.setInterval(() => this.stepDir(1), 650);
      }
    };
    this.el.querySelector<HTMLInputElement>("[data-k='beastSearch']")!.oninput = () => this.renderEntities();
    this.el.querySelector<HTMLSelectElement>("[data-k='beastKind']")!.onchange = () => this.renderEntities();
  }

  mount(root: HTMLElement) { root.append(this.el); }

  async open() {
    this.el.classList.remove("hidden");
    if (!this.loaded) {
      this.loaded = true;
      const m = await fetch("sprites/manifest.json").then((r) => r.json()).catch(() => ({ sprites: [] }));
      for (const e of (m?.sprites ?? []) as ({ key: string } | string)[]) {
        this.manifestKeys.add(typeof e === "string" ? e : e.key);
      }
      this.renderEntities();
    }
  }

  hide() {
    this.el.classList.add("hidden");
    if (this.rotTimer) { clearInterval(this.rotTimer); this.rotTimer = 0; }
  }

  toggle() { if (this.el.classList.contains("hidden")) void this.open(); else this.hide(); }

  private stepDir(delta: number) {
    this.dirIdx = (this.dirIdx + delta + DIRS.length) % DIRS.length;
    const d = DIRS[this.dirIdx];
    this.el.querySelector<HTMLElement>("[data-k='dirBadge']")!.textContent = `Hướng: ${d}`;
    // Gửi một xung hướng rất ngắn (hoặc xoay nhân vật trên client) để quay mặt đúng 8 hướng trên sân khấu
    const vec: Record<string, [number, number]> = {
      s: [0, 1], se: [0.7, 0.7], e: [1, 0], ne: [0.7, -0.7],
      n: [0, -1], nw: [-0.7, -0.7], w: [-1, 0], sw: [-0.7, 0.7],
    };
    const [x, y] = vec[d];
    this.scene.room.send("input", { x: x * 0.25, y: y * 0.25, w: true });
    setTimeout(() => this.scene.room.send("input", { x: 0, y: 0, w: false }), 70);
  }

  private renderEntities() {
    const q = this.el.querySelector<HTMLInputElement>("[data-k='beastSearch']")!.value.trim().toLowerCase();
    const kind = this.el.querySelector<HTMLSelectElement>("[data-k='beastKind']")!.value;
    const list = this.el.querySelector<HTMLElement>("[data-k='beastList']")!;
    list.innerHTML = "";

    if (kind === "beast") {
      const items = BEASTS.filter((b) => !q || b.name.toLowerCase().includes(q) || b.id.toLowerCase().includes(q));
      this.el.querySelector<HTMLElement>("[data-k='beastCount']")!.textContent = String(items.length);
      for (const b of items) {
        const hasAnim = this.manifestKeys.has(`beast_${b.id}_anim`);
        const hasStatic = this.manifestKeys.has(`beast_${b.id}`);
        const badge = hasAnim ? "Anim thật" : hasStatic ? "Tĩnh 3 hướng" : "Code fallback";
        const card = document.createElement("div");
        card.className = "sb-card";
        card.innerHTML = `<div class="sb-card-name" title="${b.id}">${b.name}</div><div class="sb-card-sub">${b.id} · ${badge}</div>`;
        card.onclick = () => {
          this.hooks.warpZone(4);
          this.hooks.sendSandbox({ op: "clear", keepDummies: true });
          this.hooks.sendSandbox({ op: "flags", beastAi: "idle" });
          this.hooks.sendSandbox({ op: "spawn", kind: "beast", id: b.id, years: 1000, count: 1, atZone: 4 });
        };
        list.append(card);
      }
    } else if (kind === "boss") {
      const items = BOSSES.filter((b) => !q || b.name.toLowerCase().includes(q) || b.id.toLowerCase().includes(q));
      this.el.querySelector<HTMLElement>("[data-k='beastCount']")!.textContent = String(items.length);
      for (const b of items) {
        const rk = b.rank === 3 ? "world" : b.rank === 2 ? "king" : "elite";
        const rkLabel = b.rank === 3 ? "Boss Thế Giới" : b.rank === 2 ? "Thú Vương" : "Tinh Anh";
        const card = document.createElement("div");
        card.className = "sb-card";
        card.innerHTML = `<div class="sb-card-name" title="${b.id}">${b.name}</div><div class="sb-card-sub">${rkLabel} · gốc ${b.species}</div>`;
        card.onclick = () => {
          this.hooks.warpZone(4);
          this.hooks.sendSandbox({ op: "clear", keepDummies: true });
          this.hooks.sendSandbox({ op: "flags", beastAi: "idle" });
          this.hooks.sendSandbox({ op: "spawn", kind: rk, id: b.id, years: b.rank === 1 ? 10000 : 100000, count: 1, atZone: 4 });
        };
        list.append(card);
      }
    } else {
      const items = NPCS.filter((n) => !q || n.name.toLowerCase().includes(q) || n.id.toLowerCase().includes(q));
      this.el.querySelector<HTMLElement>("[data-k='beastCount']")!.textContent = String(items.length);
      for (const n of items) {
        const hasSheet = this.manifestKeys.has(`lpc_${n.id}`);
        const card = document.createElement("div");
        card.className = "sb-card";
        card.innerHTML = `<div class="sb-card-name" title="${n.id}">${n.name}</div><div class="sb-card-sub">${n.role} · ${hasSheet ? "Sheet LPC" : n.looks ? "LPC ghép" : "Biển hiệu"}</div>`;
        card.onclick = () => this.hooks.warpZone(0);
        list.append(card);
      }
    }
  }

  destroy() {
    if (this.rotTimer) clearInterval(this.rotTimer);
    this.el.remove();
  }
}
