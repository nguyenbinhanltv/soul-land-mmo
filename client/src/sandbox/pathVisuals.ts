// Lớp hiệu ứng Phaser trực tiếp (60 FPS) cho Sandbox Dev v2.0:
// - 3-Layer VFX (vòng mặt đất + vệt chém / tia pháo / tên lửa cong / tàn ảnh lướt + hạt tia lửa)
// - Combat Feel v2 (Hit-stop, Camera Shake phân cấp, Slow-mo Hoàn Mỹ Phản Chấn & Eject, chớp viền màn hình)
// - Vòng cảnh báo đỏ (Telegraph) cho Sát Thủ Thí Luyện Parry & Boss 3 Pha
// - Đồng bộ âm thanh 3 lớp Web Audio (`combatAudio`).
import Phaser from "phaser";
import {
  ARMOR_TIERS, MECHA_TIERS, pathDefOf,
  type PathProtoState,
} from "../../../shared/sandboxPaths.ts";
import { SPR, worldToScreen, strokeGround } from "../iso.ts";
import { hitstopOn, shakeK } from "../combatFx.ts";
import { combatAudio } from "./combatAudio.ts";
import type { GameScene } from "../scenes/GameScene.ts";

interface BeamFx {
  x0: number; y0: number; x1: number; y1: number;
  col: number; width: number; t: number; maxT: number;
}
interface RingFx {
  x: number; y: number; r0: number; r1: number;
  col: number; t: number; maxT: number;
}
interface SlashFx {
  x: number; y: number; ang: number; rad: number; arc: number;
  col: number; t: number; maxT: number; step: number;
}
interface AfterimageFx {
  x: number; y: number; col: number; t: number; maxT: number;
}
interface SparkFx {
  x: number; y: number; vx: number; vy: number;
  col: number; size: number; t: number; maxT: number;
}
interface MissileFx {
  x0: number; y0: number; cx: number; cy: number; x1: number; y1: number;
  col: number; t: number; maxT: number;
}
interface TelegraphFx {
  x: number; y: number; r: number; col: number; t: number; maxT: number; label: string;
}

function hexNum(c: string, def = 0x5ec8ff): number {
  const n = Number.parseInt(c.replace("#", ""), 16);
  return Number.isFinite(n) ? n : def;
}

const SHAKE_AMP = [0, 0.0022, 0.0048, 0.0085] as const;
const SHAKE_MS = [0, 95, 165, 250] as const;

export class SandboxPathVisuals {
  private g: Phaser.GameObjects.Graphics;
  private rimG: Phaser.GameObjects.Graphics;
  private badge: Phaser.GameObjects.Text;
  private spiritText: Phaser.GameObjects.Text;
  private turretText: Phaser.GameObjects.Text;
  private state: PathProtoState | null = null;
  private beams: BeamFx[] = [];
  private rings: RingFx[] = [];
  private slashes: SlashFx[] = [];
  private afterimages: AfterimageFx[] = [];
  private sparks: SparkFx[] = [];
  private missiles: MissileFx[] = [];
  private telegraphs: TelegraphFx[] = [];
  private rimFlash = { col: 0xffd147, t: 0, maxT: 0 };
  private hitstopTimer = 0;
  private onUpdate: (_t: number, dtMs: number) => void;

  constructor(private scene: GameScene) {
    this.g = scene.add.graphics().setDepth(99960);
    this.rimG = scene.add.graphics().setScrollFactor(0).setDepth(99998);
    const baseStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: "ui-sans-serif, system-ui, sans-serif",
      fontSize: "7.5px",
      fontStyle: "700",
      stroke: "#000000",
      strokeThickness: 2.5,
      backgroundColor: "#0c1220cc",
      padding: { x: 4, y: 1.5 },
      resolution: 4,
    };
    this.badge = scene.add.text(0, 0, "", baseStyle).setOrigin(0.5, 1).setDepth(99993).setVisible(false);
    this.spiritText = scene.add.text(0, 0, "Hồn Linh", { ...baseStyle, fontSize: "6.5px", color: "#7ef0ff" })
      .setOrigin(0.5, 1).setDepth(99992).setVisible(false);
    this.turretText = scene.add.text(0, 0, "Pháo Đài Hồn Đạo", { ...baseStyle, fontSize: "6.5px", color: "#d19cff" })
      .setOrigin(0.5, 1).setDepth(99992).setVisible(false);

    this.onUpdate = (_t, dtMs) => this.update(Math.min(0.1, dtMs / 1000));
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.onUpdate);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
    scene.events.once(Phaser.Scenes.Events.DESTROY, () => this.destroy());
  }

  setState(st: PathProtoState) {
    this.state = st;
  }

  private applyFeel(hitstopMs: number, shakeTier: number, sfx?: string, comboStep = 1, dx = 0, dy = 0) {
    if (sfx) combatAudio.play(sfx, comboStep);
    const sk = shakeK();
    if (shakeTier > 0 && sk > 0) {
      const idx = Math.min(3, Math.max(1, Math.round(shakeTier))) as 1 | 2 | 3;
      this.scene.cameras.main.shake(SHAKE_MS[idx], SHAKE_AMP[idx] * sk);
      if (dx !== 0 || dy !== 0) this.scene.kickCamera(dx, dy, idx * 4.5);
    }
    if (hitstopMs > 0 && hitstopOn()) {
      window.clearTimeout(this.hitstopTimer);
      const base = this.scene.slowmo || 1;
      this.scene.anims.globalTimeScale = 0.08;
      this.scene.tweens.timeScale = 0.08;
      this.hitstopTimer = window.setTimeout(() => {
        if (!this.scene.sys?.isActive()) return;
        this.scene.anims.globalTimeScale = base;
        this.scene.tweens.timeScale = base;
      }, Math.min(130, hitstopMs));
    }
  }

  private spawnSparks(wx: number, wy: number, col: number, count: number, speed = 55) {
    const sc = worldToScreen(wx, wy);
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const spd = speed * (0.45 + Math.random() * 0.8);
      this.sparks.push({
        x: sc.x,
        y: sc.y - 10,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd * 0.65 - 24,
        col,
        size: 1.5 + Math.random() * 2,
        t: 0,
        maxT: 0.28 + Math.random() * 0.24,
      });
    }
    if (this.sparks.length > 160) this.sparks.splice(0, this.sparks.length - 160);
  }

  onFx(m: Record<string, unknown>) {
    const kind = typeof m.kind === "string" ? m.kind : "";
    const colHex = typeof m.col === "string" ? m.col : "#5ec8ff";
    const col = hexNum(colHex);
    const sfx = typeof m.sfx === "string" ? m.sfx : undefined;
    const hitstopMs = Number(m.hitstopMs) || 0;
    const shakeTier = Number(m.shakeTier) || 0;

    if (kind === "text" && typeof m.x === "number" && typeof m.y === "number" && typeof m.text === "string") {
      this.spawnFloatText(m.x, m.y, m.text, colHex);
    } else if (kind === "combo" && typeof m.x0 === "number" && typeof m.y0 === "number") {
      const x1 = Number(m.x1) || m.x0 + 48, y1 = Number(m.y1) || m.y0;
      const step = Number(m.step) || 1;
      const ang = Math.atan2(y1 - m.y0, x1 - m.x0);
      this.slashes.push({
        x: m.x0, y: m.y0, ang,
        rad: Math.min(72, Math.max(30, (Number(m.range) || 72) * 0.55)),
        arc: ((Number(m.arcDeg) || 110) * Math.PI) / 180,
        col, t: 0, maxT: step === 3 ? 0.34 : 0.22, step,
      });
      if (step === 3) {
        this.rings.push({ x: x1, y: y1, r0: 8, r1: 68, col, t: 0, maxT: 0.36 });
      }
      this.spawnSparks(x1, y1, col, step === 3 ? 14 : 7, step === 3 ? 85 : 50);
      this.applyFeel(hitstopMs, shakeTier, sfx, step, x1 - m.x0, y1 - m.y0);
    } else if (kind === "skill" && typeof m.x0 === "number" && typeof m.y0 === "number") {
      const x0 = m.x0, y0 = m.y0;
      const x1 = Number(m.x1) || x0, y1 = Number(m.y1) || y0;
      const skKind = typeof m.skillKind === "string" ? m.skillKind : "aoe";
      const rad = Math.max(42, Number(m.radius) || 84);
      if (m.afterimage) {
        for (let i = 0; i < 4; i++) {
          const f = i / 4;
          this.afterimages.push({ x: x0 + (x1 - x0) * f, y: y0 + (y1 - y0) * f, col, t: i * 0.04, maxT: 0.42 });
        }
      }
      if (skKind === "beam") {
        this.beams.push({ x0, y0, x1, y1, col, width: 9, t: 0, maxT: 0.44 });
        this.spawnSparks(x1, y1, col, 16, 95);
      } else if (skKind === "missile") {
        for (let i = 0; i < 4; i++) {
          const side = i % 2 === 0 ? -1 : 1;
          this.missiles.push({
            x0, y0,
            cx: (x0 + x1) * 0.5 + side * (28 + i * 10),
            cy: (y0 + y1) * 0.5 - 38 - i * 8,
            x1: x1 + (Math.random() - 0.5) * 26,
            y1: y1 + (Math.random() - 0.5) * 18,
            col, t: -i * 0.045, maxT: 0.34,
          });
        }
        this.rings.push({ x: x1, y: y1, r0: 10, r1: rad, col, t: 0, maxT: 0.45 });
        this.spawnSparks(x1, y1, col, 18, 90);
      } else if (skKind === "pull") {
        this.rings.push({ x: x0, y: y0, r0: rad, r1: 12, col, t: 0, maxT: 0.42 });
        this.spawnSparks(x0, y0, col, 16, 75);
      } else if (skKind === "parry") {
        this.rings.push({ x: x0, y: y0, r0: 14, r1: 62, col: 0xffd147, t: 0, maxT: 0.38 });
      } else {
        this.rings.push({ x: x1, y: y1, r0: 10, r1: rad, col, t: 0, maxT: 0.44 });
        this.slashes.push({ x: x0, y: y0, ang: Math.atan2(y1 - y0, x1 - x0), rad: 46, arc: Math.PI * 0.85, col, t: 0, maxT: 0.28, step: 3 });
        this.spawnSparks(x1, y1, col, 14, 80);
      }
      if (typeof m.name === "string") this.spawnFloatText(x0, y0 - 30, m.name, colHex, 7.5);
      this.applyFeel(hitstopMs, shakeTier, sfx, 2, x1 - x0, y1 - y0);
    } else if (kind === "reaction" && typeof m.x === "number" && typeof m.y === "number") {
      const r = Number(m.r) || 100;
      this.rings.push({ x: m.x, y: m.y, r0: 10, r1: r, col, t: 0, maxT: 0.52 });
      this.rings.push({ x: m.x, y: m.y, r0: 6, r1: r * 0.65, col: 0xffffff, t: 0, maxT: 0.32 });
      this.spawnSparks(m.x, m.y, col, 22, 110);
      this.spawnFloatText(m.x, m.y - 38, `★ ${String(m.name ?? "PHẢN ỨNG").toUpperCase()} +${m.dmg ?? 0}!`, colHex, 9.5);
      this.rimFlash = { col, t: 0, maxT: 0.22 };
      this.applyFeel(hitstopMs || 65, shakeTier || 2, sfx || "reaction_boom", 3);
    } else if (kind === "telegraph" && typeof m.x === "number" && typeof m.y === "number") {
      this.telegraphs.push({
        x: m.x, y: m.y,
        r: Number(m.r) || 96,
        col: hexNum(typeof m.col === "string" ? m.col : "#ff3b5c", 0xff3b5c),
        t: 0,
        maxT: Number(m.dur) || 0.8,
        label: typeof m.label === "string" ? m.label : "CẢNH BÁO!",
      });
      combatAudio.play("telegraph_warn", 1);
    } else if (kind === "ult" && typeof m.x === "number" && typeof m.y === "number") {
      this.rings.push({ x: m.x, y: m.y, r0: 14, r1: 130, col, t: 0, maxT: 0.65 });
      this.spawnSparks(m.x, m.y, col, 24, 110);
      if (typeof m.label === "string") this.spawnFloatText(m.x, m.y - 36, m.label, colHex, 9);
      this.rimFlash = { col, t: 0, maxT: 0.28 };
      this.applyFeel(hitstopMs || 70, shakeTier || 3, sfx || "ult_stomp", 3);
    } else if (kind === "pathSwitch" && typeof m.x === "number" && typeof m.y === "number") {
      this.rings.push({ x: m.x, y: m.y, r0: 10, r1: 72, col, t: 0, maxT: 0.45 });
      this.spawnSparks(m.x, m.y, col, 12, 65);
    } else if (kind === "beam" && typeof m.x0 === "number" && typeof m.y0 === "number" && typeof m.x1 === "number" && typeof m.y1 === "number") {
      this.beams.push({ x0: m.x0, y0: m.y0, x1: m.x1, y1: m.y1, col, width: Number(m.w) || 2.5, t: 0, maxT: 0.28 });
    } else if (kind === "cannon" && typeof m.x0 === "number" && typeof m.y0 === "number" && typeof m.x1 === "number" && typeof m.y1 === "number") {
      this.beams.push({ x0: m.x0, y0: m.y0, x1: m.x1, y1: m.y1, col, width: 12, t: 0, maxT: 0.65 });
      this.rings.push({ x: m.x0, y: m.y0, r0: 8, r1: 58, col, t: 0, maxT: 0.4 });
      this.spawnSparks(m.x1, m.y1, col, 26, 120);
      this.spawnFloatText(m.x0, m.y0 - 38, "ĐỊNH TRANG HỒN ĐẠO PHÁO!", "#ffe066", 9.5);
      this.rimFlash = { col: 0xffd452, t: 0, maxT: 0.32 };
      this.applyFeel(85, 3, "ult_cannon", 3, m.x1 - m.x0, m.y1 - m.y0);
    } else if ((kind === "parry" || kind === "perfectParry") && typeof m.x === "number" && typeof m.y === "number") {
      const perfect = kind === "perfectParry" || !!m.perfect;
      this.rings.push({ x: m.x, y: m.y, r0: 12, r1: perfect ? 140 : 110, col: 0xffd147, t: 0, maxT: 0.52 });
      if (perfect) this.rings.push({ x: m.x, y: m.y, r0: 8, r1: 95, col: 0xffffff, t: 0, maxT: 0.34 });
      this.spawnSparks(m.x, m.y, 0xffe885, perfect ? 28 : 16, perfect ? 125 : 85);
      this.spawnFloatText(
        m.x, m.y - 40,
        perfect ? `★ HOÀN MỸ PHẢN CHẤN! +${m.dmg ?? 0}` : `KIM CANG PHẢN CHẤN! +${m.dmg ?? 0}`,
        "#ffe885", perfect ? 10.5 : 9.5,
      );
      this.rimFlash = { col: 0xffd859, t: 0, maxT: perfect ? 0.35 : 0.2 };
      this.applyFeel(perfect ? 110 : 55, perfect ? 3 : 2, perfect ? "perfect_parry" : "cue_parry", 3);
    } else if (kind === "eject" && typeof m.x === "number" && typeof m.y === "number") {
      this.rings.push({ x: m.x, y: m.y, r0: 16, r1: 155, col: 0xff5c7c, t: 0, maxT: 0.72 });
      this.rings.push({ x: m.x, y: m.y, r0: 8, r1: 112, col: 0xffd470, t: 0, maxT: 0.55 });
      this.spawnSparks(m.x, m.y, 0xff6b8b, 32, 130);
      this.spawnFloatText(m.x, m.y - 42, `THOÁT HIỂM EJECT · NỔ LÕI ${m.dmg ?? 0}!`, "#ff6b8b", 10);
      this.rimFlash = { col: 0xff4b6e, t: 0, maxT: 0.38 };
      this.applyFeel(115, 3, "ult_eject", 3);
    }
  }

  private spawnFloatText(wx: number, wy: number, text: string, color: string, size = 8) {
    const s = worldToScreen(wx, wy);
    const t = this.scene.add.text(s.x, s.y, text, {
      fontFamily: "ui-sans-serif, system-ui, sans-serif",
      fontSize: `${size}px`,
      fontStyle: "800",
      color,
      stroke: "#000000",
      strokeThickness: 3,
      resolution: 4,
    }).setOrigin(0.5, 1).setDepth(99996);
    this.scene.tweens.add({
      targets: t,
      y: s.y - 28,
      alpha: 0,
      duration: 1150,
      ease: "Cubic.Out",
      onComplete: () => t.destroy(),
    });
  }

  private update(dt: number) {
    this.g.clear();
    this.rimG.clear();
    this.badge.setVisible(false);
    this.spiritText.setVisible(false);
    this.turretText.setVisible(false);

    // 0. Chớp viền màn hình khi Perfect Parry / Reaction / Ultimate / Eject
    if (this.rimFlash.maxT > 0) {
      this.rimFlash.t += dt;
      if (this.rimFlash.t >= this.rimFlash.maxT) {
        this.rimFlash.maxT = 0;
      } else {
        const a = (1 - this.rimFlash.t / this.rimFlash.maxT) * 0.26;
        const w = this.scene.scale.width, h = this.scene.scale.height;
        this.rimG.lineStyle(18, this.rimFlash.col, a).strokeRect(0, 0, w, h);
      }
    }

    // 1. Vòng cảnh báo đỏ (Telegraph) của Sát Thủ Parry & Boss 3 Pha
    for (let i = this.telegraphs.length - 1; i >= 0; i--) {
      const tg = this.telegraphs[i];
      tg.t += dt;
      if (tg.t >= tg.maxT) { this.telegraphs.splice(i, 1); continue; }
      const p = tg.t / tg.maxT;
      this.g.lineStyle(2.2, tg.col, 0.92);
      strokeGround(this.g, tg.x, tg.y, tg.r);
      this.g.lineStyle(1.4, 0xffd470, 0.85);
      strokeGround(this.g, tg.x, tg.y, Math.max(6, tg.r * p));
    }

    // 2. Tàn ảnh lướt (Afterimage Ghost Trails)
    for (let i = this.afterimages.length - 1; i >= 0; i--) {
      const af = this.afterimages[i];
      af.t += dt;
      if (af.t >= af.maxT) { this.afterimages.splice(i, 1); continue; }
      const a = (1 - af.t / af.maxT) * 0.52;
      const sc = worldToScreen(af.x, af.y);
      this.g.fillStyle(af.col, a).fillEllipse(sc.x, sc.y - 16, 12, 26);
      this.g.lineStyle(1.2, 0xffffff, a * 0.8).strokeEllipse(sc.x, sc.y - 16, 12, 26);
    }

    // 3. Vệt chém bán nguyệt (Combo & Melee Skills)
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const sl = this.slashes[i];
      sl.t += dt;
      if (sl.t >= sl.maxT) { this.slashes.splice(i, 1); continue; }
      const k = sl.t / sl.maxT;
      const a = 1 - k;
      const sc = worldToScreen(sl.x, sl.y);
      const r = sl.rad * (0.75 + k * 0.4);
      const a0 = sl.ang - sl.arc * 0.5;
      const a1 = sl.ang + sl.arc * 0.5;
      this.g.lineStyle(sl.step === 3 ? 6 * a + 1 : 3.5 * a + 1, sl.col, a * 0.85);
      this.g.beginPath();
      this.g.arc(sc.x, sc.y - 12, r, a0, a1, false);
      this.g.strokePath();
      this.g.lineStyle(1.8 * a, 0xffffff, a * 0.9);
      this.g.beginPath();
      this.g.arc(sc.x, sc.y - 12, r * 0.86, a0 + 0.12, a1 - 0.12, false);
      this.g.strokePath();
    }

    // 4. Tên lửa quỹ đạo cong (Bezier)
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const ms = this.missiles[i];
      ms.t += dt;
      if (ms.t < 0) continue;
      if (ms.t >= ms.maxT) { this.missiles.splice(i, 1); continue; }
      const u = ms.t / ms.maxT;
      const u0 = Math.max(0, u - 0.18);
      const pt = (s: number) => {
        const inv = 1 - s;
        return worldToScreen(
          inv * inv * ms.x0 + 2 * inv * s * ms.cx + s * s * ms.x1,
          inv * inv * ms.y0 + 2 * inv * s * ms.cy + s * s * ms.y1,
        );
      };
      const p0 = pt(u0), p1 = pt(u);
      this.g.lineStyle(3, ms.col, 0.88).lineBetween(p0.x, p0.y - 10, p1.x, p1.y - 10);
      this.g.fillStyle(0xffffff, 0.95).fillCircle(p1.x, p1.y - 10, 2.5);
    }

    // 5. Tia đạn / Định Trang Pháo và sóng xung kích mặt đất
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.t += dt;
      if (b.t >= b.maxT) { this.beams.splice(i, 1); continue; }
      const a = 1 - b.t / b.maxT;
      const p0 = worldToScreen(b.x0, b.y0);
      const p1 = worldToScreen(b.x1, b.y1);
      this.g.lineStyle(b.width * a + 2, b.col, a * 0.45).lineBetween(p0.x, p0.y - 8, p1.x, p1.y - 8);
      this.g.lineStyle(Math.max(1.5, b.width * 0.45 * a), 0xffffff, a).lineBetween(p0.x, p0.y - 8, p1.x, p1.y - 8);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt;
      if (r.t >= r.maxT) { this.rings.splice(i, 1); continue; }
      const k = r.t / r.maxT;
      const rad = r.r0 + (r.r1 - r.r0) * k;
      this.g.lineStyle(3 * (1 - k) + 0.5, r.col, (1 - k) * 0.9);
      strokeGround(this.g, r.x, r.y, rad);
    }

    // 6. Hạt tia lửa bùng nổ (Layer 3)
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i];
      sp.t += dt;
      if (sp.t >= sp.maxT) { this.sparks.splice(i, 1); continue; }
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.vy += 120 * dt;
      const a = 1 - sp.t / sp.maxT;
      this.g.fillStyle(sp.col, a).fillRect(sp.x, sp.y, sp.size, sp.size);
    }

    const st = this.state;
    if (!st) return;
    const meVis = this.scene.players.get(this.scene.me);
    const meState = this.scene.room?.state?.players?.get(this.scene.me);
    const wx = meVis?.wx ?? meState?.x;
    const wy = meVis?.wy ?? meState?.y;
    if (wx === undefined || wy === undefined) return;

    const sc = worldToScreen(wx, wy);
    const now = performance.now() / 1000;
    const def = pathDefOf(st.path);
    const pathCol = hexNum(def.color);
    const genderSym = st.gender === "female" ? "♀" : "♂";
    let badgeTxt = `${genderSym} ${def.shortName}`;
    let badgeCol = def.color;
    let badgeOffsetY = 34 * SPR;

    // 7. Vẽ hào quang đặc trưng theo từng Con Đường
    if (st.path === "hon_su") {
      if (st.spiritActive) {
        const sp = worldToScreen(st.spiritX, st.spiritY);
        const bob = Math.sin(now * 5) * 3;
        this.g.fillStyle(0x7ef0ff, 0.22).fillCircle(sp.x, sp.y - 10 + bob, 9);
        this.g.fillStyle(0xc4f8ff, 0.95).fillCircle(sp.x, sp.y - 10 + bob, 4.5);
        this.g.lineStyle(1.2, 0x5ec8ff, 0.85).strokeCircle(sp.x, sp.y - 10 + bob, 7.5 + Math.sin(now * 6) * 1.2);
        this.spiritText.setPosition(sp.x, sp.y - 20 + bob).setVisible(true);
      }
      if (st.ultT > 0) {
        this.g.lineStyle(1.8, 0x5ec8ff, 0.85);
        strokeGround(this.g, wx, wy, 108);
        this.g.lineStyle(1, 0xb5e8ff, 0.55);
        strokeGround(this.g, wx, wy, 72 + Math.sin(now * 4) * 5);
        badgeTxt = `${genderSym} Hồn Sư · LĨNH VỰC (${st.ultT}s)`;
      } else {
        badgeTxt = `${genderSym} Hồn Sư · Song Sinh #${st.twinSlot + 1}`;
      }
    } else if (st.path === "hon_dao") {
      if (st.overclock) {
        this.g.lineStyle(2, 0xffd452, 0.9);
        strokeGround(this.g, wx, wy, 26 + Math.sin(now * 10) * 3);
        badgeTxt = `${genderSym} Hồn Đạo · QUÁ ÁP +28%!`;
        badgeCol = "#ffd452";
      } else if (st.overheatT > 0) {
        this.g.lineStyle(2, 0xff5544, 0.95);
        strokeGround(this.g, wx, wy, 30);
        badgeTxt = `${genderSym} Hồn Đạo · QUÁ TẢI (${st.overheatT}s)`;
        badgeCol = "#ff6b6b";
      }
      if (st.turretT > 0) {
        const tp = worldToScreen(st.turretX, st.turretY);
        this.g.fillStyle(0x2d2148, 0.95).fillRect(tp.x - 6, tp.y - 12, 12, 12);
        this.g.lineStyle(1.5, 0xd19cff, 0.95).strokeRect(tp.x - 6, tp.y - 12, 12, 12);
        this.g.fillStyle(0xff9b42, 0.95).fillCircle(tp.x, tp.y - 13, 3.5);
        this.turretText.setPosition(tp.x, tp.y - 19).setText(`Pháo Đài (${st.turretT}s)`).setVisible(true);
      }
    } else if (st.path === "dau_khai") {
      const tier = ARMOR_TIERS.find((x) => x.tier === st.armorTier) ?? ARMOR_TIERS[3];
      const tc = hexNum(tier.col);
      if (st.ultT > 0) {
        if (!meVis?.rigV2?.inDauKhai) {
          const flap = Math.sin(now * 7) * 4;
          const cy = sc.y - 16 * SPR;
          this.g.fillStyle(tc, 0.28);
          this.g.fillTriangle(sc.x - 4, cy, sc.x - 28 * SPR, cy - 12 * SPR + flap, sc.x - 18 * SPR, cy + 8 * SPR);
          this.g.fillTriangle(sc.x + 4, cy, sc.x + 28 * SPR, cy - 12 * SPR + flap, sc.x + 18 * SPR, cy + 8 * SPR);
          this.g.lineStyle(1.8, tc, 0.95);
          this.g.strokeTriangle(sc.x - 4, cy, sc.x - 28 * SPR, cy - 12 * SPR + flap, sc.x - 18 * SPR, cy + 8 * SPR);
          this.g.strokeTriangle(sc.x + 4, cy, sc.x + 28 * SPR, cy - 12 * SPR + flap, sc.x + 18 * SPR, cy + 8 * SPR);
        }
        this.g.lineStyle(2, tc, 0.9);
        strokeGround(this.g, wx, wy, 34);
        badgeTxt = `${genderSym} ${tier.tier} Tự Đấu Khải · "${st.armorTitle}"`;
        badgeCol = tier.col;
        badgeOffsetY = 44 * SPR;
      } else if (st.halfFistReady) {
        this.g.lineStyle(1.8, 0xc9a6ff, 0.9).strokeCircle(sc.x + 6, sc.y - 12 * SPR, 7);
        badgeTxt = `${genderSym} Đấu Khải · Bán Khải Quyền Sẵn!`;
      }
    } else if (st.path === "co_giap") {
      const mt = MECHA_TIERS[st.mechaTier];
      const mc = hexNum(mt.col);
      if (st.mechaActive) {
        const cx = sc.x, cy = sc.y - 26 * SPR;
        this.g.lineStyle(2.2, mc, 0.9);
        strokeGround(this.g, wx, wy, 42);
        const hullPct = st.mechaHullMax > 0 ? Math.max(0, Math.min(1, st.mechaHull / st.mechaHullMax)) : 0;
        const bw = 42 * SPR;
        const barY = meVis?.rigV2?.inMecha ? sc.y - 45 * SPR : cy - 30 * SPR;
        this.g.fillStyle(0x090d16, 0.88).fillRect(cx - bw / 2, barY, bw, 5);
        this.g.fillStyle(mc, 0.98).fillRect(cx - bw / 2 + 1, barY + 1, (bw - 2) * hullPct, 3);
        badgeTxt = `${mt.name} · HULL ${st.mechaHull}/${st.mechaHullMax}`;
        badgeCol = mt.col;
        badgeOffsetY = meVis?.rigV2?.inMecha ? 52 * SPR : 62 * SPR;
      } else if (st.ejectInvT > 0) {
        this.g.lineStyle(2, 0x7ef0ff, 0.95).strokeCircle(sc.x, sc.y - 12 * SPR, 16);
        badgeTxt = `${genderSym} Phi Công · MIỄN THƯƠNG EJECT`;
        badgeCol = "#7ef0ff";
      } else {
        badgeTxt = `${genderSym} Phi Công · Lõi ${st.res}% (R gọi Cơ Giáp)`;
      }
    } else if (st.path === "ta_hon") {
      if (st.evilHidden) {
        this.g.lineStyle(1.2, 0x8fd0ff, 0.65);
        strokeGround(this.g, wx, wy, 20);
        badgeTxt = `${genderSym} [Ẩn Tà Khí · Ngụy Trang Chính Đạo]`;
        badgeCol = "#8fd0ff";
      } else {
        this.g.lineStyle(st.berserk ? 2.4 : 1.4, 0xe83b5a, st.berserk ? 0.95 : 0.65);
        strokeGround(this.g, wx, wy, st.berserk ? 36 + Math.sin(now * 9) * 3 : 24);
        const wisps = Math.min(6, st.evilStacks);
        for (let i = 0; i < wisps; i++) {
          const ang = now * 2.5 + (i * Math.PI * 2) / Math.max(1, wisps);
          this.g.fillStyle(0xff4066, 0.9).fillCircle(sc.x + Math.cos(ang) * 16, sc.y - 14 * SPR + Math.sin(ang) * 7, 2.3);
        }
        badgeTxt = st.wanted
          ? `[TRUY NÃ · TÀ HỒN] ${st.berserk ? "MA HÓA!" : `Oán ${st.evilStacks}/10`}`
          : `${genderSym} Tà Hồn · Oán Niệm ${st.evilStacks}/10`;
        badgeCol = st.wanted ? "#ff4f79" : "#ff90a8";
      }
    } else if (st.path === "the_tu") {
      if (st.parryT > 0) {
        this.g.fillStyle(0xffd147, 0.2).fillCircle(sc.x, sc.y - 14 * SPR, 19);
        this.g.lineStyle(2.5, 0xfff0a0, 1).strokeCircle(sc.x, sc.y - 14 * SPR, 19 + Math.sin(now * 16) * 1.5);
        badgeTxt = `${genderSym} KIM CANG PHẢN CHẤN (${st.parryT}s)!`;
        badgeCol = "#fff0a0";
      } else if (st.ultT > 0) {
        this.g.lineStyle(2.4, 0xffd147, 0.95);
        strokeGround(this.g, wx, wy, 38 + Math.sin(now * 8) * 3);
        this.g.lineStyle(1.5, 0xff9b42, 0.8).strokeCircle(sc.x, sc.y - 16 * SPR, 22);
        badgeTxt = `${genderSym} LONG THẦN BIẾN · Phong Ấn ${st.seals}/18`;
        badgeCol = "#ffd147";
        badgeOffsetY = 42 * SPR;
      } else {
        badgeTxt = `${genderSym} Thể Tu · Phong Ấn ${st.seals}/18`;
      }
    }

    this.g.lineStyle(1, pathCol, 0.35);
    strokeGround(this.g, wx, wy, 17);
    this.badge.setPosition(sc.x, sc.y - badgeOffsetY).setText(badgeTxt).setColor(badgeCol).setVisible(true);
  }

  destroy() {
    window.clearTimeout(this.hitstopTimer);
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.onUpdate);
    this.g.destroy();
    this.rimG.destroy();
    this.badge.destroy();
    this.spiritText.destroy();
    this.turretText.destroy();
  }
}
