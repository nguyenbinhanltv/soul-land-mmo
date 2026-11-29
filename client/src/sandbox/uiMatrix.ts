// Ngăn kéo Ma trận Kiểm thử UI/UX & Quét Toàn Bộ Assets QA (Phòng Tập Dev).
// Mở nhanh các panel HUD, thử cỡ chữ a11y, giả lập khung độ phân giải, soi 72 mảnh `ui2_*` + thẻ, và quét tự động thiếu texture/404.
import { toast } from "../feedback.ts";
import { confirmDialog } from "../confirmDialog.ts";
import { artUrl } from "../uiArt.ts";
import { kitPath } from "../uiKit.ts";
import type { GameScene } from "../scenes/GameScene.ts";
import type { SandboxTelemetry } from "./telemetry.ts";

const PANEL_TRIGGERS: { label: string; selector: string }[] = [
  { label: "Túi đồ (I)", selector: "[data-act='bag'], #bagBtn" },
  { label: "Đội hình (V)", selector: "[data-act='team'], #teamBtn" },
  { label: "Nhân vật (C)", selector: "[data-act='char'], #charBtn" },
  { label: "Bản đồ (M)", selector: "[data-act='map'], #mapBtn" },
  { label: "Nhiệm vụ (J)", selector: "[data-act='quest'], #questBtn" },
  { label: "Tự săn", selector: "[data-act='auto'], #autoBtn" },
  { label: "Cài đặt", selector: "[data-act='settings'], #audioBtn" },
  { label: "Phúc lợi", selector: "[data-act='welfare']" },
  { label: "Thành tựu", selector: "[data-act='achv']" },
  { label: "Danh hiệu", selector: "[data-act='title']" },
  { label: "Sổ tay", selector: "[data-act='dex']" },
  { label: "Thư", selector: "[data-act='mail']" },
  { label: "Xếp hạng", selector: "[data-act='rank']" },
  { label: "Lịch HĐ", selector: "[data-act='calendar']" },
  { label: "Bí Cảnh", selector: "[data-act='bicanh']" },
];

export class SandboxUiMatrix {
  readonly el: HTMLDivElement;
  private frameEl: HTMLDivElement | null = null;
  private uiKeys: string[] = [];
  private loaded = false;
  private zoom2x = false;

  constructor(private scene: GameScene, private telemetry: SandboxTelemetry) {
    this.el = document.createElement("div");
    this.el.className = "sb-drawer hidden";
    this.el.innerHTML = `
      <div class="sb-drawer-head">
        <span class="sb-hud-title">Ma Trận Kiểm Thử UI/UX & Quét Tự Động Assets QA</span>
        <button type="button" class="sb-btn sm" data-act="close">Đóng</button>
      </div>
      <div class="sb-drawer-body">
        <div class="sb-sec">
          <div class="sb-sec-title">1. Mở nhanh Panel HUD · Toast · Hộp thoại</div>
          <div class="sb-row" data-k="panels">
            ${PANEL_TRIGGERS.map((p, i) => `<button type="button" class="sb-btn sm" data-panel="${i}">${p.label}</button>`).join("")}
          </div>
          <div class="sb-row">
            <button type="button" class="sb-btn sm" data-act="toastNorm">Toast thường</button>
            <button type="button" class="sb-btn sm" data-act="toastOver">Toast tràn chữ (Overflow)</button>
            <button type="button" class="sb-btn sm" data-act="confirm">Hộp xác nhận</button>
            <a class="sb-btn sm" href="?thu=font" target="_blank" style="text-decoration:none">Trang thử Font & Kit Thủy Mặc -></a>
          </div>
        </div>

        <div class="sb-sec">
          <div class="sb-sec-title">2. Cỡ chữ A11y & Khung độ phân giải giả lập</div>
          <div class="sb-row">
            <label class="sb-pill-note">Cỡ chữ:</label>
            <button type="button" class="sb-btn sm" data-fs="a11y-fs-s">Nhỏ (S)</button>
            <button type="button" class="sb-btn sm" data-fs="a11y-fs-m">Vừa (M)</button>
            <button type="button" class="sb-btn sm" data-fs="a11y-fs-l">Lớn (L)</button>
            <span class="sb-sep"></span>
            <label class="sb-pill-note">Khung:</label>
            <select class="sb-select" data-k="vp" style="max-width:140px">
              <option value="">Tắt khung</option>
              <option value="960x540">960×540 (HD/2)</option>
              <option value="1280x720">1280×720 (HD)</option>
              <option value="390x844">390×844 (Mobile)</option>
            </select>
          </div>
        </div>

        <div class="sb-sec">
          <div class="sb-sec-title">3. Quét Tự Động Assets QA (Manifest · PixelFX · Audio · Lỗi 404)</div>
          <div class="sb-row">
            <button type="button" class="sb-btn primary" data-act="audit">Chạy Quét QA Toàn Bộ</button>
          </div>
          <div class="sb-logbox" data-k="auditLog">Bấm "Chạy Quét QA Toàn Bộ" để kiểm tra manifest, audio và lỗi 404 hiện tại.</div>
        </div>

        <div class="sb-sec">
          <div class="sb-row">
            <span class="sb-sec-title">4. Soi mảnh UI2 & Biểu tượng (<span data-k="uiCount">0</span>)</span>
            <input class="sb-input" data-k="uiSearch" placeholder="Lọc ui2_, gi_, danh_hieu_, card_…">
            <label class="sb-check"><input type="checkbox" data-k="zoom2"> 2×</label>
          </div>
          <div class="sb-list" data-k="uiList"></div>
        </div>
      </div>
    `;

    this.el.querySelector<HTMLButtonElement>("[data-act='close']")!.onclick = () => this.hide();
    this.el.querySelectorAll<HTMLButtonElement>("[data-panel]").forEach((b) => {
      b.onclick = () => {
        const sel = PANEL_TRIGGERS[Number(b.dataset.panel)].selector;
        const btn = document.querySelector<HTMLElement>(sel);
        if (btn) btn.click();
        else toast("info", "Không tìm thấy nút", `Phần tử HUD (${sel}) chưa hiện ở trạng thái này.`);
      };
    });
    this.el.querySelector<HTMLButtonElement>("[data-act='toastNorm']")!.onclick = () =>
      toast("quest", "Kiểm thử Toast", "Thông báo mẫu có đầy đủ dấu tiếng Việt Đấu La Đại Lục.");
    this.el.querySelector<HTMLButtonElement>("[data-act='toastOver']")!.onclick = () =>
      toast("level", "Chuỗi rất dài để kiểm tra tràn khung và cắt dòng tiếng Việt: Thất Sát Kiếm Hồn Cốt 100.000 năm +15",
        "Đoạn mô tả cực dài kiểm tra wrap chữ, đổ bóng, khoảng lề trên mọi cỡ màn hình từ 390px tới 1920px không bị che khuất hay văng ra ngoài khung.");
    this.el.querySelector<HTMLButtonElement>("[data-act='confirm']")!.onclick = () =>
      confirmDialog({ title: "Kiểm thử hộp xác nhận", body: "Kiểm tra phím Esc, nút Hủy, nút Xác nhận và tương phản font tiếng Việt.", confirm: "Xác nhận thử", cancel: "Đóng" }, () => toast("info", "Đã xác nhận", "Hộp thoại hoạt động bình thường."));

    this.el.querySelectorAll<HTMLButtonElement>("[data-fs]").forEach((b) => {
      b.onclick = () => {
        document.documentElement.classList.remove("a11y-fs-s", "a11y-fs-m", "a11y-fs-l");
        document.documentElement.classList.add(b.dataset.fs!);
      };
    });
    this.el.querySelector<HTMLSelectElement>("[data-k='vp']")!.onchange = (e) => {
      const val = (e.target as HTMLSelectElement).value;
      this.frameEl?.remove(); this.frameEl = null;
      if (!val) return;
      const [w, h] = val.split("x").map(Number);
      this.frameEl = document.createElement("div");
      this.frameEl.className = "sb-viewport-frame";
      this.frameEl.style.width = `${w}px`;
      this.frameEl.style.height = `${h}px`;
      document.body.append(this.frameEl);
    };
    this.el.querySelector<HTMLButtonElement>("[data-act='audit']")!.onclick = () => void this.runAudit();
    this.el.querySelector<HTMLInputElement>("[data-k='uiSearch']")!.oninput = () => this.renderUiGallery();
    this.el.querySelector<HTMLInputElement>("[data-k='zoom2']")!.onchange = (e) => {
      this.zoom2x = (e.target as HTMLInputElement).checked;
      this.renderUiGallery();
    };
  }

  mount(root: HTMLElement) { root.append(this.el); }

  async open() {
    this.el.classList.remove("hidden");
    if (!this.loaded) {
      this.loaded = true;
      const m = await fetch("sprites/manifest.json").then((r) => r.json()).catch(() => ({ sprites: [] }));
      this.uiKeys = ((m?.sprites ?? []) as ({ key: string } | string)[])
        .map((e) => (typeof e === "string" ? e : e.key))
        .filter((k) => /^(ui2_|ui_|gi_|danh_hieu_|card_|he_)/.test(k));
      this.renderUiGallery();
    }
  }

  hide() { this.el.classList.add("hidden"); }
  toggle() { if (this.el.classList.contains("hidden")) void this.open(); else this.hide(); }

  private async runAudit() {
    const log = this.el.querySelector<HTMLElement>("[data-k='auditLog']")!;
    log.textContent = "Đang quét manifest, pixelfx, tiles, nhạc và lỗi runtime…";
    const checks: string[] = [];
    const checkJson = async (label: string, url: string) => {
      try {
        const r = await fetch(url);
        if (!r.ok) { checks.push(`[LỖI] ${label}: HTTP ${r.status}`); return null; }
        const j = await r.json();
        checks.push(`[OK] ${label}: hợp lệ`);
        return j;
      } catch (e) {
        checks.push(`[LỖI] ${label}: ${(e as Error).message}`);
        return null;
      }
    };
    const [man, pfx, tiles, music] = await Promise.all([
      checkJson("sprites/manifest.json", "sprites/manifest.json"),
      checkJson("sprites/pixelfx.json", "sprites/pixelfx.json"),
      checkJson("iso/tiles.json", "iso/tiles.json"),
      checkJson("audio/music/manifest.json", "audio/music/manifest.json"),
    ]);
    if (man?.sprites) checks.push(`  • Manifest keys: ${man.sprites.length}`);
    if (pfx) checks.push(`  • PixelFX keys: ${Object.keys(pfx).length}`);
    if (tiles) checks.push(`  • Iso ground: ${Object.keys(tiles.ground ?? {}).length} · props: ${Object.keys(tiles.props ?? {}).length}`);
    if (music?.tracks) checks.push(`  • Nhạc nền/stem/jingle: ${music.tracks.length}`);
    checks.push(`  • Texture đã nạp trong Phaser: ${this.scene.textures.getTextureKeys().length}`);
    checks.push(`  • Lỗi Console/404 đã ghi nhận: ${this.telemetry.errors.length}`);
    if (this.telemetry.errors.length) {
      for (const e of this.telemetry.errors.slice(-5)) checks.push(`    ! [${e.kind}] ${e.msg}`);
    }
    log.textContent = checks.join("\n");
  }

  private renderUiGallery() {
    const q = this.el.querySelector<HTMLInputElement>("[data-k='uiSearch']")!.value.trim().toLowerCase();
    const items = this.uiKeys.filter((k) => !q || k.toLowerCase().includes(q));
    this.el.querySelector<HTMLElement>("[data-k='uiCount']")!.textContent = String(items.length);
    const list = this.el.querySelector<HTMLElement>("[data-k='uiList']")!;
    list.innerHTML = "";
    const urlOf = (k: string): string | null => {
      if (k.startsWith("ui2_")) return kitPath(k, this.zoom2x ? 2 : 1);
      return artUrl(k);
    };
    for (const k of items.slice(0, 120)) {
      const url = urlOf(k);
      if (!url) continue;
      const card = document.createElement("div");
      card.className = "sb-card";
      const h = this.zoom2x ? 88 : 48;
      card.innerHTML = `<img class="sb-thumb" style="height:${h}px" loading="lazy" src="${url}" alt="${k}"><div class="sb-card-name" title="${k}">${k}</div>`;
      list.append(card);
    }
  }

  destroy() {
    this.frameEl?.remove();
    this.el.remove();
  }
}
