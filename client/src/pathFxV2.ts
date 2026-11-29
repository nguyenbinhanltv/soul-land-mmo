// Lớp 3-Layer VFX + Combat Feel v2 + Âm thanh 3 lớp Web Audio cho 6 Con Đường v2 trên MapRoom chính.
// Nạp động cùng `PathHudV2` khi vào phòng thật, không làm nặng bundle tải đầu.
import Phaser from "phaser";
import { worldToScreen, strokeGround } from "./iso.ts";
import { hitstopOn, shakeK } from "./combatFx.ts";
import { combatAudio } from "./sandbox/combatAudio.ts";
import type { GameScene } from "./scenes/GameScene.ts";

interface BeamFx { x0: number; y0: number; x1: number; y1: number; col: number; w: number; t: number; maxT: number }
interface RingFx { x: number; y: number; r0: number; r1: number; col: number; t: number; maxT: number }
interface SlashFx { x: number; y: number; ang: number; rad: number; arc: number; col: number; t: number; maxT: number; step: number }
interface AfterFx { x: number; y: number; col: number; t: number; maxT: number }
interface SparkFx { x: number; y: number; vx: number; vy: number; col: number; sz: number; t: number; maxT: number }
interface MissileFx { x0: number; y0: number; cx: number; cy: number; x1: number; y1: number; col: number; t: number; maxT: number }

const SHAKE_AMP = [0, 0.002, 0.0044, 0.0078] as const;
const SHAKE_MS = [0, 90, 155, 230] as const;

function hexNum(c: string, def = 0x5ec8ff): number {
  const n = Number.parseInt(c.replace("#", ""), 16);
  return Number.isFinite(n) ? n : def;
}

export class PathFxV2 {
  private g: Phaser.GameObjects.Graphics;
  private rimG: Phaser.GameObjects.Graphics;
  private beams: BeamFx[] = [];
  private rings: RingFx[] = [];
  private slashes: SlashFx[] = [];
  private afters: AfterFx[] = [];
  private sparks: SparkFx[] = [];
  private missiles: MissileFx[] = [];
  private rimFlash = { col: 0xffd147, t: 0, maxT: 0 };
  private hitstopTimer = 0;
  private onUpdate: (_t: number, dtMs: number) => void;

  constructor(private scene: GameScene) {
    this.g = scene.add.graphics().setDepth(99955);
    this.rimG = scene.add.graphics().setScrollFactor(0).setDepth(99997);
    this.onUpdate = (_t, dtMs) => this.update(Math.min(0.1, dtMs / 1000));
    scene.events.on(Phaser.Scenes.Events.UPDATE, this.onUpdate);
  }

  private applyFeel(isSelf: boolean, hitstopMs: number, shakeTier: number, sfx?: string, comboStep = 1, dx = 0, dy = 0) {
    if (!isSelf) return;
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
      this.scene.anims.globalTimeScale = 0.09;
      this.scene.tweens.timeScale = 0.09;
      this.hitstopTimer = window.setTimeout(() => {
        if (!this.scene.sys?.isActive()) return;
        this.scene.anims.globalTimeScale = base;
        this.scene.tweens.timeScale = base;
      }, Math.min(120, hitstopMs));
    }
  }

  private spawnSparks(wx: number, wy: number, col: number, count: number, speed = 60) {
    const sc = worldToScreen(wx, wy);
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.5;
      const spd = speed * (0.45 + Math.random() * 0.8);
      this.sparks.push({
        x: sc.x, y: sc.y - 10,
        vx: Math.cos(a) * spd, vy: Math.sin(a) * spd * 0.65 - 22,
        col, sz: 1.5 + Math.random() * 1.8, t: 0, maxT: 0.26 + Math.random() * 0.22,
      });
    }
    if (this.sparks.length > 140) this.sparks.splice(0, this.sparks.length - 140);
  }

  private floatText(wx: number, wy: number, text: string, color: string, size = 8.5) {
    const s = worldToScreen(wx, wy);
    const t = this.scene.add.text(s.x, s.y, text, {
      fontFamily: "Be Vietnam Pro, ui-sans-serif, system-ui, sans-serif",
      fontSize: `${size}px`, fontStyle: "800", color,
      stroke: "#000000", strokeThickness: 3, resolution: 4,
    }).setOrigin(0.5, 1).setDepth(99995);
    this.scene.tweens.add({ targets: t, y: s.y - 26, alpha: 0, duration: 1050, ease: "Cubic.Out", onComplete: () => t.destroy() });
  }

  onFx(m: Record<string, unknown>) {
    const kind = typeof m.kind === "string" ? m.kind : "";
    const isSelf = !m.id || m.id === this.scene.me;
    const colHex = typeof m.col === "string" ? m.col : "#5ec8ff";
    const col = hexNum(colHex);
    const sfx = typeof m.sfx === "string" ? m.sfx : undefined;
    const hitstopMs = Number(m.hitstopMs) || 0;
    const shakeTier = Number(m.shakeTier) || 0;

    if (isSelf) {
      if (m.skillKind === "dash") this.scene.triggerSelfV2Anim("dash");
      else if (m.skillKind === "parry" || kind === "parry" || kind === "perfectParry") this.scene.triggerSelfV2Anim("parry");
      else if (m.anim === "ult" || kind === "ult" || kind === "eject") this.scene.triggerSelfV2Anim("ult");
      else if (m.anim === "attack" || kind === "combo") this.scene.triggerSelfV2Anim("attack");
      else if (kind === "skill") this.scene.triggerSelfV2Anim("cast");
    }

    if (kind === "combo" && typeof m.x0 === "number" && typeof m.y0 === "number") {
      const x1 = Number(m.x1) || m.x0 + 48, y1 = Number(m.y1) || m.y0;
      const step = Number(m.step) || 1;
      this.slashes.push({
        x: m.x0, y: m.y0, ang: Math.atan2(y1 - m.y0, x1 - m.x0),
        rad: Math.min(68, Math.max(28, (Number(m.range) || 72) * 0.52)),
        arc: ((Number(m.arcDeg) || 110) * Math.PI) / 180,
        col, t: 0, maxT: step === 3 ? 0.32 : 0.22, step,
      });
      if (step === 3) this.rings.push({ x: x1, y: y1, r0: 8, r1: 64, col, t: 0, maxT: 0.34 });
      this.spawnSparks(x1, y1, col, step === 3 ? 12 : 6, step === 3 ? 80 : 48);
      this.applyFeel(isSelf, hitstopMs, shakeTier, sfx, step, x1 - m.x0, y1 - m.y0);
    } else if (kind === "skill" && typeof m.x0 === "number" && typeof m.y0 === "number") {
      const x0 = m.x0, y0 = m.y0, x1 = Number(m.x1) || x0, y1 = Number(m.y1) || y0;
      const skKind = typeof m.skillKind === "string" ? m.skillKind : "aoe";
      const rad = Math.max(40, Number(m.radius) || 80);
      if (m.afterimage) {
        for (let i = 0; i < 4; i++) {
          const f = i / 4;
          this.afters.push({ x: x0 + (x1 - x0) * f, y: y0 + (y1 - y0) * f, col, t: i * 0.04, maxT: 0.4 });
        }
      }
      if (skKind === "beam") {
        this.beams.push({ x0, y0, x1, y1, col, w: 9, t: 0, maxT: 0.42 });
      } else if (skKind === "missile") {
        for (let i = 0; i < 4; i++) {
          const side = i % 2 === 0 ? -1 : 1;
          this.missiles.push({
            x0, y0,
            cx: (x0 + x1) * 0.5 + side * (26 + i * 9),
            cy: (y0 + y1) * 0.5 - 34 - i * 7,
            x1: x1 + (Math.random() - 0.5) * 24,
            y1: y1 + (Math.random() - 0.5) * 16,
            col, t: -i * 0.04, maxT: 0.32,
          });
        }
        this.rings.push({ x: x1, y: y1, r0: 10, r1: rad, col, t: 0, maxT: 0.42 });
      } else if (skKind === "pull") {
        this.rings.push({ x: x0, y: y0, r0: rad, r1: 12, col, t: 0, maxT: 0.4 });
      } else {
        this.rings.push({ x: x1, y: y1, r0: 10, r1: rad, col, t: 0, maxT: 0.4 });
      }
      this.spawnSparks(x1, y1, col, 14, 78);
      this.applyFeel(isSelf, hitstopMs, shakeTier, sfx, 2, x1 - x0, y1 - y0);
    } else if (kind === "reaction" && typeof m.x === "number" && typeof m.y === "number") {
      const r = Number(m.r) || 96;
      this.rings.push({ x: m.x, y: m.y, r0: 10, r1: r, col, t: 0, maxT: 0.48 });
      this.spawnSparks(m.x, m.y, col, 20, 105);
      this.floatText(m.x, m.y - 36, `★ ${String(m.name ?? "PHẢN ỨNG").toUpperCase()} +${m.dmg ?? 0}!`, colHex, 9);
      if (isSelf) this.rimFlash = { col, t: 0, maxT: 0.22 };
      this.applyFeel(isSelf, hitstopMs || 60, shakeTier || 2, sfx || "reaction_boom", 3);
    } else if ((kind === "parry" || kind === "perfectParry") && typeof m.x === "number" && typeof m.y === "number") {
      const perfect = kind === "perfectParry" || !!m.perfect;
      this.rings.push({ x: m.x, y: m.y, r0: 12, r1: perfect ? 132 : 102, col: 0xffd147, t: 0, maxT: 0.48 });
      this.spawnSparks(m.x, m.y, 0xffe885, perfect ? 24 : 14, 110);
      this.floatText(m.x, m.y - 38, perfect ? `★ HOÀN MỸ PHẢN CHẤN +${m.dmg ?? 0}` : `PHẢN CHẤN +${m.dmg ?? 0}`, "#ffe885", perfect ? 10 : 9);
      if (isSelf) this.rimFlash = { col: 0xffd859, t: 0, maxT: perfect ? 0.32 : 0.18 };
      this.applyFeel(isSelf, perfect ? 100 : 50, perfect ? 3 : 2, perfect ? "perfect_parry" : "cue_parry", 3);
    } else if ((kind === "ult" || kind === "eject") && typeof m.x === "number" && typeof m.y === "number") {
      this.rings.push({ x: m.x, y: m.y, r0: 14, r1: kind === "eject" ? 148 : 124, col, t: 0, maxT: 0.62 });
      this.spawnSparks(m.x, m.y, col, 24, 115);
      if (typeof m.label === "string") this.floatText(m.x, m.y - 36, m.label, colHex, 9);
      else if (kind === "eject") this.floatText(m.x, m.y - 38, `THOÁT HIỂM EJECT +${m.dmg ?? 0}!`, "#ff6b8b", 9.5);
      if (isSelf) this.rimFlash = { col, t: 0, maxT: 0.28 };
      this.applyFeel(isSelf, hitstopMs || 70, shakeTier || 3, sfx || (kind === "eject" ? "ult_eject" : "ult_stomp"), 3);
    }
  }

  private update(dt: number) {
    this.g.clear();
    this.rimG.clear();
    if (this.rimFlash.maxT > 0) {
      this.rimFlash.t += dt;
      if (this.rimFlash.t >= this.rimFlash.maxT) this.rimFlash.maxT = 0;
      else {
        const a = (1 - this.rimFlash.t / this.rimFlash.maxT) * 0.24;
        this.rimG.lineStyle(16, this.rimFlash.col, a).strokeRect(0, 0, this.scene.scale.width, this.scene.scale.height);
      }
    }
    for (let i = this.afters.length - 1; i >= 0; i--) {
      const af = this.afters[i]; af.t += dt;
      if (af.t >= af.maxT) { this.afters.splice(i, 1); continue; }
      const a = (1 - af.t / af.maxT) * 0.48, sc = worldToScreen(af.x, af.y);
      this.g.fillStyle(af.col, a).fillEllipse(sc.x, sc.y - 16, 12, 24);
    }
    for (let i = this.slashes.length - 1; i >= 0; i--) {
      const sl = this.slashes[i]; sl.t += dt;
      if (sl.t >= sl.maxT) { this.slashes.splice(i, 1); continue; }
      const k = sl.t / sl.maxT, a = 1 - k, sc = worldToScreen(sl.x, sl.y);
      const r = sl.rad * (0.75 + k * 0.4), a0 = sl.ang - sl.arc * 0.5, a1 = sl.ang + sl.arc * 0.5;
      this.g.lineStyle(sl.step === 3 ? 5.5 * a + 1 : 3.2 * a + 1, sl.col, a * 0.85);
      this.g.beginPath(); this.g.arc(sc.x, sc.y - 12, r, a0, a1, false); this.g.strokePath();
    }
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const ms = this.missiles[i]; ms.t += dt;
      if (ms.t < 0) continue;
      if (ms.t >= ms.maxT) { this.missiles.splice(i, 1); continue; }
      const u = ms.t / ms.maxT, u0 = Math.max(0, u - 0.18);
      const pt = (s: number) => {
        const inv = 1 - s;
        return worldToScreen(inv * inv * ms.x0 + 2 * inv * s * ms.cx + s * s * ms.x1, inv * inv * ms.y0 + 2 * inv * s * ms.cy + s * s * ms.y1);
      };
      const p0 = pt(u0), p1 = pt(u);
      this.g.lineStyle(2.8, ms.col, 0.88).lineBetween(p0.x, p0.y - 10, p1.x, p1.y - 10);
      this.g.fillStyle(0xffffff, 0.95).fillCircle(p1.x, p1.y - 10, 2.3);
    }
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i]; b.t += dt;
      if (b.t >= b.maxT) { this.beams.splice(i, 1); continue; }
      const a = 1 - b.t / b.maxT, p0 = worldToScreen(b.x0, b.y0), p1 = worldToScreen(b.x1, b.y1);
      this.g.lineStyle(b.w * a + 2, b.col, a * 0.45).lineBetween(p0.x, p0.y - 8, p1.x, p1.y - 8);
      this.g.lineStyle(Math.max(1.4, b.w * 0.42 * a), 0xffffff, a).lineBetween(p0.x, p0.y - 8, p1.x, p1.y - 8);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.t += dt;
      if (r.t >= r.maxT) { this.rings.splice(i, 1); continue; }
      const k = r.t / r.maxT;
      this.g.lineStyle(2.8 * (1 - k) + 0.5, r.col, (1 - k) * 0.9);
      strokeGround(this.g, r.x, r.y, r.r0 + (r.r1 - r.r0) * k);
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i]; sp.t += dt;
      if (sp.t >= sp.maxT) { this.sparks.splice(i, 1); continue; }
      sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.vy += 115 * dt;
      this.g.fillStyle(sp.col, 1 - sp.t / sp.maxT).fillRect(sp.x, sp.y, sp.sz, sp.sz);
    }
  }

  destroy() {
    window.clearTimeout(this.hitstopTimer);
    this.scene.events.off(Phaser.Scenes.Events.UPDATE, this.onUpdate);
    this.g.destroy();
    this.rimG.destroy();
  }
}
