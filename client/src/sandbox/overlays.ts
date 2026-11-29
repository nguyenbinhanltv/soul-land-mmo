// Lớp phủ kỹ thuật trực tiếp trong Phaser cho Phòng Tập Dev:
// lưới va chạm, lưới ô Tiled, hitbox & tầm đánh/nhặt/NPC, Server Ghost + độ lệch, đường tìm đường A*, nhãn độ sâu, biển tên 6 phân khu.
import Phaser from "phaser";
import { ATTACK_REACH, BEAST_HALF, NPC_RANGE, PICKUP_RANGE, TILE } from "../../../shared/data.ts";
import { PLAYER_HH, PLAYER_HW } from "../../../shared/move.ts";
import { SPR, worldToScreen, ptsToScreen, strokeGround } from "../iso.ts";
import type { GameScene } from "../scenes/GameScene.ts";

export interface OverlayFlags {
  zones: boolean;
  collision: boolean;
  grid: boolean;
  hitboxes: boolean;
  ghost: boolean;
  path: boolean;
  depth: boolean;
}

const ZONE_RECTS = [
  { id: 0, label: "KHU 0 · VẠN ĐẠO QUẢNG TRƯỜNG & 8 NPC", tx: 50, ty: 20, col: "#ffe08a" },
  { id: 1, label: "KHU 1 · LÔI ĐÀI CHIẾN ĐẤU, DPS & BOSS 3 PHA", tx: 18, ty: 5, col: "#ffd470" },
  { id: 2, label: "KHU 2 · THÍ LUYỆN PHẢN ĐÒN (PARRY) & PUPPET", tx: 81, ty: 5, col: "#9cd4ff" },
  { id: 3, label: "KHU 3 · VẬT LÝ, VA CHẠM, A* & ĐUA TỐC ĐỘ", tx: 18, ty: 46, col: "#ff9e7a" },
  { id: 4, label: "KHU 4 · XƯỞNG CƠ GIÁP & SÂN KHẤU 8 HƯỚNG", tx: 50, ty: 46, col: "#d5a6ff" },
  { id: 5, label: "KHU 5 · VƯỜN ĐỊA HÌNH, ÁNH SÁNG & HUYẾT ĐÀN", tx: 81, ty: 46, col: "#7ef0ff" },
];

export class SandboxOverlays {
  flags: OverlayFlags = {
    zones: true,
    collision: false,
    grid: false,
    hitboxes: false,
    ghost: true,
    path: false,
    depth: false,
  };

  private g: Phaser.GameObjects.Graphics;
  private topG: Phaser.GameObjects.Graphics;
  private zoneTexts: Phaser.GameObjects.Text[] = [];
  private depthTexts: Phaser.GameObjects.Text[] = [];
  private ghostText: Phaser.GameObjects.Text;
  private dummyLabels = new Map<string, Phaser.GameObjects.Text>();
  private dummyInfo = new Map<string, string>();
  private onUpdate: () => void;

  constructor(private scene: GameScene) {
    this.g = scene.add.graphics().setDepth(99950);
    this.topG = scene.add.graphics().setDepth(99990);
    const style: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: "ui-sans-serif, system-ui, sans-serif",
      fontSize: "8px",
      fontStyle: "700",
      stroke: "#000000",
      strokeThickness: 2,
      backgroundColor: "#0a101acc",
      padding: { x: 4, y: 2 },
      resolution: 4,
    };

    for (const z of ZONE_RECTS) {
      const s = worldToScreen(z.tx * TILE, z.ty * TILE);
      const t = scene.add.text(s.x, s.y - 10, z.label, { ...style, color: z.col })
        .setOrigin(0.5, 1)
        .setDepth(99982);
      this.zoneTexts.push(t);
    }

    this.ghostText = scene.add.text(0, 0, "", {
      ...style,
      fontSize: "7px",
      color: "#ff8c8c",
    }).setOrigin(0.5, 1).setDepth(99991).setVisible(false);

    this.onUpdate = () => this.draw();
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.onUpdate);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
    scene.events.once(Phaser.Scenes.Events.DESTROY, () => this.destroy());
  }

  setDummies(list: { bid: string; label: string }[]) {
    this.dummyInfo.clear();
    for (const d of list) this.dummyInfo.set(d.bid, d.label);
  }

  private draw() {
    this.g.clear();
    this.topG.clear();
    for (const t of this.zoneTexts) t.setVisible(this.flags.zones);
    this.ghostText.setVisible(false);

    const grid = this.scene.grid;
    const cam = this.scene.cameras.main;
    const view = cam.worldView;
    const st = this.scene.room?.state;

    // 1. Lưới ô & Lưới va chạm (chỉ vẽ quanh người chơi trong bán kính 18 ô để giữ 60 FPS)
    if ((this.flags.collision || this.flags.grid) && grid && st) {
      const me = st.players?.get(this.scene.me);
      const cx = Math.floor((me?.x ?? 40 * TILE) / TILE);
      const cy = Math.floor((me?.y ?? 30 * TILE) / TILE);
      const rad = 18;
      const x0 = Math.max(0, cx - rad), x1 = Math.min(grid.MW - 1, cx + rad);
      const y0 = Math.max(0, cy - rad), y1 = Math.min(grid.MH - 1, cy + rad);
      for (let ty = y0; ty <= y1; ty++) {
        for (let tx = x0; tx <= x1; tx++) {
          const solid = grid.solid[ty * grid.MW + tx] === 1;
          if (!this.flags.grid && !solid) continue;
          const pts = ptsToScreen([
            { x: tx * TILE, y: ty * TILE },
            { x: (tx + 1) * TILE, y: ty * TILE },
            { x: (tx + 1) * TILE, y: (ty + 1) * TILE },
            { x: tx * TILE, y: (ty + 1) * TILE },
          ]);
          if (solid && this.flags.collision) {
            this.g.fillStyle(0xff3b3b, 0.28).fillPoints(pts, true);
            this.g.lineStyle(1, 0xff6b6b, 0.8).strokePoints(pts, true, true);
          } else if (this.flags.grid) {
            this.g.lineStyle(0.75, 0x7ef0ff, 0.2).strokePoints(pts, true, true);
          }
        }
      }
    }

    // 2. Hitboxes & vòng tầm đánh / tầm nhặt / tầm NPC
    if (this.flags.hitboxes && st) {
      const me = st.players?.get(this.scene.me);
      const meVis = this.scene.players.get(this.scene.me);
      const mx = meVis?.wx ?? me?.x, my = meVis?.wy ?? me?.y;
      if (mx !== undefined && my !== undefined) {
        // Hộp chân PLAYER_HW × PLAYER_HH
        const box = ptsToScreen([
          { x: mx - PLAYER_HW, y: my - PLAYER_HH },
          { x: mx + PLAYER_HW, y: my - PLAYER_HH },
          { x: mx + PLAYER_HW, y: my + PLAYER_HH },
          { x: mx - PLAYER_HW, y: my + PLAYER_HH },
        ]);
        this.topG.lineStyle(1.5, 0x6bff9c, 0.95).strokePoints(box, true, true);
        // Vòng tầm đánh thường, tầm nhặt đồ, tầm NPC
        this.topG.lineStyle(1, 0xffd470, 0.65);
        strokeGround(this.topG, mx, my, ATTACK_REACH.fwd + ATTACK_REACH.r);
        this.topG.lineStyle(1, 0x7ef0ff, 0.55);
        strokeGround(this.topG, mx, my, PICKUP_RANGE);
        this.topG.lineStyle(1, 0xd5a6ff, 0.45);
        strokeGround(this.topG, mx, my, NPC_RANGE);
      }
      st.beasts?.forEach((b: { x: number; y: number }, bid: string) => {
        const bp = this.scene.bpos.get(bid) ?? b;
        this.topG.lineStyle(1, 0xff7b54, 0.75);
        strokeGround(this.topG, bp.x, bp.y, BEAST_HALF);
      });
    }

    // 3. Server Ghost (vị trí thật server vs vị trí dự đoán client)
    if (this.flags.ghost && st) {
      const me = st.players?.get(this.scene.me);
      const meVis = this.scene.players.get(this.scene.me);
      if (me && meVis) {
        const srv = worldToScreen(me.x, me.y);
        const cli = worldToScreen(meVis.wx, meVis.wy);
        const delta = Math.hypot(me.x - meVis.wx, me.y - meVis.wy);
        this.topG.lineStyle(1.5, 0xff4545, 0.95)
          .strokeRect(srv.x - 6 * SPR, srv.y - 22 * SPR, 12 * SPR, 24 * SPR);
        if (delta > 0.5) {
          this.topG.lineStyle(1.2, 0xffb347, 0.9).lineBetween(cli.x, cli.y, srv.x, srv.y);
        }
        this.ghostText
          .setPosition(srv.x, srv.y - 24 * SPR)
          .setText(`SRV d=${delta.toFixed(1)}px`)
          .setVisible(true);
      }
    }

    // 4. Đường tìm đường A* hiện tại (`scene.goal` / `scene.path`)
    if (this.flags.path) {
      const sc = this.scene as unknown as {
        path?: { x: number; y: number }[];
        goal?: { x: number; y: number } | null;
      };
      const meVis = this.scene.players.get(this.scene.me);
      const pts: { x: number; y: number }[] = [];
      if (meVis) pts.push({ x: meVis.wx, y: meVis.wy });
      if (sc.path?.length) pts.push(...sc.path);
      else if (sc.goal) pts.push(sc.goal);
      if (pts.length >= 2) {
        this.topG.lineStyle(2, 0x7ef0ff, 0.9);
        const screenPts = pts.map((p) => worldToScreen(p.x, p.y));
        this.topG.strokePoints(screenPts, false, false);
        for (const p of screenPts.slice(1)) {
          this.topG.fillStyle(0x7ef0ff, 1).fillCircle(p.x, p.y, 2.5);
        }
      }
    }

    // 5. Nhãn độ sâu (Depth) trực quan trên các thực thể trong khung hình
    let usedDepth = 0;
    if (this.flags.depth) {
      const putDepth = (x: number, y: number, d: number, tag: string) => {
        if (x < view.x - 40 || x > view.right + 40 || y < view.y - 40 || y > view.bottom + 40) return;
        let t = this.depthTexts[usedDepth++];
        if (!t) {
          t = this.scene.add.text(0, 0, "", {
            fontFamily: "monospace",
            fontSize: "6px",
            color: "#ffe082",
            backgroundColor: "#000000b0",
            padding: { x: 2, y: 1 },
            resolution: 4,
          }).setOrigin(0.5, 0).setDepth(99992);
          this.depthTexts.push(t);
        }
        t.setPosition(x, y + 2).setText(`${tag} z=${Math.round(d)}`).setVisible(true);
      };
      this.scene.players.forEach((v, id) => putDepth(v.root.x, v.root.y, v.root.depth, id === this.scene.me ? "ME" : "P"));
      this.scene.beasts.forEach((s) => putDepth(s.x, s.y, s.depth, "B"));
    }
    for (let i = usedDepth; i < this.depthTexts.length; i++) this.depthTexts[i].setVisible(false);

    // 6. Nhãn cho 3 Bù nhìn DPS ở Khu 1 (luôn hiển thị rõ loại bù nhìn)
    const seenDummy = new Set<string>();
    for (const [bid, label] of this.dummyInfo) {
      const s = this.scene.beasts.get(bid);
      if (!s) continue;
      seenDummy.add(bid);
      let t = this.dummyLabels.get(bid);
      if (!t) {
        t = this.scene.add.text(0, 0, label, {
          fontFamily: "ui-sans-serif, system-ui, sans-serif",
          fontSize: "7px",
          fontStyle: "700",
          color: "#ffd470",
          stroke: "#000",
          strokeThickness: 2,
          backgroundColor: "#14100acc",
          padding: { x: 3, y: 1 },
          resolution: 4,
        }).setOrigin(0.5, 1).setDepth(99988);
        this.dummyLabels.set(bid, t);
      }
      t.setPosition(s.x, s.y - 26 * SPR).setVisible(true);
    }
    for (const [bid, t] of this.dummyLabels) {
      if (!seenDummy.has(bid)) { t.destroy(); this.dummyLabels.delete(bid); }
    }
  }

  destroy() {
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.onUpdate);
    this.g.destroy();
    this.topG.destroy();
    this.ghostText.destroy();
    for (const t of this.zoneTexts) t.destroy();
    for (const t of this.depthTexts) t.destroy();
    for (const t of this.dummyLabels.values()) t.destroy();
    this.zoneTexts.length = 0;
    this.depthTexts.length = 0;
    this.dummyLabels.clear();
  }
}
