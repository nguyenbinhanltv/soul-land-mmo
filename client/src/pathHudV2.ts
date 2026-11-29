// Thanh HUD Con Đường Tu Luyện v2 "Thủy Mặc Thần Kim" + 3-Layer VFX/SFX cho GameScene chính.
// Đồng bộ trọn vẹn từ Phòng Tập Dev v2.0: Liên Kích 3 nhịp + 4 Kỹ năng chủ động (tự đổi bộ Cơ Giáp) + 2 Nội tại + Tuyệt kỹ R + Cờ Chính–Tà Opt-in.
import "./pathHudV2.css";
import type { Room } from "colyseus.js";
import { pathDefOf, type CultivationPathId, type GenderId } from "../../shared/v2.ts";
import { activeCombosOf, activeSkillsOf, combatKitOf, type SkillSlot } from "../../shared/pathSkills.ts";
import { PathFxV2 } from "./pathFxV2.ts";
import type { GameScene } from "./scenes/GameScene.ts";

export interface PathServerMsg {
  k?: string;
  path?: CultivationPathId;
  gender?: GenderId;
  res?: number;
  ultT?: number;
  ultCd?: number;
  actCd?: number[];
  skillCds?: number[];
  comboStep?: number;
  comboT?: number;
  perfectParryCount?: number;
  reactionCount?: number;
  pvpFlag?: number;
  pvpToggleCd?: number;
  overclock?: boolean;
  overheatT?: number;
  mechaActive?: boolean;
  mechaHull?: number;
  mechaHullMax?: number;
  evilStacks?: number;
  wanted?: boolean;
  seals?: number;
  honDaoRank?: number;
  armorTier?: number;
  armorTitle?: string;
  mechaTier?: number;
  synergyPct?: number;
}

export class PathHudV2 {
  private el: HTMLDivElement;
  private fx: PathFxV2 | null = null;
  private state: PathServerMsg | null = null;
  private minimized = false;
  private onKey: (e: KeyboardEvent) => void;

  constructor(private room: Room, scene?: GameScene) {
    if (scene) this.fx = new PathFxV2(scene);
    this.el = document.createElement("div");
    this.el.className = "v2h-wrap";
    this.el.id = "path-hud-v2";
    document.body.append(this.el);

    // Phím tắt Alt+Space (Combo 3 nhịp), Alt+1..4 (4 Kỹ năng Đạo), Alt+R (Tuyệt kỹ) — không xung đột phím gốc của game!
    this.onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (!e.altKey) return;
      if (e.code === "Space") {
        e.preventDefault();
        this.room.send("path", { op: "combo" });
      } else if (e.key === "1" || e.key === "2" || e.key === "3" || e.key === "4") {
        e.preventDefault();
        this.room.send("path", { op: "skill", slot: Number(e.key) });
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        this.room.send("path", { op: "ult" });
      }
    };
    window.addEventListener("keydown", this.onKey);
  }

  update(m: Record<string, unknown>) {
    if (!m) return;
    if (m.k === "fx") {
      this.fx?.onFx(m);
      return;
    }
    const msg = m as PathServerMsg;
    if (msg.k !== "state" || !msg.path) return;
    this.state = msg;
    this.render();
  }

  private render() {
    const s = this.state;
    if (!s || !s.path) return;
    const def = pathDefOf(s.path);
    const kit = combatKitOf(s.path);
    const mechaOn = s.path === "co_giap" && !!s.mechaActive;
    const skills = activeSkillsOf(s.path, mechaOn);
    const combos = activeCombosOf(s.path, mechaOn);
    const step = Math.max(0, Math.min(3, s.comboStep ?? 0));
    const nextIdx = (step >= 3 ? 0 : step) as 0 | 1 | 2;
    const nextCombo = combos[nextIdx] ?? combos[0];

    const gSym = s.gender === "female" ? "♀" : "♂";
    const res = Math.max(0, Math.min(100, s.res ?? 0));
    const flag = s.pvpFlag ?? 0;
    const pvpClass = flag === 2 ? "wanted" : flag === 1 ? "guard" : "";
    const pvpLabel = flag === 2 ? "TRUY NÃ!" : flag === 1 ? "Hộ Đạo Sứ" : "PvE An Toàn";
    const pvpTitle = s.path === "ta_hon"
      ? "Tà Hồn Sư: cờ Truy Nã tự kích khi Sát Khí cao"
      : "Bấm tại Thành / Vùng An Toàn để bật/tắt cờ Hộ Đạo Sứ Săn Tà (Opt-in, thua không mất đồ)";

    this.el.classList.toggle("min", this.minimized);
    this.el.style.borderColor = `${def.color}88`;

    if (this.minimized) {
      this.el.innerHTML = `<div class="v2h-top">
        <span class="v2h-title" style="color:${def.color}">${gSym} ${def.shortName} · ${res}%</span>
        <div class="v2h-right">
          <button type="button" class="v2h-pvp ${pvpClass}" data-pvp="1" title="${pvpTitle}">${pvpLabel}</button>
          <button type="button" class="v2h-toggle" data-min="1">Mở</button>
        </div>
      </div>`;
      this.bindCommon(flag);
      return;
    }

    let zone = "";
    let fillCol = def.color;
    if (s.path === "hon_dao") {
      zone = `<span class="v2h-zone" style="left:70%;width:20%;background:rgba(255,212,82,0.42)"></span>`;
      if (s.overclock) fillCol = "#ffd452";
      else if ((s.overheatT ?? 0) > 0) fillCol = "#ff5544";
    } else if (s.path === "ta_hon") {
      zone = `<span class="v2h-zone" style="left:80%;width:20%;background:rgba(255,60,95,0.45)"></span>`;
    }

    const cds = s.skillCds ?? [0, 0, 0, 0];
    const ultCd = s.ultCd ?? 0;
    const ultOn = (s.ultT ?? 0) > 0 || mechaOn;
    const empowered = !!s.overclock || ultOn;
    const synBadge = (s.synergyPct ?? 0) > 0 ? ` · Vạn Đạo +${s.synergyPct}%` : "";
    const canUp = s.path === "dau_khai" || s.path === "co_giap" || s.path === "hon_dao" || s.path === "the_tu";

    this.el.innerHTML = `
      <div class="v2h-top">
        <div class="v2h-id">
          <span class="v2h-title" style="color:${def.color}">${gSym} ${def.shortName}${synBadge}</span>
          <span class="v2h-combo" title="Chuỗi Liên Kích 3 Nhịp (Alt+Space hoặc bấm Đòn)">
            <i class="${step >= 1 ? "on" : ""}"></i>
            <i class="${step >= 2 ? "on" : ""}"></i>
            <i class="${step >= 3 ? "on" : ""}"></i>
          </span>
          <span class="v2h-pas">
            ${kit.passives.map((pas) => `<em title="${pas.name}: ${pas.desc}">${pas.icon} ${pas.name}</em>`).join("")}
          </span>
        </div>
        <div class="v2h-right">
          ${canUp ? `<button type="button" class="v2h-toggle" data-up="1" title="Đột phá bậc tiếp theo của Con Đường">Đột phá</button>` : ""}
          <button type="button" class="v2h-pvp ${pvpClass}" data-pvp="1" title="${pvpTitle}">${pvpLabel}${s.pvpToggleCd ? ` (${Math.ceil(s.pvpToggleCd)}s)` : ""}</button>
          <button type="button" class="v2h-toggle" data-min="1">Gọn</button>
        </div>
      </div>
      <div class="v2h-meter">
        <div class="v2h-fill" style="width:${res}%;background:${fillCol}"></div>
        ${zone}
        <span class="v2h-val">${def.resourceName}: ${res}/100${s.mechaActive ? ` · Hull ${s.mechaHull}/${s.mechaHullMax}` : ""}${(s.reactionCount ?? 0) > 0 ? ` · Phản ứng: ${s.reactionCount}` : ""}</span>
      </div>
      <div class="v2h-acts">
        <button type="button" class="v2h-btn combo" data-combo="1" title="[Alt+Space] ${nextCombo.name} (×${nextCombo.dmgMult} ATK)">
          <kbd>Alt+Sp</kbd>
          <b>⚔</b>
          <span>Đòn ${nextCombo.step}/3</span>
        </button>
        ${skills.map((sk, i) => {
          const cd = cds[i] ?? 0;
          const onCd = cd > 0.05;
          return `
            <button type="button" class="v2h-btn ${onCd ? "cd" : empowered ? "emp" : ""}" data-skill="${sk.slot}" title="[Alt+${sk.slot}] ${sk.name}: ${sk.desc} (CD ${sk.cdSec}s)" style="border-bottom:2px solid ${sk.color}">
              <kbd>Alt+${sk.slot}</kbd>
              <b>${sk.icon}</b>
              <span>${sk.shortName}</span>
              ${onCd ? `<i class="v2h-veil">${cd.toFixed(1)}s</i>` : ""}
            </button>`;
        }).join("")}
        <button type="button" class="v2h-btn ult ${ultOn ? "on" : ultCd > 0.05 ? "cd" : ""}" data-ult="1" title="[Alt+R] ${kit.ult.name}: ${kit.ult.desc}">
          <kbd>Alt+R</kbd>
          <b>${mechaOn ? "▲" : "★"}</b>
          <span>${(s.ultT ?? 0) > 0 ? `${s.ultT}s` : mechaOn ? "Thoát Hiểm" : def.ultName}</span>
          ${ultCd > 0.05 && !ultOn ? `<i class="v2h-veil">${Math.ceil(ultCd)}s</i>` : ""}
        </button>
      </div>
    `;

    this.bindCommon(flag);
    const upBtn = this.el.querySelector<HTMLButtonElement>("[data-up]");
    if (upBtn) upBtn.onclick = () => this.room.send("path", { op: "upgrade" });
    const cb = this.el.querySelector<HTMLButtonElement>("[data-combo]");
    if (cb) cb.onclick = () => this.room.send("path", { op: "combo" });
    this.el.querySelectorAll<HTMLButtonElement>("[data-skill]").forEach((b) => {
      b.onclick = () => this.room.send("path", { op: "skill", slot: Number(b.dataset.skill) as SkillSlot });
    });
    const ub = this.el.querySelector<HTMLButtonElement>("[data-ult]");
    if (ub) ub.onclick = () => this.room.send("path", { op: "ult" });
  }

  private bindCommon(flag: number) {
    const minBtn = this.el.querySelector<HTMLButtonElement>("[data-min]");
    if (minBtn) minBtn.onclick = () => { this.minimized = !this.minimized; this.render(); };
    const pvpBtn = this.el.querySelector<HTMLButtonElement>("[data-pvp]");
    if (pvpBtn) {
      pvpBtn.onclick = () => {
        if (this.state?.path === "ta_hon") return;
        this.room.send("path", { op: "pvp", on: flag !== 1 });
      };
    }
  }

  destroy() {
    window.removeEventListener("keydown", this.onKey);
    this.fx?.destroy();
    this.el.remove();
  }
}
