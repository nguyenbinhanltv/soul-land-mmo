// UI/UX Kit v2 "Thủy Mặc Thần Kim":
// - Cụm Hành Động Hợp Nhất (Bottom-Center Zero-Overlap): Combo 3 nhịp + Tài nguyên + 4 Kỹ năng Q/E/C/V + 2 Bị động + Tuyệt kỹ R.
// - Thanh Mục Tiêu / Boss Bar (Top-Center): hiển thị HP, Khiên, Dấu ấn trạng thái và Thanh Gồng Đòn Nguy Hiểm (Telegraph Cast Bar).
import {
  ARMOR_TIERS, HON_DAO_KITS, MECHA_TIERS, pathDefOf,
  type PathProtoState,
} from "../../../shared/sandboxPaths.ts";
import {
  activeCombosOf, activeSkillsOf, combatKitOf,
  type SkillSlot,
} from "../../../shared/pathSkills.ts";

export interface TargetBarData {
  name: string;
  subtitle?: string;
  hp: number;
  maxHp: number;
  shield?: number;
  shieldMax?: number;
  marks?: string[];
  castName?: string;
  castPct?: number;
  castDanger?: boolean;
  phase?: number;
}

const MARK_LABELS: Record<string, string> = {
  resonant: "★ Cộng Hưởng",
  shocked: "◆ Cảm Điện",
  bleed: "● Huyết Ấn",
  armor_break: "▲ Phá Giáp",
  vuln: "◎ Trọng Thương",
  locked: "◈ Khóa Mục Tiêu",
};

export class SandboxPathBar {
  readonly el: HTMLDivElement;
  readonly bossEl: HTMLDivElement;
  private hideBossAt = 0;
  private hideTimer = 0;

  constructor(private sendSandbox: (payload: Record<string, unknown>) => void) {
    this.el = document.createElement("div");
    this.el.className = "sb-pathbar";
    this.el.innerHTML = `<div class="sb-pb-empty">Đang nạp Cụm Chiến Đấu Vạn Đạo v2…</div>`;

    this.bossEl = document.createElement("div");
    this.bossEl.className = "sb-bossbar hidden";

    this.hideTimer = window.setInterval(() => {
      if (this.hideBossAt > 0 && Date.now() > this.hideBossAt) {
        this.hideBossAt = 0;
        this.bossEl.classList.add("hidden");
      }
    }, 500);
  }

  mount(root: HTMLElement) {
    root.append(this.bossEl, this.el);
  }

  updateTargetBar(data: TargetBarData | null) {
    if (!data) {
      this.bossEl.classList.add("hidden");
      this.hideBossAt = 0;
      return;
    }
    this.hideBossAt = Date.now() + 7000;
    this.bossEl.classList.remove("hidden");
    const hpPct = Math.max(0, Math.min(100, (data.hp / Math.max(1, data.maxHp)) * 100));
    const shPct = data.shieldMax && data.shieldMax > 0
      ? Math.max(0, Math.min(100, ((data.shield ?? 0) / data.shieldMax) * 100))
      : 0;
    const marksHtml = (data.marks ?? []).map((m) =>
      `<span class="sb-mark-pill">${MARK_LABELS[m] ?? m}</span>`,
    ).join("");
    const phaseTxt = data.phase ? ` · Pha ${data.phase}/3` : "";
    const castHtml = data.castName
      ? `<div class="sb-bb-cast"><i style="width:${Math.max(0, Math.min(100, data.castPct ?? 0))}%"></i><span>⚠ ${data.castName}</span></div>`
      : "";

    this.bossEl.innerHTML = `
      <div class="sb-bb-head">
        <span class="sb-bb-name">${data.name}${phaseTxt}</span>
        <span class="sb-bb-sub">${data.subtitle ?? ""}</span>
      </div>
      <div class="sb-bb-hp">
        <div class="sb-bb-hp-fill" style="width:${hpPct.toFixed(1)}%"></div>
        ${shPct > 0 ? `<div class="sb-bb-shield-fill" style="width:${shPct.toFixed(1)}%"></div>` : ""}
        <span class="sb-bb-hp-txt">HP ${Math.round(data.hp).toLocaleString("vi-VN")} / ${Math.round(data.maxHp).toLocaleString("vi-VN")}${data.shield && data.shield > 0 ? ` · Khiên ${Math.round(data.shield).toLocaleString("vi-VN")}` : ""}</span>
      </div>
      ${marksHtml ? `<div class="sb-bb-row"><div class="sb-bb-marks">${marksHtml}</div></div>` : ""}
      ${castHtml}
    `;
  }

  update(st: PathProtoState) {
    const def = pathDefOf(st.path);
    const kit = combatKitOf(st.path);
    const mechaOn = st.path === "co_giap" && st.mechaActive;
    const skills = activeSkillsOf(st.path, mechaOn);
    const combos = activeCombosOf(st.path, mechaOn);
    const nextStepIdx = (st.comboStep >= 3 ? 0 : st.comboStep) as 0 | 1 | 2;
    const nextCombo = combos[nextStepIdx] ?? combos[0];

    const pct = Math.max(0, Math.min(100, (st.res / Math.max(1, st.resMax)) * 100));
    const genderLabel = st.gender === "female" ? "♀ Nữ" : "♂ Nam";

    let extraBadge = "";
    let markerHtml = "";
    let barCol = def.color;

    if (st.path === "hon_su") {
      extraBadge = `Song Sinh #${st.twinSlot + 1} · Hồn Linh: ${st.spiritActive ? "BẬT" : "TẮT"}`;
    } else if (st.path === "hon_dao") {
      const hkit = HON_DAO_KITS[st.honDaoKit];
      extraBadge = `Bộ ${hkit.short}${st.overclock ? " · QUÁ ÁP +28%" : st.overheatT > 0 ? ` · QUÁ TẢI ${st.overheatT}s` : ""}`;
      markerHtml = `<span class="sb-pb-zone" style="left:70%;width:20%;background:rgba(255,212,82,0.42)" title="Vùng Quá Áp Vàng 70–90% (+28% Sát thương)"></span>`;
      if (st.overclock) barCol = "#ffd452";
      else if (st.overheatT > 0) barCol = "#ff5544";
    } else if (st.path === "dau_khai") {
      const t = ARMOR_TIERS.find((x) => x.tier === st.armorTier) ?? ARMOR_TIERS[3];
      extraBadge = `${t.tier} Tự "${st.armorTitle}"${st.ultT > 0 ? ` · BAY (${st.ultT}s)` : ""}`;
      barCol = t.col;
    } else if (st.path === "co_giap") {
      const mt = MECHA_TIERS[st.mechaTier];
      extraBadge = st.mechaActive
        ? `${mt.name} · HULL ${st.mechaHull}/${st.mechaHullMax}`
        : `Phi Công · Sẵn ${mt.name}`;
      barCol = mt.col;
    } else if (st.path === "ta_hon") {
      extraBadge = `Oán ${st.evilStacks}/10${st.wanted ? " · TRUY NÃ" : st.evilHidden ? " · ẨN TÀ" : ""}`;
      markerHtml = `<span class="sb-pb-zone" style="left:80%;width:20%;background:rgba(255,60,95,0.45)" title="Ngưỡng Tâm Ma Bạo Tẩu ≥ 80%"></span>`;
      if (st.berserk) barCol = "#ff3b6b";
    } else if (st.path === "the_tu") {
      extraBadge = `Ấn ${st.seals}/18 · Parry ${st.parryCount}${st.perfectParryCount > 0 ? ` (★${st.perfectParryCount})` : ""}`;
    }

    const ultActive = st.ultT > 0 || mechaOn;
    const ultLabel = mechaOn ? "Thoát Hiểm" : kit.ult.name;
    const empowered = st.overclock || st.ultT > 0 || st.halfFistReady || st.berserk;
    const cds = st.skillCds ?? [0, 0, 0, 0];

    this.el.style.borderColor = `${def.color}88`;
    this.el.innerHTML = `
      <div class="sb-pb-top">
        <div class="sb-pb-id">
          <span class="sb-pb-name" style="color:${def.color}">[${genderLabel}] ${def.shortName}</span>
          <span class="sb-pb-meta">${extraBadge}</span>
        </div>
        <div class="sb-pb-right">
          <div class="sb-combo-meter" title="Chuỗi Liên Kích 3 Nhịp (Space / nút Đánh)">
            <span>Liên Kích</span>
            <i class="sb-combo-pip ${st.comboStep >= 1 ? "on" : ""}"></i>
            <i class="sb-combo-pip ${st.comboStep >= 2 ? "on" : ""}"></i>
            <i class="sb-combo-pip ${st.comboStep >= 3 ? "on" : ""}"></i>
          </div>
          <div class="sb-passives">
            ${kit.passives.map((pas) => `<span class="sb-pas-chip" title="${pas.name}: ${pas.desc}">${pas.icon} ${pas.name}</span>`).join("")}
          </div>
        </div>
      </div>
      <div class="sb-pb-meter" title="${def.resourceName}">
        <div class="sb-pb-fill" style="width:${pct}%;background:${barCol}"></div>
        ${markerHtml}
        <span class="sb-pb-val">${def.resourceName}: ${st.res}/${st.resMax}${st.reactionCount > 0 ? ` · Phản ứng: ${st.reactionCount}` : ""}</span>
      </div>
      <div class="sb-pb-acts">
        <button type="button" class="sb-pb-btn combo" data-pcombo="1" title="${nextCombo.name} (×${nextCombo.dmgMult} ATK · Phím Space)">
          <kbd>Space</kbd>
          <span class="sb-pb-ico">⚔</span>
          <span class="sb-pb-lbl">Đòn ${nextCombo.step}/3</span>
        </button>
        ${skills.map((sk, idx) => {
          const cd = cds[idx] ?? 0;
          const onCd = cd > 0.05;
          return `
            <button type="button" class="sb-pb-btn ${onCd ? "on-cd" : empowered ? "empowered" : ""}" data-pskill="${sk.slot}" title="[${sk.key}] ${sk.name}: ${sk.desc} (CD ${sk.cdSec}s)" style="border-bottom:2px solid ${sk.color}">
              <kbd>${sk.key}</kbd>
              <span class="sb-pb-ico">${sk.icon}</span>
              <span class="sb-pb-lbl">${sk.shortName}</span>
              ${onCd ? `<span class="sb-pb-cd-veil">${cd.toFixed(1)}s</span>` : ""}
            </button>`;
        }).join("")}
        <button type="button" class="sb-pb-btn ult ${ultActive ? "on" : ""}" data-pult="1" title="[R] ${kit.ult.name}: ${kit.ult.desc}">
          <kbd>R</kbd>
          <span class="sb-pb-ico">${mechaOn ? "▲" : "★"}</span>
          <span class="sb-pb-lbl">${ultLabel}${st.ultT > 0 ? ` ${st.ultT}s` : ""}</span>
          ${st.ultCd > 0.05 && !ultActive ? `<span class="sb-pb-cd-veil">${st.ultCd.toFixed(1)}s</span>` : ""}
        </button>
      </div>
    `;

    const cb = this.el.querySelector<HTMLButtonElement>("[data-pcombo]");
    if (cb) cb.onclick = () => this.triggerCombo();
    this.el.querySelectorAll<HTMLButtonElement>("[data-pskill]").forEach((b) => {
      b.onclick = () => this.triggerSkill(Number(b.dataset.pskill) as SkillSlot);
    });
    const ub = this.el.querySelector<HTMLButtonElement>("[data-pult]");
    if (ub) ub.onclick = () => this.triggerUlt();
  }

  triggerCombo() {
    this.sendSandbox({ op: "pathCombo" });
  }

  triggerSkill(slot: SkillSlot) {
    this.sendSandbox({ op: "pathSkill", slot });
  }

  triggerUlt() {
    this.sendSandbox({ op: "pathUlt" });
  }

  /** Tương thích ngược phím tắt Alt+1/2/3/R cũ. */
  triggerHotkey(slot: 1 | 2 | 3 | 4 | "ult") {
    if (slot === "ult") this.triggerUlt();
    else this.triggerSkill(slot);
  }

  destroy() {
    clearInterval(this.hideTimer);
    this.bossEl.remove();
    this.el.remove();
  }
}
