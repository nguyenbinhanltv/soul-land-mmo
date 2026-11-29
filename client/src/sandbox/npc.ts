// Hệ thống 8 NPC Tương Tác Phòng Tập Dev v2.0 (Vạn Đạo Diễn Võ Trường · 100×80):
// - Cảm biến tiếp cận (Proximity Greeting): tự hiện bong bóng chào tiếng Việt + gợi ý [F] khi Hồn Sư lại gần < 96px.
// - Hộp thoại phong cách Giấy Dó Ngà + Ấn Chu Sa (UI Kit v2) với thao tác 1 chạm cho từng NPC.
import Phaser from "phaser";
import { TILE } from "../../../shared/data.ts";
import { SPR, depthAt, worldToScreen } from "../iso.ts";
import { CHAR_V2_DISPLAY_SCALE, CHAR_V2_SPEC, resolveDir5, type IsoDir8 } from "../charRenderer.ts";
import { wantNpcSbV2 } from "../vohonLazy.ts";
import type { GameScene } from "../scenes/GameScene.ts";

export interface SandboxNpcAction {
  title: string;
  desc: string;
  payload?: Record<string, unknown>;
  warpZone?: number;
}

export interface SandboxNpcDef {
  id: string;
  name: string;
  role: string;
  seal: string;
  tx: number;
  ty: number;
  greet: string;
  quote: string;
  actions: SandboxNpcAction[];
}

export const SANDBOX_NPCS: readonly SandboxNpcDef[] = [
  {
    id: "sb_su_gia",
    name: "Vạn Đạo Dẫn Lộ Sứ",
    role: "Hướng Dẫn 6 Đạo & Truyền Tống",
    seal: "道",
    tx: 44,
    ty: 24,
    greet: "Chào Hồn Sư! Lại gần bấm [F] để mở bản đồ Vạn Đạo.",
    quote: "Vạn Đạo Diễn Võ Trường quy tụ đủ 6 Con Đường Tu Luyện từ Đấu La I đến IV. Ngươi muốn tới phân khu nào trước?",
    actions: [
      { title: "Khu 1 · Lôi Đài DPS & Boss 3 Pha", desc: "Thử Combo 3 nhịp, Phản ứng Trạng thái & Boss", warpZone: 1 },
      { title: "Khu 2 · Thí Luyện Phản Đòn (Parry)", desc: "Tập Hoàn Mỹ Phản Chấn với Huyễn Ảnh Sát Thủ", warpZone: 2 },
      { title: "Khu 4 · Xưởng Cơ Giáp & Sân Khấu", desc: "Bệ phóng Cơ Giáp Hoàng → Hồng 160×160", warpZone: 4 },
      { title: "Khu 5 · Vườn Địa Hình & Huyết Đàn", desc: "Thử ánh sáng ngày/đêm, 8 địa hình & Tà Hồn", warpZone: 5 },
    ],
  },
  {
    id: "sb_doan_tao",
    name: "Thần Tượng Chấn Hoa",
    role: "Thợ Rèn Nhất → Tứ Tự Đấu Khải",
    seal: "鍛",
    tx: 56,
    ty: 24,
    greet: "Lò Thần Kim đang đỏ lửa! Bấm [F] rèn Tứ Tự Đấu Khải.",
    quote: "Thiên Đoán, Linh Đoán, Hồn Đoán đến Thần Kim Tứ Tự Đấu Khải — mỗi mảnh giáp đều mang ý chí võ hồn!",
    actions: [
      { title: "Chuyển Đấu Khải Sư (Tứ Tự Thần Kim)", desc: "Mặc ngay Tứ Tự Đấu Khải + nạp đầy Cộng Hưởng", payload: { op: "pathSelect", path: "dau_khai" } },
      { title: "Nâng Tứ Tự Đấu Khải (+70% DMG)", desc: "Thiết lập bậc 4 · Kim Long Nguyệt Vũ", payload: { op: "pathConfig", armorTier: 4, armorTitle: "Kim Long Nguyệt Vũ" } },
      { title: "Thử Tam Tự Đấu Khải (Hồn Đoán)", desc: "Thiết lập bậc 3 · Kim Long Vũ", payload: { op: "pathConfig", armorTier: 3, armorTitle: "Kim Long Vũ" } },
      { title: "Bật Toàn Thân Đấu Khải (R)", desc: "Khai mở đôi cánh quang năng ngay lập tức", payload: { op: "pathUlt" } },
    ],
  },
  {
    id: "sb_co_giap",
    name: "Kỹ Sư Cơ Giáp Hoàng Kim",
    role: "Xưởng Cơ Giáp Hoàng → Hồng",
    seal: "機",
    tx: 42,
    ty: 32,
    greet: "Khoang Thần Cơ đã nạp 100% Hạch Tâm! Bấm [F] để nhập khoang.",
    quote: "Cơ Giáp khổng lồ mang bộ 4 chiêu riêng biệt (Pháo Vai, Xung Kích, Hộ Thuẫn, Kích Nổ Eject). Chọn bậc ngươi muốn lái!",
    actions: [
      { title: "Chọn Cơ Giáp Sư & Hồng Cấp Thần Cơ", desc: "Bậc cao nhất · 18,000 Hull · ×1.75 Công", payload: { op: "npcAction", action: "mecha_hong" } },
      { title: "Chuyển Hắc Cấp Cơ Giáp", desc: "12,000 Hull · ×1.55 Công", payload: { op: "pathConfig", mechaTier: 2 } },
      { title: "Chuyển Tử Cấp Cơ Giáp", desc: "7,500 Hull · ×1.40 Công", payload: { op: "pathConfig", mechaTier: 1 } },
      { title: "Triệu Hồi / Thoát Hiểm Cơ Giáp (R)", desc: "Nhập khoang ngay tại chỗ hoặc kích nổ Eject", payload: { op: "pathUlt" } },
    ],
  },
  {
    id: "sb_giao_quan",
    name: "Giáo Quan Hồn Kỹ",
    role: "Chuyển 6 Đạo & Thể Hình Nam/Nữ",
    seal: "武",
    tx: 58,
    ty: 32,
    greet: "Muốn thử trọn bộ kỹ năng Q/E/C/V của 6 Đạo? Bấm [F]!",
    quote: "Mỗi Con Đường đều có Combo 3 nhịp, 4 kỹ năng chủ động Q/E/C/V, 2 nội tại và Tuyệt kỹ R riêng biệt.",
    actions: [
      { title: "Hồn Sư Truyền Thống (Song Sinh)", desc: "Lam Ngân Thảo + Hạo Thiên Chùy + Hồn Linh", payload: { op: "pathSelect", path: "hon_su" } },
      { title: "Hồn Đạo Sư (Quá Áp 70–90%)", desc: "4 bộ Hồn Đạo Khí + Định Trang Hồn Đạo Pháo", payload: { op: "pathSelect", path: "hon_dao" } },
      { title: "Thể Tu / Huyết Mạch (Parry)", desc: "18 Tầng Phong Ấn + Hoàn Mỹ Phản Chấn", payload: { op: "pathSelect", path: "the_tu" } },
      { title: "Đổi Giới Tính Nam ♂ ↔ Nữ ♀", desc: "Chuyển tức thì mô hình Phương án B 128×128", payload: { op: "npcAction", action: "toggle_gender" } },
    ],
  },
  {
    id: "sb_trong_tai",
    name: "Trọng Tài Lôi Đài",
    role: "Điều Khiển Boss 3 Pha & Parry Trainer",
    seal: "戰",
    tx: 18,
    ty: 22,
    greet: "Lôi đài đã sẵn sàng! Bấm [F] gọi Boss 3 Pha hoặc đặt lại DPS.",
    quote: "Thử thách thực chiến giúp kiểm chứng trọn vẹn bộ chiêu thức, khung Parry 0.4s và tốc độ kết liễu Boss.",
    actions: [
      { title: "Triệu Hồi Cự Thú Ma Đạo (Boss 3 Pha)", desc: "Boss 1.5M HP với 3 đòn Telegraph vòng/nón/xung kích", payload: { op: "trainer", kind: "boss" } },
      { title: "Thu Hồi Boss Thí Luyện", desc: "Dọn lôi đài về 3 Mộc Nhân đo DPS chuẩn", payload: { op: "trainer", kind: "clearBoss" } },
      { title: "Đặt Lại Đồng Hồ DPS & Telemetry", desc: "Xóa bảng phân rã % sát thương để đo lượt mới", payload: { op: "dpsReset" } },
      { title: "Tới Khu 2 · Huyễn Ảnh Sát Thủ (Parry)", desc: "Luyện phản đòn với đòn cảnh báo 0.85s", warpZone: 2 },
    ],
  },
  {
    id: "sb_thuong_nhan",
    name: "Thương Nhân Bách Bảo",
    role: "Cấp Miễn Phí Hồn Hoàn, Cốt & Thần Khí",
    seal: "寶",
    tx: 48,
    ty: 36,
    greet: "Mọi kỳ trân dị bảo Đấu La đều miễn phí tại đây! Bấm [F].",
    quote: "Hồn Hoàn 10 vạn năm, Hồn Cốt +15, Hồn Hạch 5 sao hay 100 Kim Hồn Tệ — cứ lấy thỏa thích để thử đội hình!",
    actions: [
      { title: "+100 Kim Hồn Tệ", desc: "Cấp ngay 10,000,000 Hồn Tệ RAM", payload: { op: "give", code: "hon_te", qty: 10000000 } },
      { title: "+Hồn Hoàn 10 Vạn Năm", desc: "Thêm ngay vào túi đồ", payload: { op: "give", code: "hon_hoan", years: 100000 } },
      { title: "+Hồn Cốt +15 & Thần Khí", desc: "Trang bị đỉnh cấp tức thì", payload: { op: "npcAction", action: "starter_pack" } },
      { title: "Nạp Đầy Tài Nguyên & Tắt Hồi Chiêu", desc: "Bật chế độ 0 CD + đầy tài nguyên nhánh", payload: { op: "npcAction", action: "god_sandbox" } },
    ],
  },
  {
    id: "sb_nhiem_vu",
    name: "Chấp Sự Nhiệm Vụ",
    role: "3 Bài Thí Luyện Chiến Đấu Mẫu",
    seal: "令",
    tx: 52,
    ty: 36,
    greet: "Có 3 bài khảo hạch Vạn Đạo mới! Bấm [F] để nhận thử thách.",
    quote: "Hoàn thành các bài thí luyện giúp bạn kiểm tra trọn vẹn cơ chế mới của Phòng Tập Dev v2.0.",
    actions: [
      { title: "Bài 1: Kích Nổ Phản Ứng Trạng Thái", desc: "Dịch chuyển Khu 1 · Đánh Combo 3 nhịp + chiêu Q/E/V", warpZone: 1 },
      { title: "Bài 2: Hoàn Mỹ Phản Chấn 0.4s", desc: "Chuyển Thể Tu & tới Khu 2 đón đòn Sát Thủ", payload: { op: "npcAction", action: "trial_parry" } },
      { title: "Bài 3: Khai Hỏa Hồng Cấp Thần Cơ", desc: "Chuyển Cơ Giáp, nhập khoang & bắn Loạt Tên Lửa", payload: { op: "npcAction", action: "trial_mecha" } },
      { title: "Đặt Lại Trạng Thái Phòng Tập (F10)", desc: "Khôi phục toàn bộ nhân vật & mục tiêu", payload: { op: "reset" } },
    ],
  },
  {
    id: "sb_ta_hon",
    name: "Huyết Ảnh Thánh Sứ",
    role: "Thí Luyện Tà Hồn & Chính–Tà Opt-In",
    seal: "邪",
    tx: 82,
    ty: 56,
    greet: "Huyết Đàn đang cộng hưởng… Bấm [F] nếu dám chạm vào Tà Đạo.",
    quote: "Tà Hồn Sư thôn phệ tàn hồn tiến cảnh cực nhanh, nhưng quá 80% Tà Khí sẽ rơi vào Tâm Ma Bạo Tẩu & Lệnh Truy Nã!",
    actions: [
      { title: "Chuyển Sang Tà Hồn Sư", desc: "Thử Huyết Trảo, Ảnh Bộ, Thôn Phệ & Ma Hóa", payload: { op: "pathSelect", path: "ta_hon" } },
      { title: "Đẩy Tà Khí Lên 85% (Ma Hóa Bạo Tẩu)", desc: "Trải nghiệm +45% Công, 22% Hút máu & Truy Nã", payload: { op: "pathUlt" } },
      { title: "Bật / Tắt Ẩn Tà Khí (Ngụy Trang)", desc: "Che giấu sát khí khi vào thành an toàn", payload: { op: "pathSkill", slot: 3 } },
      { title: "Trấn Tâm Xả Tà", desc: "Áp chế Tâm Ma, giảm ngay 40% Tà Khí", payload: { op: "pathAct", act: "calm_mind" } },
    ],
  },
];

interface NpcVisual {
  def: SandboxNpcDef;
  wx: number;
  wy: number;
  shadow: Phaser.GameObjects.Ellipse;
  sprite: Phaser.GameObjects.Sprite;
  label: Phaser.GameObjects.Text;
  dir: IsoDir8;
  ready: boolean;
}

function dir8FromDelta(dx: number, dy: number): IsoDir8 {
  const ang = Math.atan2(dy, dx);
  const dirs: IsoDir8[] = ["e", "se", "s", "sw", "w", "nw", "n", "ne"];
  const idx = ((Math.round(ang / (Math.PI / 4)) % 8) + 8) % 8;
  return dirs[idx];
}

export class SandboxNpcSystem {
  private backdrop: HTMLDivElement;
  private promptText: Phaser.GameObjects.Text;
  private visuals: NpcVisual[] = [];
  private nearNpc: SandboxNpcDef | null = null;
  private activeNpc: SandboxNpcDef | null = null;
  private onUpdate: () => void;

  constructor(
    private scene: GameScene,
    private sendSandbox: (payload: Record<string, unknown>) => void,
    private warpZone: (zone: number) => void,
  ) {
    this.backdrop = document.createElement("div");
    this.backdrop.className = "sb-npc-backdrop hidden";
    this.backdrop.onclick = (e) => {
      if (e.target === this.backdrop) this.closeModal();
    };

    const lblStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: "Be Vietnam Pro, ui-sans-serif, system-ui, sans-serif",
      fontSize: "7px",
      fontStyle: "700",
      color: "#ffe49a",
      stroke: "#120d08",
      strokeThickness: 2.5,
      backgroundColor: "#14100acc",
      padding: { x: 4, y: 1.5 },
      resolution: 4,
    };

    // Ẩn NPC LPC cũ trong bản đồ Sandbox để nhường chỗ hoàn toàn cho 8 NPC Phương án B 128×128
    for (const old of scene.npcs) {
      old.body?.setVisible(false);
      old.mark?.setVisible(false);
      old.qmark?.setVisible(false);
      old.nameText?.setVisible(false);
      old.titleText?.setVisible(false);
    }

    for (const n of SANDBOX_NPCS) {
      const wx = n.tx * TILE, wy = n.ty * TILE;
      const sc = worldToScreen(wx, wy);
      const z = depthAt(wx, wy);
      const shadow = scene.add.ellipse(sc.x, sc.y + 1, 18 * SPR, 8 * SPR, 0x120c18, 0.42).setDepth(z - 1);
      const sprite = scene.add.sprite(sc.x, sc.y, "__DEFAULT")
        .setOrigin(CHAR_V2_SPEC.base.anchorX / CHAR_V2_SPEC.base.size, CHAR_V2_SPEC.base.anchorY / CHAR_V2_SPEC.base.size)
        .setScale(CHAR_V2_DISPLAY_SCALE)
        .setDepth(z)
        .setVisible(false)
        .setInteractive({ useHandCursor: true });
      sprite.on("pointerdown", () => this.openModal(n));
      scene.light?.entity(sprite);
      const label = scene.add.text(sc.x, sc.y - 36 * SPR, `[${n.seal}] ${n.name}`, lblStyle)
        .setOrigin(0.5, 1)
        .setDepth(99991)
        .setInteractive({ useHandCursor: true });
      label.on("pointerdown", () => this.openModal(n));
      this.visuals.push({ def: n, wx, wy, shadow, sprite, label, dir: "s", ready: false });
      wantNpcSbV2(scene, n.id, true);
    }

    this.promptText = scene.add.text(0, 0, "", {
      fontFamily: "Be Vietnam Pro, ui-sans-serif, system-ui, sans-serif",
      fontSize: "7.5px",
      fontStyle: "700",
      color: "#fff7e0",
      stroke: "#1a1020",
      strokeThickness: 3,
      backgroundColor: "#7a231de6",
      padding: { x: 6, y: 2.5 },
      resolution: 4,
    }).setOrigin(0.5, 1).setDepth(99995).setVisible(false);

    this.onUpdate = () => this.tickProximity();
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.onUpdate);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
    scene.events.once(Phaser.Scenes.Events.DESTROY, () => this.destroy());
  }

  mount(root: HTMLElement) {
    root.append(this.backdrop);
  }

  interactNearest(): boolean {
    if (this.activeNpc) {
      this.closeModal();
      return true;
    }
    if (!this.nearNpc) return false;
    this.openModal(this.nearNpc);
    return true;
  }

  openById(id: string) {
    const found = SANDBOX_NPCS.find((n) => n.id === id);
    if (found) this.openModal(found);
  }

  private playNpcDir(v: NpcVisual, dir: IsoDir8) {
    const texKey = `npc_sb_${v.def.id}_idle`;
    if (!this.scene.textures.exists(texKey)) return;
    const { row, dir5, flipX } = resolveDir5(dir);
    const animKey = `${texKey}_${dir5}`;
    if (!this.scene.anims.exists(animKey)) {
      const start = row * 4;
      this.scene.anims.create({
        key: animKey,
        frames: this.scene.anims.generateFrameNumbers(texKey, { start, end: start + 3 }),
        frameRate: 5,
        repeat: -1,
      });
    }
    v.dir = dir;
    v.ready = true;
    v.sprite.setVisible(true).setFlipX(flipX);
    if (v.sprite.anims.currentAnim?.key !== animKey) v.sprite.play(animKey, true);
  }

  private tickProximity() {
    const meVis = this.scene.players.get(this.scene.me);
    const meState = this.scene.room?.state?.players?.get(this.scene.me);
    const wx = meVis?.wx ?? meState?.x;
    const wy = meVis?.wy ?? meState?.y;

    let best: SandboxNpcDef | null = null;
    let bestD = 96;
    for (const v of this.visuals) {
      const st = wantNpcSbV2(this.scene, v.def.id, true);
      if (st === "ready") {
        let wantDir: IsoDir8 = "s";
        if (wx !== undefined && wy !== undefined) {
          const dist = Math.hypot(wx - v.wx, wy - v.wy);
          if (dist < 150) {
            const pSc = worldToScreen(wx, wy), nSc = worldToScreen(v.wx, v.wy);
            wantDir = dir8FromDelta(pSc.x - nSc.x, pSc.y - nSc.y);
          }
          if (dist < bestD) { bestD = dist; best = v.def; }
        }
        if (!v.ready || v.dir !== wantDir) this.playNpcDir(v, wantDir);
      } else if (wx !== undefined && wy !== undefined) {
        const dist = Math.hypot(wx - v.wx, wy - v.wy);
        if (dist < bestD) { bestD = dist; best = v.def; }
      }
    }

    this.nearNpc = best;
    if (best && !this.activeNpc) {
      const sc = worldToScreen(best.tx * TILE, best.ty * TILE);
      this.promptText
        .setPosition(sc.x, sc.y - 48 * SPR)
        .setText(`[F] ${best.greet}`)
        .setVisible(true);
    } else {
      this.promptText.setVisible(false);
    }
  }

  private openModal(npc: SandboxNpcDef) {
    this.activeNpc = npc;
    this.promptText.setVisible(false);
    this.backdrop.classList.remove("hidden");
    this.backdrop.innerHTML = `
      <div class="sb-npc-modal" role="dialog" aria-label="${npc.name}">
        <div class="sb-npc-head">
          <div class="sb-row" style="gap:9px">
            <span class="sb-npc-seal">${npc.seal}</span>
            <div>
              <div style="font-size:13.5px;font-weight:800;color:#ffe49a">${npc.name}</div>
              <div style="font-size:10.5px;color:#d6c8a8">${npc.role}</div>
            </div>
          </div>
          <button type="button" class="sb-btn sm" data-npc-close="1">Đóng (Esc)</button>
        </div>
        <div class="sb-npc-body">
          <div class="sb-npc-intro">
            <img class="sb-npc-portrait" src="ui/npc_sb/${npc.id}.png" width="96" height="96" alt="${npc.name}">
            <p class="sb-npc-quote">“${npc.quote}”</p>
          </div>
          <div class="sb-npc-acts">
            ${npc.actions.map((a, idx) => `
              <button type="button" class="sb-npc-act" data-npc-act="${idx}">
                <strong>${a.title}</strong>
                <small>${a.desc}</small>
              </button>
            `).join("")}
          </div>
        </div>
      </div>
    `;
    this.backdrop.querySelector<HTMLButtonElement>("[data-npc-close]")!.onclick = () => this.closeModal();
    this.backdrop.querySelectorAll<HTMLButtonElement>("[data-npc-act]").forEach((btn) => {
      btn.onclick = () => {
        const act = npc.actions[Number(btn.dataset.npcAct)];
        if (!act) return;
        if (act.warpZone !== undefined) this.warpZone(act.warpZone);
        if (act.payload) this.sendSandbox(act.payload);
        this.closeModal();
      };
    });
  }

  closeModal() {
    this.activeNpc = null;
    this.backdrop.classList.add("hidden");
  }

  destroy() {
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.onUpdate);
    for (const v of this.visuals) {
      v.shadow.destroy();
      v.sprite.destroy();
      v.label.destroy();
    }
    this.visuals.length = 0;
    this.promptText.destroy();
    this.backdrop.remove();
  }
}
