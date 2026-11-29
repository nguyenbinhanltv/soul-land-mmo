// Lớp tăng cường môi trường & thị giác bản đồ Sandbox Dev v2.0 ("Vạn Đạo Diễn Võ Trường"):
// - Vạch đo cự ly đồng tâm (64 / 128 / 192 / 256 px) khắc ngay trên sàn Lôi Đài Khu 1 & Khu 2
// - Hạt không khí nhẹ (cánh hoa Ngân Hạnh vàng bay & đom đóm linh khí trôi lơ lửng, tự hạ theo fxLevel)
import Phaser from "phaser";
import { TILE } from "../../../shared/data.ts";
import { worldToScreen, strokeGround } from "../iso.ts";
import { fxLevel, fxPrefs } from "../combatFx.ts";
import type { GameScene } from "../scenes/GameScene.ts";

interface Mote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  col: number;
  phase: number;
}

const ARENA_CENTERS = [
  { x: 18 * TILE, y: 15 * TILE, col: 0xffd859, label: "LÔI ĐÀI BÁT QUÁI" },
  { x: 81 * TILE, y: 15 * TILE, col: 0xb48eff, label: "ĐẤU TRƯỜNG LIÊN HOÀN" },
  { x: 50 * TILE, y: 59 * TILE, col: 0x5ec8ff, label: "BỆ THỬ CƠ GIÁP 160px" },
] as const;

const RANGE_RINGS = [64, 128, 192] as const;

export class SandboxEnvironment {
  private floorG: Phaser.GameObjects.Graphics;
  private moteG: Phaser.GameObjects.Graphics;
  private motes: Mote[] = [];
  private onUpdate: (_t: number, dtMs: number) => void;

  constructor(private scene: GameScene) {
    // Vẽ vạch cự ly nằm sát mặt đất (trên ground -100000, dưới toàn bộ thực thể!)
    this.floorG = scene.add.graphics().setDepth(-55000);
    this.moteG = scene.add.graphics().setDepth(99950);
    this.drawArenaMarkings();
    this.initMotes();
    this.onUpdate = (_t, dtMs) => this.updateMotes(Math.min(0.1, dtMs / 1000));
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.onUpdate);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
    scene.events.once(Phaser.Scenes.Events.DESTROY, () => this.destroy());
  }

  private drawArenaMarkings() {
    this.floorG.clear();
    for (const a of ARENA_CENTERS) {
      for (let i = 0; i < RANGE_RINGS.length; i++) {
        const r = RANGE_RINGS[i];
        this.floorG.lineStyle(i === 0 ? 1.5 : 1.1, a.col, i === 0 ? 0.42 : 0.24);
        strokeGround(this.floorG, a.x, a.y, r);
      }
      // Chữ thập tâm đấu trường
      const p0 = worldToScreen(a.x - 16, a.y), p1 = worldToScreen(a.x + 16, a.y);
      const q0 = worldToScreen(a.x, a.y - 16), q1 = worldToScreen(a.x, a.y + 16);
      this.floorG.lineStyle(1.2, a.col, 0.35).lineBetween(p0.x, p0.y, p1.x, p1.y).lineBetween(q0.x, q0.y, q1.x, q1.y);
    }
  }

  private initMotes() {
    const cols = [0xffd859, 0xffe89e, 0x7ef0ff, 0xd59eff];
    for (let i = 0; i < 36; i++) {
      this.motes.push({
        x: (12 + Math.random() * 76) * TILE,
        y: (8 + Math.random() * 64) * TILE,
        vx: 4 + Math.random() * 8,
        vy: 2 + Math.random() * 5,
        size: i % 3 === 0 ? 2 : 1.4,
        col: cols[i % cols.length],
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private updateMotes(dt: number) {
    this.moteG.clear();
    if (fxPrefs.reduce || fxLevel() === "low") return;
    const count = fxLevel() === "high" ? this.motes.length : 18;
    const now = performance.now() / 1000;
    for (let i = 0; i < count; i++) {
      const m = this.motes[i];
      m.x += m.vx * dt;
      m.y += (m.vy + Math.sin(now * 1.4 + m.phase) * 3) * dt;
      if (m.x > 94 * TILE) m.x = 6 * TILE;
      if (m.y > 74 * TILE) m.y = 6 * TILE;
      const sc = worldToScreen(m.x, m.y);
      const alpha = 0.28 + 0.32 * (0.5 + 0.5 * Math.sin(now * 2.2 + m.phase));
      this.moteG.fillStyle(m.col, alpha).fillCircle(sc.x, sc.y - 18, m.size);
    }
  }

  destroy() {
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.onUpdate);
    this.floorG.destroy();
    this.moteG.destroy();
  }
}
