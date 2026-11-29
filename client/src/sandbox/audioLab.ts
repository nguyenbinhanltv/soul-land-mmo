// Ngăn kéo Audio & SFX Mixer (Phòng Tập Dev):
// thử trực tiếp toàn bộ 29 nhạc nền / lớp giao chiến / khúc ngắn jingle và 258 nhóm SFX qua AudioManager thật của GameScene.
import { MAPS } from "../../../shared/data.ts";
import { SFX_IDS } from "../audio/sfxData.ts";
import type { AudioChannel } from "../audio/AudioManager.ts";
import type { MusicEvent, MusicManifest } from "../audio/music.ts";
import type { GameScene } from "../scenes/GameScene.ts";

const JINGLES: { id: MusicEvent; label: string }[] = [
  { id: "level_up", label: "Lên cấp" },
  { id: "ring_absorb", label: "Hấp thụ hồn hoàn" },
  { id: "crit_big", label: "Chí mạng lớn" },
  { id: "boss_down", label: "Hạ Boss" },
  { id: "quest_accept", label: "Nhận nhiệm vụ" },
  { id: "quest_complete", label: "Xong nhiệm vụ" },
  { id: "arena_win", label: "Thắng Đấu Trường" },
  { id: "arena_lose", label: "Thua Đấu Trường" },
];

export class SandboxAudioLab {
  readonly el: HTMLDivElement;
  private musicTracks: MusicManifest["tracks"] = [];
  private loaded = false;

  constructor(private scene: GameScene) {
    this.el = document.createElement("div");
    this.el.className = "sb-drawer hidden";
    const s = scene.audio.getSettings();
    this.el.innerHTML = `
      <div class="sb-drawer-head">
        <span class="sb-hud-title">Bộ Trộn Âm Thanh & Kho SFX (29 Nhạc · 258 Nhóm SFX)</span>
        <div class="sb-row">
          <button type="button" class="sb-btn sm danger" data-act="mute">${s.muted ? "Bỏ tắt tiếng" : "Tắt toàn bộ"}</button>
          <button type="button" class="sb-btn sm" data-act="close">Đóng</button>
        </div>
      </div>
      <div class="sb-drawer-body">
        <div class="sb-sec">
          <div class="sb-sec-title">Âm lượng từng kênh</div>
          <div class="sb-grid2" data-k="mix">
            ${([["master", "Tổng"], ["music", "Nhạc nền"], ["sfx", "Hiệu ứng"], ["ui", "Giao diện"], ["ambient", "Môi trường"]] as const)
              .map(([k, lb]) => `<label class="sb-field"><span>${lb}</span><input class="sb-range" type="range" min="0" max="1" step="0.05" data-vol="${k}" value="${s[k]}"><span data-val="${k}">${Math.round(s[k] * 100)}%</span></label>`)
              .join("")}
          </div>
        </div>
        <div class="sb-sec">
          <div class="sb-sec-title">Nhạc nền, Lớp giao chiến (Stem) & Khúc ngắn (Jingle)</div>
          <div class="sb-row">
            <select class="sb-select" data-k="mapMusic">${Object.values(MAPS).map((m) => `<option value="${m.id}">${m.name}</option>`).join("")}</select>
            <button type="button" class="sb-btn primary" data-act="playMap">Phát nhạc map</button>
            <button type="button" class="sb-btn" data-act="combat">Bật Stem chiến đấu</button>
            <button type="button" class="sb-btn" data-act="boss">Nhạc Boss Pha 2</button>
            <button type="button" class="sb-btn" data-act="calm">Về thám hiểm</button>
          </div>
          <div class="sb-row">
            ${JINGLES.map((j) => `<button type="button" class="sb-btn sm" data-jingle="${j.id}">${j.label}</button>`).join("")}
          </div>
          <div class="sb-pill-note" data-k="musicInfo">Danh sách track sẽ tải khi mở ngăn kéo.</div>
        </div>
        <div class="sb-sec">
          <div class="sb-sec-title">Kho SFX (${SFX_IDS.length} nhóm)</div>
          <div class="sb-row">
            <input class="sb-input" data-k="sfxSearch" placeholder="Tìm nhóm SFX (vd: swing, hit, skill, beast, ring, ui, amb, pk…)">
            <select class="sb-select" data-k="sfxCh" style="max-width:110px">
              <option value="sfx">Kênh SFX</option>
              <option value="ui">Kênh UI</option>
              <option value="ambient">Kênh Môi trường</option>
            </select>
            <span class="sb-badge" data-k="sfxCount">${SFX_IDS.length}</span>
          </div>
          <div class="sb-list" data-k="sfxList"></div>
        </div>
      </div>
    `;

    this.el.querySelector<HTMLButtonElement>("[data-act='close']")!.onclick = () => this.hide();
    this.el.querySelector<HTMLButtonElement>("[data-act='mute']")!.onclick = (e) => {
      const next = !this.scene.audio.getSettings().muted;
      this.scene.audio.updateSettings({ muted: next });
      (e.target as HTMLButtonElement).textContent = next ? "Bỏ tắt tiếng" : "Tắt toàn bộ";
    };
    this.el.querySelectorAll<HTMLInputElement>("[data-vol]").forEach((inp) => {
      inp.oninput = () => {
        const k = inp.dataset.vol as "master" | "music" | "sfx" | "ui" | "ambient";
        const v = Number(inp.value);
        this.scene.audio.updateSettings({ [k]: v });
        this.el.querySelector<HTMLElement>(`[data-val='${k}']`)!.textContent = `${Math.round(v * 100)}%`;
      };
    });
    this.el.querySelector<HTMLButtonElement>("[data-act='playMap']")!.onclick = () => {
      const m = this.el.querySelector<HTMLSelectElement>("[data-k='mapMusic']")!.value;
      void this.scene.audio.unlock().then(() => this.scene.audio.music?.setMap(m));
    };
    this.el.querySelector<HTMLButtonElement>("[data-act='combat']")!.onclick = () => {
      void this.scene.audio.unlock().then(() => this.scene.audio.music?.combatPulse());
    };
    this.el.querySelector<HTMLButtonElement>("[data-act='boss']")!.onclick = () => {
      void this.scene.audio.unlock().then(() => {
        this.scene.audio.music?.setBattle(true);
        this.scene.audio.music?.setBossPhase(2);
      });
    };
    this.el.querySelector<HTMLButtonElement>("[data-act='calm']")!.onclick = () => {
      this.scene.audio.music?.setBattle(false);
      this.scene.audio.music?.setBossPhase(0);
    };
    this.el.querySelectorAll<HTMLButtonElement>("[data-jingle]").forEach((b) => {
      b.onclick = () => {
        void this.scene.audio.unlock().then(() => this.scene.audio.music?.jingle(b.dataset.jingle as MusicEvent));
      };
    });
    this.el.querySelector<HTMLInputElement>("[data-k='sfxSearch']")!.oninput = () => this.renderSfx();
  }

  mount(root: HTMLElement) { root.append(this.el); }

  private bankGroups: string[] = [];

  async open() {
    this.el.classList.remove("hidden");
    if (!this.loaded) {
      this.loaded = true;
      const m = await fetch("audio/music/manifest.json").then((r) => r.json()).catch(() => ({ tracks: [] })) as MusicManifest;
      this.musicTracks = m.tracks ?? [];
      await this.scene.audio.bank?.loadManifest().catch(() => {});
      await Promise.all(["combat", "skill", "beast", "world", "steps", "amb", "amb-lanh", "amb-nuoc", "ui", "pk"]
        .map((p) => this.scene.audio.bank?.ensure(p).catch(() => {})));
      this.bankGroups = [...new Set((this.scene.audio.bank?.clips() ?? []).map((c) => c.group))];
      const info = this.el.querySelector<HTMLElement>("[data-k='musicInfo']")!;
      const byKind = (k: string) => this.musicTracks.filter((t) => t.kind === k).length;
      info.textContent = `Đã nạp ${this.musicTracks.length} track nhạc (${byKind("map")} map · ${byKind("battle")} boss · ${byKind("stem")} stem · ${byKind("jingle")} jingle) và ${this.bankGroups.length} nhóm CC0 SFX.`;
      this.renderSfx();
    }
  }

  hide() { this.el.classList.add("hidden"); }
  toggle() { if (this.el.classList.contains("hidden")) void this.open(); else this.hide(); }

  private renderSfx() {
    const q = this.el.querySelector<HTMLInputElement>("[data-k='sfxSearch']")!.value.trim().toLowerCase();
    const list = this.el.querySelector<HTMLElement>("[data-k='sfxList']")!;
    const entries: { id: string; bank: boolean }[] = [
      ...this.bankGroups.map((id) => ({ id, bank: true })),
      ...SFX_IDS.map((id) => ({ id, bank: false })),
    ].filter((e) => !q || e.id.toLowerCase().includes(q));
    this.el.querySelector<HTMLElement>("[data-k='sfxCount']")!.textContent = String(entries.length);
    list.innerHTML = "";
    for (const entry of entries) {
      const card = document.createElement("div");
      card.className = "sb-card";
      card.innerHTML = `<div class="sb-card-name" title="${entry.id}">${entry.id}</div><div class="sb-card-sub">${entry.bank ? "CC0 Bank" : "Tổng hợp"} · Bấm để phát</div>`;
      card.onclick = () => {
        const ch = this.el.querySelector<HTMLSelectElement>("[data-k='sfxCh']")!.value as AudioChannel;
        void this.scene.audio.unlock().then(() => {
          if (entry.bank) this.scene.audio.playGroup(entry.id, null, { channel: ch });
          else this.scene.audio.play(entry.id as (typeof SFX_IDS)[number]);
        });
      };
      list.append(card);
    }
  }

  destroy() { this.el.remove(); }
}
