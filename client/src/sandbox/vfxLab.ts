// Ngăn kéo VFX Lab (Phòng Tập Dev): duyệt và bắn trực tiếp 620 `fx_*` trong manifest.json + 19 `fx_pfx_*` PixelFX
// và các mẫu SkillFx theo 8 nguyên tố ngay trên bản đồ hoặc lặp trên Bù nhìn D2 (Khu 1).
import Phaser from "phaser";
import { TILE } from "../../../shared/data.ts";
import { worldToScreen, SPR } from "../iso.ts";
import { fxPrefs, setFxPrefs, type FxLevel } from "../combatFx.ts";
import { loadPixelfx, playPfx } from "../pixelfx.ts";
import { ELEMENTS, type Element } from "../audio/soundMap.ts";
import { FX_KINDS, ELEMENT_NAME, FX_KIND_NAME, type FxKind } from "../skillFx.ts";
import type { GameScene } from "../scenes/GameScene.ts";

interface ManifestSprite { key: string; frame?: [number, number]; }
interface PfxMeta { fps: number; frame: [number, number]; pivot: [number, number]; }

export class SandboxVfxLab {
  readonly el: HTMLDivElement;
  private fxKeys: ManifestSprite[] = [];
  private pfxMeta: Record<string, PfxMeta> = {};
  private loaded = false;
  private loopTimer = 0;
  private activeKey = "";

  constructor(private scene: GameScene) {
    this.el = document.createElement("div");
    this.el.className = "sb-drawer hidden";
    this.el.innerHTML = `
      <div class="sb-drawer-head">
        <span class="sb-hud-title">Kho Kiểm Thử VFX (Manifest 620+ & PixelFX 19)</span>
        <button type="button" class="sb-btn sm" data-act="close">Đóng</button>
      </div>
      <div class="sb-drawer-body">
        <div class="sb-sec">
          <div class="sb-sec-title">Cấu hình hiệu ứng & SkillFx theo hệ</div>
          <div class="sb-row">
            <label class="sb-pill-note">Mức FX:</label>
            <select class="sb-select" data-k="fxLevel" style="max-width:100px">
              <option value="low">Thấp (low)</option>
              <option value="mid">Vừa (mid)</option>
              <option value="high">Cao (high)</option>
            </select>
            <label class="sb-check"><input type="checkbox" data-k="reduce"> Giảm chuyển động</label>
            <label class="sb-check"><input type="checkbox" data-k="onDummy"> Bắn tại Bù nhìn D2</label>
            <label class="sb-check"><input type="checkbox" data-k="loop"> Lặp 1.6s</label>
          </div>
          <div class="sb-row">
            <select class="sb-select" data-k="el">${ELEMENTS.map((e) => `<option value="${e}">${ELEMENT_NAME[e] ?? e}</option>`).join("")}</select>
            <select class="sb-select" data-k="kind">${FX_KINDS.map((k) => `<option value="${k}">${FX_KIND_NAME[k] ?? k}</option>`).join("")}</select>
            <button type="button" class="sb-btn primary" data-act="castSkillFx">Bắn SkillFx</button>
          </div>
        </div>
        <div class="sb-sec">
          <div class="sb-row">
            <input class="sb-input" data-k="search" placeholder="Tìm key VFX (vd: fx_pfx_, hoa, loi, bang, kiem…)">
            <select class="sb-select" data-k="src" style="max-width:130px">
              <option value="all">Tất cả nguồn</option>
              <option value="pfx">PixelFX (19)</option>
              <option value="manifest">Manifest fx_*</option>
            </select>
            <span class="sb-badge" data-k="count">0</span>
          </div>
          <div class="sb-list" data-k="list"></div>
        </div>
      </div>
    `;

    const lvSel = this.el.querySelector<HTMLSelectElement>("[data-k='fxLevel']")!;
    lvSel.value = fxPrefs.level;
    lvSel.onchange = () => setFxPrefs({ level: lvSel.value as FxLevel });
    const redCb = this.el.querySelector<HTMLInputElement>("[data-k='reduce']")!;
    redCb.checked = fxPrefs.reduce;
    redCb.onchange = () => setFxPrefs({ reduce: redCb.checked });

    this.el.querySelector<HTMLButtonElement>("[data-act='close']")!.onclick = () => this.hide();
    this.el.querySelector<HTMLButtonElement>("[data-act='castSkillFx']")!.onclick = () => this.castSkillFx();
    this.el.querySelector<HTMLInputElement>("[data-k='search']")!.oninput = () => this.renderList();
    this.el.querySelector<HTMLSelectElement>("[data-k='src']")!.onchange = () => this.renderList();
    this.el.querySelector<HTMLInputElement>("[data-k='loop']")!.onchange = (e) => {
      const on = (e.target as HTMLInputElement).checked;
      clearInterval(this.loopTimer);
      if (on && this.activeKey) {
        this.loopTimer = window.setInterval(() => { if (this.activeKey) this.playKey(this.activeKey); }, 1600);
      }
    };
  }

  mount(root: HTMLElement) { root.append(this.el); }

  async open() {
    this.el.classList.remove("hidden");
    if (!this.loaded) {
      this.loaded = true;
      await loadPixelfx().catch(() => {});
      const [m, p] = await Promise.all([
        fetch("sprites/manifest.json").then((r) => r.json()).catch(() => ({ sprites: [] })),
        fetch("sprites/pixelfx.json").then((r) => r.json()).catch(() => ({})),
      ]);
      this.fxKeys = ((m?.sprites ?? []) as (ManifestSprite | string)[])
        .filter((e): e is ManifestSprite => typeof e !== "string" && /^fx_/.test(e.key));
      this.pfxMeta = (p ?? {}) as Record<string, PfxMeta>;
      this.renderList();
    }
  }

  hide() {
    this.el.classList.add("hidden");
    clearInterval(this.loopTimer);
  }

  toggle() {
    if (this.el.classList.contains("hidden")) void this.open(); else this.hide();
  }

  private targetScreenPos() {
    const onDummy = this.el.querySelector<HTMLInputElement>("[data-k='onDummy']")!.checked;
    if (onDummy) return worldToScreen(15 * TILE, 11 * TILE);
    const me = this.scene.players.get(this.scene.me);
    if (me) return { x: me.root.x, y: me.root.y };
    const p = this.scene.room.state.players?.get(this.scene.me);
    return worldToScreen(p?.x ?? 40 * TILE, p?.y ?? 30 * TILE);
  }

  private castSkillFx() {
    const el = this.el.querySelector<HTMLSelectElement>("[data-k='el']")!.value as Element;
    const kind = this.el.querySelector<HTMLSelectElement>("[data-k='kind']")!.value as FxKind;
    const pos = this.targetScreenPos();
    const sc = this.scene as unknown as { skfx?: { play?: (...a: unknown[]) => void; cast?: (...a: unknown[]) => void } };
    const skfx = sc.skfx as Record<string, (...a: unknown[]) => void> | undefined;
    if (skfx?.cast) skfx.cast(el, kind, pos.x, pos.y, pos.x + 70, pos.y, 64, 2);
    else if (skfx?.play) skfx.play(el, kind, pos.x, pos.y, pos.x + 70, pos.y, 64, 2);
  }

  private renderList() {
    const q = this.el.querySelector<HTMLInputElement>("[data-k='search']")!.value.trim().toLowerCase();
    const src = this.el.querySelector<HTMLSelectElement>("[data-k='src']")!.value;
    const items: { key: string; sub: string; isPfx: boolean; frame?: [number, number] }[] = [];
    if (src === "all" || src === "pfx") {
      for (const [k, meta] of Object.entries(this.pfxMeta)) {
        if (!q || k.toLowerCase().includes(q)) items.push({ key: k, sub: `PixelFX · ${meta.frame[0]}×${meta.frame[1]} @${meta.fps}fps`, isPfx: true, frame: meta.frame });
      }
    }
    if (src === "all" || src === "manifest") {
      for (const e of this.fxKeys) {
        if (e.key in this.pfxMeta) continue;
        if (!q || e.key.toLowerCase().includes(q)) items.push({ key: e.key, sub: e.frame ? `Sheet ${e.frame[0]}×${e.frame[1]}` : "Ảnh tĩnh", isPfx: false, frame: e.frame });
      }
    }
    this.el.querySelector<HTMLElement>("[data-k='count']")!.textContent = String(items.length);
    const list = this.el.querySelector<HTMLElement>("[data-k='list']")!;
    list.innerHTML = "";
    for (const it of items.slice(0, 180)) {
      const card = document.createElement("div");
      card.className = `sb-card${this.activeKey === it.key ? " active" : ""}`;
      card.innerHTML = `<div class="sb-card-name" title="${it.key}">${it.key}</div><div class="sb-card-sub">${it.sub}</div>`;
      card.onclick = () => {
        this.activeKey = it.key;
        list.querySelectorAll(".sb-card.active").forEach((c) => c.classList.remove("active"));
        card.classList.add("active");
        this.playKey(it.key, it.frame);
      };
      list.append(card);
    }
  }

  private playKey(key: string, frame?: [number, number]) {
    const pos = this.targetScreenPos();
    const sc = this.scene as unknown as { svis?: { sheets?: unknown } };
    if (key in this.pfxMeta && sc.svis?.sheets) {
      playPfx(sc.svis.sheets as Parameters<typeof playPfx>[0], key, { x: pos.x, y: pos.y });
      return;
    }
    const fire = () => {
      if (!this.scene.textures.exists(key)) return;
      const tex = this.scene.textures.get(key);
      const count = tex.frameTotal - 1;
      if (count > 1) {
        const animKey = `sb_vfx_${key}`;
        if (!this.scene.anims.exists(animKey)) {
          this.scene.anims.create({
            key: animKey,
            frames: this.scene.anims.generateFrameNumbers(key, { start: 0, end: count - 1 }),
            frameRate: 14,
            repeat: 0,
          });
        }
        const sp = this.scene.add.sprite(pos.x, pos.y, key).setDepth(99975).setScale(SPR);
        sp.once(Phaser.Animations.Events.ANIMATION_COMPLETE, () => sp.destroy());
        sp.play(animKey);
      } else {
        const im = this.scene.add.image(pos.x, pos.y, key).setDepth(99975).setScale(SPR);
        this.scene.tweens.add({ targets: im, alpha: 0, scale: SPR * 1.25, duration: 550, onComplete: () => im.destroy() });
      }
    };
    if (this.scene.textures.exists(key)) { fire(); return; }
    const url = `sprites/iso/fx/${key.slice(3)}.png`;
    if (frame) this.scene.load.spritesheet(key, url, { frameWidth: frame[0], frameHeight: frame[1] });
    else this.scene.load.image(key, url);
    this.scene.load.once(Phaser.Loader.Events.COMPLETE, fire);
    this.scene.load.start();
  }

  destroy() {
    clearInterval(this.loopTimer);
    this.el.remove();
  }
}
