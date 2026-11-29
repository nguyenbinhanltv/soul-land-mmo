// Bảng Dev Debug HUD nổi 6 tab (F9) cho Phòng Tập Dev:
// 0. 6 Đạo (V2)  |  1. Nhân vật & DPS  |  2. Sinh quái & Boss  |  3. Chiến đấu, Trạng thái & Mạng  |  4. Môi trường & Render  |  5. Kho Assets QA.
import {
  BEASTS, BONE_ITEM, BOSSES, BUFFS, BUFF_IDS, CORE_ITEM, EQUIP_ITEM,
  MAPS, RING_ITEM, STATUS, STATUS_IDS, VOHON,
} from "../../../shared/data.ts";
import {
  ARMOR_TIERS, BLOODLINES, CULTIVATION_PATHS, MECHA_TIERS, pathDefOf,
  type PathProtoState,
} from "../../../shared/sandboxPaths.ts";
import { charV2TexKey, hasCustomRigV2 } from "../charRenderer.ts";
import { Predictor, getDynamicLag, setDynamicLag, setPredictEnabled } from "../predict.ts";
import { REGIONS, getClockOverride, setClockOverride } from "../lighting.ts";
import { fxPrefs, setFxPrefs, type FxLevel } from "../combatFx.ts";
import type { GameScene } from "../scenes/GameScene.ts";
import type { SandboxOverlays } from "./overlays.ts";

export interface HudActions {
  sendSandbox: (payload: Record<string, unknown>) => void;
  warpZone: (zone: number) => void;
  resetAll: () => void;
  setSlowMo: (scale: number) => void;
  openDrawer: (name: "char" | "vfx" | "audio" | "ui") => void;
}

export interface DpsBreakdownItem {
  id: string;
  name: string;
  total: number;
  hits: number;
  crits: number;
}

export interface DpsPayload {
  dmg?: number;
  total?: number;
  dps5?: number;
  peak?: number;
  hits?: number;
  crits?: number;
  reactions?: number;
  perfectParries?: number;
  dummy?: string | null;
  breakdown?: DpsBreakdownItem[];
}

export class SandboxHud {
  readonly el: HTMLDivElement;
  readonly rail: HTMLDivElement;
  private activeTab = "paths";
  private pathState: PathProtoState | null = null;
  private lastDps: DpsPayload = {};
  private dpsHistory: number[] = [];

  constructor(
    private scene: GameScene,
    private overlays: SandboxOverlays,
    private acts: HudActions,
  ) {
    this.el = document.createElement("div");
    this.el.className = "sb-hud";
    this.el.innerHTML = `
      <div class="sb-hud-head">
        <span class="sb-hud-title">★ VẠN ĐẠO SANDBOX v2 (F9)</span>
        <div class="sb-row" style="gap:4px">
          <button type="button" class="sb-btn sm danger" data-act="reset">Reset</button>
          <button type="button" class="sb-btn sm" data-act="hide" title="Thu gọn thành thanh icon mép phải">Thu gọn</button>
        </div>
      </div>
      <div class="sb-tabs">
        <button type="button" class="sb-tab active" data-tab="paths">6 Đạo</button>
        <button type="button" class="sb-tab" data-tab="char">DPS & Lab</button>
        <button type="button" class="sb-tab" data-tab="spawn">Quái/Boss</button>
        <button type="button" class="sb-tab" data-tab="combat">Chiến</button>
        <button type="button" class="sb-tab" data-tab="env">Cảnh</button>
        <button type="button" class="sb-tab" data-tab="qa">Assets</button>
      </div>
      <div class="sb-body" data-k="body"></div>
    `;

    this.rail = document.createElement("div");
    this.rail.className = "sb-rail hidden";
    this.rail.innerHTML = `
      <button type="button" class="sb-rail-btn" data-rtab="paths" title="Mở 6 Con Đường V2 (F9)">道</button>
      <button type="button" class="sb-rail-btn" data-rtab="char" title="Mở Telemetry Lab & DPS">◈</button>
      <button type="button" class="sb-rail-btn" data-rtab="spawn" title="Sinh Quái / Boss / Parry Trainer">戰</button>
      <button type="button" class="sb-rail-btn" data-rtab="combat" title="Trạng thái & Buff">⚔</button>
      <button type="button" class="sb-rail-btn" data-rtab="env" title="Ánh sáng & Thời tiết">☀</button>
      <button type="button" class="sb-rail-btn" data-rtab="qa" title="Ngăn kéo QA Assets">圖</button>
    `;
    this.rail.querySelectorAll<HTMLButtonElement>("[data-rtab]").forEach((b) => {
      b.onclick = () => {
        this.activeTab = b.dataset.rtab!;
        this.el.querySelectorAll(".sb-tab").forEach((x) => x.classList.toggle("active", (x as HTMLElement).dataset.tab === this.activeTab));
        this.renderTab();
        this.toggle(true);
      };
    });

    this.el.querySelector<HTMLButtonElement>("[data-act='hide']")!.onclick = () => this.toggle(false);
    this.el.querySelector<HTMLButtonElement>("[data-act='reset']")!.onclick = () => this.acts.resetAll();
    this.el.querySelectorAll<HTMLButtonElement>(".sb-tab").forEach((b) => {
      b.onclick = () => {
        this.activeTab = b.dataset.tab!;
        this.el.querySelectorAll(".sb-tab").forEach((x) => x.classList.toggle("active", x === b));
        this.renderTab();
      };
    });
    this.renderTab();
  }

  mount(root: HTMLElement) { root.append(this.el, this.rail); }

  toggle(force?: boolean) {
    const show = force === undefined ? this.el.classList.contains("hidden") : force;
    this.el.classList.toggle("hidden", !show);
    this.rail.classList.toggle("hidden", show);
  }

  onDps(m: DpsPayload) {
    this.lastDps = m;
    if (typeof m.dps5 === "number") {
      this.dpsHistory.push(m.dps5);
      if (this.dpsHistory.length > 36) this.dpsHistory.shift();
    }
    const q = (k: string) => this.el.querySelector<HTMLElement>(`[data-dps='${k}']`);
    if (q("dps5")) q("dps5")!.textContent = String(m.dps5 ?? 0);
    if (q("total")) q("total")!.textContent = String(m.total ?? 0);
    if (q("peak")) q("peak")!.textContent = String(m.peak ?? 0);
    if (q("hits")) q("hits")!.textContent = String(m.hits ?? 0);
    if (q("note") && m.dummy) {
      const critPct = m.hits ? Math.round(((m.crits ?? 0) / m.hits) * 100) : 0;
      q("note")!.textContent = `${m.dummy} · Đòn vừa rồi: ${m.dmg ?? 0} · Bạo ${critPct}% · Phản ứng: ${m.reactions ?? 0}`;
    }
    const brk = this.el.querySelector<HTMLElement>("[data-dps='breakdown']");
    if (brk && Array.isArray(m.breakdown)) {
      const grand = Math.max(1, m.total ?? m.breakdown.reduce((a, x) => a + x.total, 0));
      brk.innerHTML = m.breakdown.slice(0, 6).map((it) => {
        const pct = Math.round((it.total / grand) * 100);
        return `<div class="sb-brk-row" title="${it.name}: ${it.total.toLocaleString("vi-VN")} (${it.hits} đòn, ${it.crits} bạo)">
          <span class="sb-brk-name">${it.name}</span>
          <div class="sb-brk-track"><i style="width:${pct}%"></i></div>
          <span class="sb-brk-val">${pct}%</span>
        </div>`;
      }).join("") || `<span class="sb-pill-note">Chưa có dữ liệu chiêu thức.</span>`;
    }
    this.drawSparkline();
  }

  private drawSparkline() {
    const cv = this.el.querySelector<HTMLCanvasElement>("[data-dps='spark']");
    if (!cv) return;
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    const w = cv.width, h = cv.height;
    ctx.clearRect(0, 0, w, h);
    if (this.dpsHistory.length < 2) return;
    const maxV = Math.max(100, ...this.dpsHistory);
    ctx.strokeStyle = "#ffe08a";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    this.dpsHistory.forEach((v, i) => {
      const x = (i / (this.dpsHistory.length - 1)) * (w - 6) + 3;
      const y = h - 4 - (v / maxV) * (h - 10);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    });
    ctx.stroke();
  }

  private exportBalanceJson() {
    const report = {
      exportedAt: new Date().toISOString(),
      sandboxVersion: "2.0",
      pathState: this.pathState,
      dps: this.lastDps,
      dpsHistory: this.dpsHistory,
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `sandbox-balance-${this.pathState?.path ?? "all"}-${Date.now()}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  onFlags(fl: { god?: boolean; infMp?: boolean; noCd?: boolean; fullEnergy?: boolean; beastAi?: string }) {
    const sync = (k: string, v?: boolean) => {
      const inp = this.el.querySelector<HTMLInputElement>(`[data-flag='${k}']`);
      if (inp && typeof v === "boolean") inp.checked = v;
    };
    sync("god", fl.god); sync("infMp", fl.infMp); sync("noCd", fl.noCd); sync("fullEnergy", fl.fullEnergy);
    const ai = this.el.querySelector<HTMLSelectElement>("[data-k='beastAi']");
    if (ai && fl.beastAi) ai.value = fl.beastAi;
  }

  onPathState(st: PathProtoState) {
    const prev = this.pathState;
    this.pathState = st;
    if (this.activeTab !== "paths") return;
    const structChanged = !prev || prev.path !== st.path || prev.gender !== st.gender
      || prev.armorTier !== st.armorTier || prev.mechaTier !== st.mechaTier
      || prev.bloodline !== st.bloodline || prev.seals !== st.seals;
    if (structChanged) {
      const body = this.el.querySelector<HTMLElement>("[data-k='body']");
      if (body && document.activeElement?.tagName !== "INPUT") this.renderPaths(body);
    }
  }

  private renderTab() {
    const body = this.el.querySelector<HTMLElement>("[data-k='body']")!;
    if (this.activeTab === "paths") this.renderPaths(body);
    else if (this.activeTab === "char") this.renderChar(body);
    else if (this.activeTab === "spawn") this.renderSpawn(body);
    else if (this.activeTab === "combat") this.renderCombat(body);
    else if (this.activeTab === "env") this.renderEnv(body);
    else this.renderQa(body);
  }

  private renderPaths(body: HTMLElement) {
    const st = this.pathState;
    const curPath = st?.path ?? "hon_su";
    const curGender = st?.gender ?? "male";
    const def = pathDefOf(curPath);

    let cfgHtml = "";
    if (curPath === "hon_su") {
      cfgHtml = `
        <div class="sb-field">
          <label>Võ Hồn Song Sinh (Lv.50):</label>
          <select class="sb-select" data-pk="twinVohon">
            ${VOHON.map((v) => `<option value="${v.id}" ${v.id === (st?.twinVohon ?? "hao_thien_chuy") ? "selected" : ""}>${v.name}</option>`).join("")}
          </select>
        </div>`;
    } else if (curPath === "dau_khai") {
      cfgHtml = `
        <div class="sb-row">
          ${ARMOR_TIERS.map((t) => `<button type="button" class="sb-btn sm ${(st?.armorTier ?? 4) === t.tier ? "primary" : ""}" data-atier="${t.tier}">${t.tier} Tự</button>`).join("")}
        </div>
        <div class="sb-row">
          <input class="sb-input" type="text" maxlength="24" value="${st?.armorTitle ?? "Kim Long Nguyệt Vũ"}" data-pk="armorTitle" placeholder="Tên Đấu Khải riêng...">
          <button type="button" class="sb-btn sm primary" data-pact="saveTitle">Đặt tên</button>
        </div>`;
    } else if (curPath === "co_giap") {
      cfgHtml = `
        <div class="sb-grid2">
          ${MECHA_TIERS.map((m) => `<button type="button" class="sb-btn sm ${(st?.mechaTier ?? 3) === m.tier ? "primary" : ""}" data-mtier="${m.tier}" style="border-left:3px solid ${m.col}">${m.name}</button>`).join("")}
        </div>`;
    } else if (curPath === "the_tu") {
      cfgHtml = `
        <div class="sb-field">
          <label>Dòng Huyết Mạch:</label>
          <select class="sb-select" data-pk="bloodline">
            ${BLOODLINES.map((b) => `<option value="${b.id}" ${b.id === (st?.bloodline ?? "kim_long") ? "selected" : ""}>${b.name}</option>`).join("")}
          </select>
        </div>
        <div class="sb-row">
          <span class="sb-pill-note">Phong Ấn: <b>${st?.seals ?? 9}/18</b></span>
          <input type="range" min="1" max="18" value="${st?.seals ?? 9}" data-pk="seals" style="flex:1">
        </div>`;
    } else if (curPath === "ta_hon") {
      cfgHtml = `<div class="sb-pill-note">Quy tắc Chính–Tà: <b>Opt-in an toàn</b> (không gank PvE; chỉ PvP khi Chính Đạo nhận Lệnh Hộ Đạo Săn Truy Nã, thua không mất đồ).</div>`;
    } else if (curPath === "hon_dao") {
      cfgHtml = `<div class="sb-pill-note">Mẹo test: Đánh vào bù nhìn Khu 1 để đẩy Nhiệt Năng vào vùng <b>Quá Áp Vàng 70–90% (+28% DMG)</b>, rồi bấm <b>R</b> khai hỏa Định Trang Pháo!</div>`;
    }

    const r = def.radar;
    const bar = (label: string, val: number) =>
      `<div class="sb-radar-row"><span>${label}</span><div class="sb-radar-track"><i style="width:${val}%;background:${def.color}"></i></div><b>${val}</b></div>`;

    body.innerHTML = `
      <div class="sb-sec">
        <div class="sb-sec-title">1. Chọn Giới Tính Nhân Vật (V2 · 3 Ô/Tài khoản)</div>
        <div class="sb-grid2">
          <button type="button" class="sb-btn ${curGender === "male" ? "primary" : ""}" data-gender="male">♂ Nam (Chiến Giả)</button>
          <button type="button" class="sb-btn ${curGender === "female" ? "primary" : ""}" data-gender="female">♀ Nữ (Hồn Sư)</button>
        </div>
        <div class="sb-pill-note">${
          hasCustomRigV2(this.scene, curPath, curGender)
            ? `Rig v2: <b style="color:#7ae8a5">Đang chạy CustomRigV2 Phương án B (${charV2TexKey(curPath, curGender, "idle")})</b>.`
            : `Rig v2: chưa có sheet <code>${charV2TexKey(curPath, curGender, "idle")}</code> (128×128 Phương án B); đang dùng dáng tạm.`
        }</div>
      </div>

      <div class="sb-sec">
        <div class="sb-sec-title">2. Chọn 1 Trong 6 Con Đường Tu Luyện (ĐL 1 → ĐL 4)</div>
        <div class="sb-path-grid">
          ${CULTIVATION_PATHS.map((p) => `
            <button type="button" class="sb-path-card ${p.id === curPath ? "active" : ""}" data-path="${p.id}" style="border-left:3px solid ${p.color}">
              <strong style="color:${p.color}">${p.shortName}</strong>
              <small>${p.era.split("·")[0].trim()}</small>
            </button>
          `).join("")}
        </div>
        <div class="sb-path-desc">
          <div style="color:${def.color};font-weight:700;margin-bottom:3px">${def.name} · <span style="opacity:.8">${def.era}</span></div>
          <div class="sb-pill-note">${def.summary}</div>
        </div>
        <div class="sb-radar">
          ${bar("Bùng nổ", r.burst)}
          ${bar("Sinh tồn", r.survive)}
          ${bar("Cơ động", r.mobility)}
          ${bar("Tốc tu luyện", r.speed)}
          ${bar("Độ khó", r.difficulty)}
        </div>
      </div>

      <div class="sb-sec">
        <div class="sb-sec-title">3. Tùy Chỉnh Nhánh & Kiểm Thử Nhanh</div>
        ${cfgHtml}
        <div class="sb-grid2" style="margin-top:4px">
          <button type="button" class="sb-btn sm primary" data-pquick="ult">Bật Siêu Trạng Thái (R)</button>
          <button type="button" class="sb-btn sm" data-pquick="fill">Nạp Đầy Tài Nguyên</button>
          <button type="button" class="sb-btn sm danger" data-pquick="simHit">Giả lập Boss Đánh (Test Parry/Hull)</button>
          <button type="button" class="sb-btn sm" data-pquick="goK1">Tới Khu 1 (Bù nhìn DPS)</button>
        </div>
        <div class="sb-pill-note">Phím chiến đấu v2: <b>Space</b> (Combo 3 nhịp) · <b>Q / E / C / V</b> (4 chiêu) · <b>R</b> (Tuyệt kỹ) · <b>F</b> (Gặp NPC).</div>
      </div>
    `;

    body.querySelectorAll<HTMLButtonElement>("[data-gender]").forEach((b) => {
      b.onclick = () => this.acts.sendSandbox({ op: "pathGender", gender: b.dataset.gender });
    });
    body.querySelectorAll<HTMLButtonElement>("[data-path]").forEach((b) => {
      b.onclick = () => this.acts.sendSandbox({ op: "pathSelect", path: b.dataset.path });
    });
    body.querySelectorAll<HTMLButtonElement>("[data-atier]").forEach((b) => {
      b.onclick = () => this.acts.sendSandbox({ op: "pathConfig", armorTier: Number(b.dataset.atier) });
    });
    body.querySelectorAll<HTMLButtonElement>("[data-mtier]").forEach((b) => {
      b.onclick = () => this.acts.sendSandbox({ op: "pathConfig", mechaTier: Number(b.dataset.mtier) });
    });
    const saveTitle = body.querySelector<HTMLButtonElement>("[data-pact='saveTitle']");
    if (saveTitle) {
      saveTitle.onclick = () => {
        const val = body.querySelector<HTMLInputElement>("[data-pk='armorTitle']")?.value ?? "";
        this.acts.sendSandbox({ op: "pathConfig", armorTitle: val });
      };
    }
    const twinSel = body.querySelector<HTMLSelectElement>("[data-pk='twinVohon']");
    if (twinSel) twinSel.onchange = () => this.acts.sendSandbox({ op: "pathConfig", twinVohon: twinSel.value });
    const blSel = body.querySelector<HTMLSelectElement>("[data-pk='bloodline']");
    if (blSel) blSel.onchange = () => this.acts.sendSandbox({ op: "pathConfig", bloodline: blSel.value });
    const sealInp = body.querySelector<HTMLInputElement>("[data-pk='seals']");
    if (sealInp) sealInp.onchange = () => this.acts.sendSandbox({ op: "pathConfig", seals: Number(sealInp.value) });

    body.querySelector<HTMLButtonElement>("[data-pquick='ult']")!.onclick = () => this.acts.sendSandbox({ op: "pathUlt" });
    body.querySelector<HTMLButtonElement>("[data-pquick='fill']")!.onclick = () => this.acts.sendSandbox({ op: "pathFill" });
    body.querySelector<HTMLButtonElement>("[data-pquick='simHit']")!.onclick = () => this.acts.sendSandbox({ op: "pathSimHit", dmg: 2600 });
    body.querySelector<HTMLButtonElement>("[data-pquick='goK1']")!.onclick = () => this.acts.warpZone(1);
  }

  private renderChar(body: HTMLElement) {
    body.innerHTML = `
      <div class="sb-sec">
        <div class="sb-sec-title">Telemetry Lab · Đo Sát Thương & Phân Rã Chiêu Thức</div>
        <div class="sb-dps">
          <div><small>DPS 5s</small><strong data-dps="dps5">${this.lastDps.dps5 ?? 0}</strong></div>
          <div><small>Tổng</small><strong data-dps="total">${this.lastDps.total ?? 0}</strong></div>
          <div><small>Max Hit</small><strong data-dps="peak">${this.lastDps.peak ?? 0}</strong></div>
          <div><small>Số đòn</small><strong data-dps="hits">${this.lastDps.hits ?? 0}</strong></div>
        </div>
        <canvas class="sb-spark" width="320" height="46" data-dps="spark"></canvas>
        <div class="sb-brk-list" data-dps="breakdown">
          <span class="sb-pill-note">Đánh vào Bù nhìn Khu 1 / Boss để xem tỷ lệ % sát thương từng chiêu.</span>
        </div>
        <div class="sb-row">
          <span class="sb-pill-note" data-dps="note" style="flex:1">Sẵn sàng ghi nhận dữ liệu chiến đấu.</span>
          <button type="button" class="sb-btn sm" data-act="dpsReset">Đặt lại</button>
          <button type="button" class="sb-btn sm primary" data-act="exportJson">Xuất JSON</button>
        </div>
      </div>

      <div class="sb-sec">
        <div class="sb-sec-title">Chuyển Preset Tài Khoản (Tức thì)</div>
        <div class="sb-grid3">
          <button type="button" class="sb-btn" data-preset="moi">Mới (Lv.1)</button>
          <button type="button" class="sb-btn" data-preset="giua-game">Giữa (Lv.55)</button>
          <button type="button" class="sb-btn primary" data-preset="max">Tối đa (Lv.99)</button>
        </div>
      </div>

      <div class="sb-sec">
        <div class="sb-sec-title">Đổi nhanh 25 Võ Hồn & Chỉ số</div>
        <div class="sb-row">
          <select class="sb-select" data-k="vh">${VOHON.map((v) => `<option value="${v.id}">${v.name} (${v.rarity})</option>`).join("")}</select>
        </div>
        <div class="sb-row">
          <label class="sb-pill-note">Cấp:</label><input class="sb-input" type="number" min="1" max="99" value="99" data-k="lv" style="max-width:58px">
          <label class="sb-pill-note">Vòng:</label><input class="sb-input" type="number" min="0" max="9" value="9" data-k="rings" style="max-width:48px">
          <label class="sb-pill-note">Sao:</label><input class="sb-input" type="number" min="1" max="5" value="5" data-k="stars" style="max-width:48px">
          <button type="button" class="sb-btn primary" data-act="setVh">Áp</button>
        </div>
      </div>

      <div class="sb-sec">
        <div class="sb-sec-title">Cờ Kiểm Thử Chiến Đấu</div>
        <div class="sb-grid2">
          <label class="sb-check"><input type="checkbox" data-flag="god"> Bất tử (God)</label>
          <label class="sb-check"><input type="checkbox" data-flag="infMp"> Vô hạn Hồn lực</label>
          <label class="sb-check"><input type="checkbox" data-flag="noCd"> 0 Hồi chiêu</label>
          <label class="sb-check"><input type="checkbox" data-flag="fullEnergy"> Đầy Tiên Cơ & Lôi</label>
        </div>
        <div class="sb-row">
          <button type="button" class="sb-btn" data-act="chanthan">Bật/Tắt Chân Thân (R)</button>
        </div>
      </div>

      <div class="sb-sec">
        <div class="sb-sec-title">Cấp nhanh Vật phẩm & Tài nguyên</div>
        <div class="sb-grid2">
          <button type="button" class="sb-btn sm" data-give="hon_te">+100 Kim Hồn Tệ</button>
          <button type="button" class="sb-btn sm" data-give="${RING_ITEM}">+Hồn hoàn 10 vạn</button>
          <button type="button" class="sb-btn sm" data-give="${BONE_ITEM}">+Hồn cốt +15</button>
          <button type="button" class="sb-btn sm" data-give="${CORE_ITEM}">+Hồn hạch 5★ +15</button>
          <button type="button" class="sb-btn sm" data-give="${EQUIP_ITEM}">+Vũ khí Thần Khí</button>
          <button type="button" class="sb-btn sm" data-give="dai_hoi_huyet_dan">+20 Đại Hồi Huyết</button>
        </div>
      </div>
    `;

    body.querySelector<HTMLButtonElement>("[data-act='dpsReset']")!.onclick = () => {
      this.dpsHistory.length = 0;
      this.acts.sendSandbox({ op: "dpsReset" });
    };
    body.querySelector<HTMLButtonElement>("[data-act='exportJson']")!.onclick = () => this.exportBalanceJson();
    this.onDps(this.lastDps);
    body.querySelectorAll<HTMLButtonElement>("[data-preset]").forEach((b) => {
      b.onclick = () => this.acts.sendSandbox({ op: "preset", preset: b.dataset.preset });
    });
    body.querySelector<HTMLButtonElement>("[data-act='setVh']")!.onclick = () => {
      this.acts.sendSandbox({
        op: "vohon",
        vohon: body.querySelector<HTMLSelectElement>("[data-k='vh']")!.value,
        level: Number(body.querySelector<HTMLInputElement>("[data-k='lv']")!.value) || 99,
        rings: Number(body.querySelector<HTMLInputElement>("[data-k='rings']")!.value) || 9,
        stars: Number(body.querySelector<HTMLInputElement>("[data-k='stars']")!.value) || 5,
      });
    };
    body.querySelectorAll<HTMLInputElement>("[data-flag]").forEach((cb) => {
      cb.onchange = () => this.acts.sendSandbox({ op: "flags", [cb.dataset.flag!]: cb.checked });
    });
    body.querySelector<HTMLButtonElement>("[data-act='chanthan']")!.onclick = () => this.acts.sendSandbox({ op: "chanthan" });
    body.querySelectorAll<HTMLButtonElement>("[data-give]").forEach((b) => {
      b.onclick = () => {
        const code = b.dataset.give!;
        if (code === "hon_te") this.acts.sendSandbox({ op: "give", code, qty: 10000000 });
        else if (code === RING_ITEM) this.acts.sendSandbox({ op: "give", code, years: 100000 });
        else if (code === "dai_hoi_huyet_dan") this.acts.sendSandbox({ op: "give", code, qty: 20 });
        else this.acts.sendSandbox({ op: "give", code });
      };
    });
  }

  private renderSpawn(body: HTMLElement) {
    body.innerHTML = `
      <div class="sb-sec">
        <div class="sb-sec-title">Thực Thể Thí Luyện Thông Minh v2 (Parry & Boss 3 Pha)</div>
        <div class="sb-grid2">
          <button type="button" class="sb-btn primary" data-trainer="boss">Triệu Hồi Boss 3 Pha</button>
          <button type="button" class="sb-btn danger" data-trainer="clearBoss">Thu Hồi Boss 3 Pha</button>
          <button type="button" class="sb-btn sm" data-trainer="goParry">Tới Khu 2 · Sát Thủ Parry</button>
          <button type="button" class="sb-btn sm" data-trainer="goDps">Tới Khu 1 · 3 Mộc Nhân</button>
        </div>
      </div>

      <div class="sb-sec">
        <div class="sb-sec-title">Sinh Hồn Thú Thường (67 Loài)</div>
        <div class="sb-row">
          <select class="sb-select" data-k="beastId">${BEASTS.map((b) => `<option value="${b.id}">${b.name} (${b.id})</option>`).join("")}</select>
        </div>
        <div class="sb-row">
          <label class="sb-pill-note">Năm:</label>
          <select class="sb-select" data-k="years" style="max-width:105px">
            <option value="50">50 năm (Trắng)</option>
            <option value="500">500 năm (Vàng)</option>
            <option value="5000" selected>5.000 năm (Tím)</option>
            <option value="50000">50.000 năm (Đen)</option>
            <option value="100000">100.000 năm (Đỏ)</option>
          </select>
          <label class="sb-pill-note">SL:</label>
          <input class="sb-input" type="number" min="1" max="15" value="1" data-k="cnt" style="max-width:48px">
          <button type="button" class="sb-btn primary" data-act="spawnBeast">Sinh ngay</button>
        </div>
      </div>

      <div class="sb-sec">
        <div class="sb-sec-title">Sinh Tinh Anh · Thú Vương · Boss Thế Giới (30 Con)</div>
        <div class="sb-row">
          <select class="sb-select" data-k="bossId">${BOSSES.map((b) => `<option value="${b.id}" data-rank="${b.rank}">[Bậc ${b.rank}] ${b.name}</option>`).join("")}</select>
        </div>
        <div class="sb-row">
          <label class="sb-pill-note">Máu ×:</label>
          <input class="sb-input" type="number" min="0.1" max="50" step="0.5" value="1" data-k="hpMult" style="max-width:60px">
          <button type="button" class="sb-btn primary" data-act="spawnBoss">Sinh Boss</button>
        </div>
      </div>

      <div class="sb-sec">
        <div class="sb-sec-title">Điều khiển AI Hồn Thú & Rải Đồ</div>
        <div class="sb-field">
          <label>Hành vi AI:</label>
          <select class="sb-select" data-k="beastAi">
            <option value="normal">Bình thường</option>
            <option value="idle">Đứng yên (Không đánh)</option>
            <option value="noSkill">Chỉ đánh thường (Tắt chiêu)</option>
            <option value="forceSkill">Liên tục tung chiêu báo trước</option>
          </select>
        </div>
        <div class="sb-grid2">
          <button type="button" class="sb-btn sm" data-act="rage">Ép chiêu báo trước</button>
          <button type="button" class="sb-btn sm" data-act="rings">Rải 5 Hồn Hoàn</button>
          <button type="button" class="sb-btn sm" data-act="healB">Hồi đầy mọi quái</button>
          <button type="button" class="sb-btn sm danger" data-act="clearB">Xóa quái sinh thêm</button>
          <button type="button" class="sb-btn sm danger" data-act="clearDrops">Xóa đồ rơi</button>
        </div>
      </div>
    `;

    body.querySelector<HTMLButtonElement>("[data-trainer='boss']")!.onclick = () => this.acts.sendSandbox({ op: "trainer", kind: "boss" });
    body.querySelector<HTMLButtonElement>("[data-trainer='clearBoss']")!.onclick = () => this.acts.sendSandbox({ op: "trainer", kind: "clearBoss" });
    body.querySelector<HTMLButtonElement>("[data-trainer='goParry']")!.onclick = () => this.acts.warpZone(2);
    body.querySelector<HTMLButtonElement>("[data-trainer='goDps']")!.onclick = () => this.acts.warpZone(1);
    body.querySelector<HTMLButtonElement>("[data-act='spawnBeast']")!.onclick = () => {
      this.acts.sendSandbox({
        op: "spawn",
        kind: "beast",
        id: body.querySelector<HTMLSelectElement>("[data-k='beastId']")!.value,
        years: Number(body.querySelector<HTMLSelectElement>("[data-k='years']")!.value) || 5000,
        count: Number(body.querySelector<HTMLInputElement>("[data-k='cnt']")!.value) || 1,
      });
    };
    body.querySelector<HTMLButtonElement>("[data-act='spawnBoss']")!.onclick = () => {
      const sel = body.querySelector<HTMLSelectElement>("[data-k='bossId']")!;
      const rank = Number(sel.selectedOptions[0]?.dataset.rank ?? 1);
      const kind = rank === 3 ? "world" : rank === 2 ? "king" : "elite";
      this.acts.sendSandbox({
        op: "spawn",
        kind,
        id: sel.value,
        years: rank === 1 ? 10000 : 100000,
        hpMult: Number(body.querySelector<HTMLInputElement>("[data-k='hpMult']")!.value) || 1,
      });
    };
    body.querySelector<HTMLSelectElement>("[data-k='beastAi']")!.onchange = (e) => {
      this.acts.sendSandbox({ op: "flags", beastAi: (e.target as HTMLSelectElement).value });
    };
    body.querySelector<HTMLButtonElement>("[data-act='rage']")!.onclick = () => this.acts.sendSandbox({ op: "rageBeasts" });
    body.querySelector<HTMLButtonElement>("[data-act='rings']")!.onclick = () => this.acts.sendSandbox({ op: "rings" });
    body.querySelector<HTMLButtonElement>("[data-act='healB']")!.onclick = () => this.acts.sendSandbox({ op: "healBeasts" });
    body.querySelector<HTMLButtonElement>("[data-act='clearB']")!.onclick = () => this.acts.sendSandbox({ op: "clear", keepDummies: true });
    body.querySelector<HTMLButtonElement>("[data-act='clearDrops']")!.onclick = () => this.acts.sendSandbox({ op: "clear", keepDummies: true, drops: true });
  }

  private renderCombat(body: HTMLElement) {
    const f = this.overlays.flags;
    body.innerHTML = `
      <div class="sb-sec">
        <div class="sb-sec-title">16 Trạng Thái & 9 Buff (Khu 2)</div>
        <div class="sb-row">
          <select class="sb-select" data-k="stId">${STATUS_IDS.map((s) => `<option value="${s}">${STATUS[s]?.name ?? s} (${s})</option>`).join("")}</select>
          <button type="button" class="sb-btn sm" data-act="stSelf">Lên mình</button>
          <button type="button" class="sb-btn sm" data-act="stBeast">Lên quái</button>
          <button type="button" class="sb-btn sm danger" data-act="stClear">Xóa</button>
        </div>
        <div class="sb-row">
          <select class="sb-select" data-k="bfId">${BUFF_IDS.map((b) => `<option value="${b}">${BUFFS[b]?.name ?? b} (${b})</option>`).join("")}</select>
          <button type="button" class="sb-btn sm primary" data-act="bfAdd">Áp Buff</button>
          <button type="button" class="sb-btn sm danger" data-act="bfClear">Xóa</button>
        </div>
      </div>

      <div class="sb-sec">
        <div class="sb-sec-title">Puppet Bot (Tổ đội Phụ Trợ & Đấu PvP)</div>
        <div class="sb-grid3">
          <button type="button" class="sb-btn sm" data-pup="ally">+Đồng đội</button>
          <button type="button" class="sb-btn sm primary" data-pup="foe">+Đối thủ PvP</button>
          <button type="button" class="sb-btn sm danger" data-pup="clear">Xóa Puppet</button>
        </div>
      </div>

      <div class="sb-sec">
        <div class="sb-sec-title">Giả Lập Mạng & Dự Đoán Chuyển Động (Khu 3)</div>
        <label class="sb-field">
          <span>Trễ giả lập: <b data-k="lagVal">${getDynamicLag()}ms</b></span>
          <input class="sb-range" type="range" min="0" max="500" step="10" value="${getDynamicLag()}" data-k="lag">
        </label>
        <div class="sb-grid2">
          <label class="sb-check"><input type="checkbox" data-k="predOn" ${this.scene.pred ? "checked" : ""}> Dự đoán client</label>
          <label class="sb-check"><input type="checkbox" data-ov="ghost" ${f.ghost ? "checked" : ""}> Hiện Server Ghost</label>
        </div>
      </div>

      <div class="sb-sec">
        <div class="sb-sec-title">Lớp Phủ Gỡ Lỗi Vật Lý & Render</div>
        <div class="sb-grid2">
          <label class="sb-check"><input type="checkbox" data-ov="collision" ${f.collision ? "checked" : ""}> Ô va chạm (Đỏ)</label>
          <label class="sb-check"><input type="checkbox" data-ov="grid" ${f.grid ? "checked" : ""}> Lưới ô Tiled</label>
          <label class="sb-check"><input type="checkbox" data-ov="hitboxes" ${f.hitboxes ? "checked" : ""}> Hitbox & Tầm đánh</label>
          <label class="sb-check"><input type="checkbox" data-ov="path" ${f.path ? "checked" : ""}> Đường A* / Auto</label>
          <label class="sb-check"><input type="checkbox" data-ov="depth" ${f.depth ? "checked" : ""}> Nhãn Độ sâu (Z)</label>
          <label class="sb-check"><input type="checkbox" data-ov="zones" ${f.zones ? "checked" : ""}> Biển tên 6 Khu</label>
        </div>
      </div>
    `;

    const stSel = body.querySelector<HTMLSelectElement>("[data-k='stId']")!;
    body.querySelector<HTMLButtonElement>("[data-act='stSelf']")!.onclick = () => this.acts.sendSandbox({ op: "status", target: "self", s: stSel.value, n: 1, secs: 10 });
    body.querySelector<HTMLButtonElement>("[data-act='stBeast']")!.onclick = () => this.acts.sendSandbox({ op: "status", target: "beast", s: stSel.value, n: 1, secs: 10 });
    body.querySelector<HTMLButtonElement>("[data-act='stClear']")!.onclick = () => {
      this.acts.sendSandbox({ op: "status", target: "self", s: "clear" });
      this.acts.sendSandbox({ op: "status", target: "beast", s: "clear" });
    };

    const bfSel = body.querySelector<HTMLSelectElement>("[data-k='bfId']")!;
    body.querySelector<HTMLButtonElement>("[data-act='bfAdd']")!.onclick = () => this.acts.sendSandbox({ op: "buff", b: bfSel.value, secs: 15 });
    body.querySelector<HTMLButtonElement>("[data-act='bfClear']")!.onclick = () => this.acts.sendSandbox({ op: "buff", b: "clear" });

    body.querySelectorAll<HTMLButtonElement>("[data-pup]").forEach((b) => {
      b.onclick = () => this.acts.sendSandbox({ op: "puppet", mode: b.dataset.pup });
    });

    body.querySelector<HTMLInputElement>("[data-k='lag']")!.oninput = (e) => {
      const ms = Number((e.target as HTMLInputElement).value);
      setDynamicLag(ms);
      body.querySelector<HTMLElement>("[data-k='lagVal']")!.textContent = `${ms}ms`;
    };
    body.querySelector<HTMLInputElement>("[data-k='predOn']")!.onchange = (e) => {
      const on = (e.target as HTMLInputElement).checked;
      setPredictEnabled(on);
      this.scene.pred = on && this.scene.grid ? new Predictor(this.scene.grid) : null;
    };
    body.querySelectorAll<HTMLInputElement>("[data-ov]").forEach((cb) => {
      cb.onchange = () => {
        const k = cb.dataset.ov as keyof typeof this.overlays.flags;
        this.overlays.flags[k] = cb.checked;
      };
    });
  }

  private renderEnv(body: HTMLElement) {
    const hr = getClockOverride() ?? 12;
    const zoom = +(this.scene.cameras.main.zoom || 1).toFixed(2);
    body.innerHTML = `
      <div class="sb-sec">
        <div class="sb-sec-title">Ánh Sáng Ngày / Đêm & Vùng Khí Hậu (Khu 5)</div>
        <label class="sb-field">
          <span>Giờ trong ngày: <b data-k="hrVal">${String(Math.floor(hr)).padStart(2, "0")}:00</b></span>
          <input class="sb-range" type="range" min="0" max="23.5" step="0.5" value="${hr}" data-k="hour">
        </label>
        <div class="sb-row">
          <button type="button" class="sb-btn sm" data-hr="12">Trưa (12h)</button>
          <button type="button" class="sb-btn sm" data-hr="18">Hoàng hôn (18h)</button>
          <button type="button" class="sb-btn sm" data-hr="0">Đêm (00h)</button>
          <button type="button" class="sb-btn sm" data-hr="real">Giờ thực</button>
        </div>
        <div class="sb-field">
          <label>Bảng màu vùng:</label>
          <select class="sb-select" data-k="region">
            <option value="phong_tap_dev">Mặc định</option>
            ${Object.keys(REGIONS).map((id) => `<option value="${id}">${MAPS[id]?.name ?? id}</option>`).join("")}
          </select>
        </div>
        <div class="sb-row">
          <label class="sb-check"><input type="checkbox" data-k="occ" ${this.scene.isoMap?.occlusionEnabled !== false ? "checked" : ""}> Mờ/khoét lỗ che thân (Occlusion)</label>
          <button type="button" class="sb-btn sm" data-act="goK5">Tới Khu 5</button>
        </div>
      </div>

      <div class="sb-sec">
        <div class="sb-sec-title">Camera, Hiệu Ứng & Slow-Mo</div>
        <label class="sb-field">
          <span>Camera Zoom: <b data-k="zoomVal">${zoom}×</b></span>
          <input class="sb-range" type="range" min="0.5" max="4" step="0.1" value="${zoom}" data-k="zoom">
        </label>
        <div class="sb-row">
          <label class="sb-pill-note">Mức FX:</label>
          <select class="sb-select" data-k="fxLv" style="max-width:105px">
            <option value="low" ${fxPrefs.level === "low" ? "selected" : ""}>Thấp (low)</option>
            <option value="mid" ${fxPrefs.level === "mid" ? "selected" : ""}>Vừa (mid)</option>
            <option value="high" ${fxPrefs.level === "high" ? "selected" : ""}>Cao (high)</option>
          </select>
          <label class="sb-check"><input type="checkbox" data-k="redMo" ${fxPrefs.reduce ? "checked" : ""}> Giảm chuyển động</label>
        </div>
        <div class="sb-row">
          <button type="button" class="sb-btn sm" data-act="bolt">Chớp sét thử (Light2D)</button>
          <button type="button" class="sb-btn sm danger" data-act="lightOff">Tắt Light2D</button>
        </div>
      </div>
    `;

    const hrInp = body.querySelector<HTMLInputElement>("[data-k='hour']")!;
    const setHr = (v: number | null) => {
      setClockOverride(v);
      const disp = v === null ? "Giờ thực" : `${String(Math.floor(v)).padStart(2, "0")}:${v % 1 ? "30" : "00"}`;
      body.querySelector<HTMLElement>("[data-k='hrVal']")!.textContent = disp;
      if (v !== null) hrInp.value = String(v);
    };
    hrInp.oninput = () => setHr(Number(hrInp.value));
    body.querySelectorAll<HTMLButtonElement>("[data-hr]").forEach((b) => {
      b.onclick = () => setHr(b.dataset.hr === "real" ? null : Number(b.dataset.hr));
    });
    body.querySelector<HTMLSelectElement>("[data-k='region']")!.onchange = (e) => {
      this.scene.light?.setRegion((e.target as HTMLSelectElement).value);
    };
    body.querySelector<HTMLInputElement>("[data-k='occ']")!.onchange = (e) => {
      this.scene.isoMap?.setOcclusionEnabled((e.target as HTMLInputElement).checked);
    };
    body.querySelector<HTMLButtonElement>("[data-act='goK5']")!.onclick = () => this.acts.warpZone(5);
    body.querySelector<HTMLInputElement>("[data-k='zoom']")!.oninput = (e) => {
      const z = Number((e.target as HTMLInputElement).value);
      this.scene.cameras.main.setZoom(z);
      body.querySelector<HTMLElement>("[data-k='zoomVal']")!.textContent = `${z.toFixed(1)}×`;
    };
    body.querySelector<HTMLSelectElement>("[data-k='fxLv']")!.onchange = (e) => setFxPrefs({ level: (e.target as HTMLSelectElement).value as FxLevel });
    body.querySelector<HTMLInputElement>("[data-k='redMo']")!.onchange = (e) => setFxPrefs({ reduce: (e.target as HTMLInputElement).checked });
    body.querySelector<HTMLButtonElement>("[data-act='bolt']")!.onclick = () => this.scene.light?.bolt(450);
    body.querySelector<HTMLButtonElement>("[data-act='lightOff']")!.onclick = () => this.scene.light?.disable();
  }

  private renderQa(body: HTMLElement) {
    body.innerHTML = `
      <div class="sb-sec">
        <div class="sb-sec-title">4 Ngăn Kéo Kiểm Thử Toàn Bộ Assets (Tích hợp trực tiếp)</div>
        <div class="sb-grid2">
          <button type="button" class="sb-btn primary" data-open="char">Khu 4 · Nhân vật & 67 Thú</button>
          <button type="button" class="sb-btn primary" data-open="vfx">Kho VFX (620 + PixelFX)</button>
          <button type="button" class="sb-btn primary" data-open="audio">Bộ Trộn Nhạc & 258 SFX</button>
          <button type="button" class="sb-btn primary" data-open="ui">Ma Trận UI/UX & Quét QA</button>
        </div>
      </div>

      <div class="sb-sec">
        <div class="sb-sec-title">Liên Kết Nhanh Công Cụ Soi Chuyên Biệt (?thu=…)</div>
        <div class="sb-grid2">
          <a class="sb-btn sm" href="?thu=phuthe" target="_blank" style="text-decoration:none;text-align:center">Phụ Thể -></a>
          <a class="sb-btn sm" href="?thu=vukhi" target="_blank" style="text-decoration:none;text-align:center">Vũ Khí -></a>
          <a class="sb-btn sm" href="?thu=phaptuong" target="_blank" style="text-decoration:none;text-align:center">Pháp Tướng -></a>
          <a class="sb-btn sm" href="?thu=fx" target="_blank" style="text-decoration:none;text-align:center">FX Test -></a>
          <a class="sb-btn sm" href="?thu=am" target="_blank" style="text-decoration:none;text-align:center">Âm Thanh -></a>
          <a class="sb-btn sm" href="?thu=font" target="_blank" style="text-decoration:none;text-align:center">Font & Thủy Mặc -></a>
        </div>
      </div>

      <div class="sb-sec">
        <div class="sb-sec-title">Phím Tắt Phòng Tập Dev</div>
        <div class="sb-pill-note">
          <b>F1–F6</b>: Dịch chuyển nhanh tới Khu 0 → Khu 5<br>
          <b>F9</b>: Ẩn / Hiện Bảng Debug HUD<br>
          <b>F10</b>: Đặt lại toàn bộ trạng thái (Reset State)
        </div>
      </div>
    `;

    body.querySelectorAll<HTMLButtonElement>("[data-open]").forEach((b) => {
      b.onclick = () => this.acts.openDrawer(b.dataset.open as "char" | "vfx" | "audio" | "ui");
    });
  }

  destroy() {
    this.el.remove();
    this.rail.remove();
  }
}
