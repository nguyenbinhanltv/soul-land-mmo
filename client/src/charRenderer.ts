// Bộ hiển thị Nhân Vật Chính Mới v2 (`CustomRigV2`, docs/art/nhan-vat-v2.md):
// Tách hoàn toàn khỏi nhân vật open-source LPC cũ. Hỗ trợ đủ 12 bộ Phương án B (128×128)
// và 4 bậc Cơ Giáp Khổng Lồ (160×160, Hoàng → Tử → Hắc → Hồng) ở 60 FPS.
import Phaser from "phaser";
import type { CultivationPathId, GenderId } from "../../shared/sandboxPaths.ts";
import { SPR } from "./iso.ts";
import { hasCharV2Spec, hasDauKhaiV2Spec, hasMechaV2Spec, wantCharV2, wantDauKhaiV2, wantMechaV2 } from "./vohonLazy.ts";

export type CharV2Anim = "idle" | "walk" | "run" | "attack" | "cast" | "hurt" | "ult" | "dash" | "parry" | "fly";
export type MechaV2Anim = "idle" | "walk" | "attack" | "ult" | "eject";
export type DkV2Anim = "idle" | "fly" | "attack" | "ult";
export type DkTierNum = 1 | 2 | 3 | 4;
export type MechaTierKey = "hoang" | "tu" | "hac" | "hong";
export type IsoDir5 = "s" | "se" | "e" | "ne" | "n";
export type IsoDir8 = IsoDir5 | "sw" | "w" | "nw";

export const CHAR_V2_DIRS5: readonly IsoDir5[] = ["s", "se", "e", "ne", "n"];
export const MECHA_TIER_KEYS: readonly MechaTierKey[] = ["hoang", "tu", "hac", "hong"];
/** Hệ số hiển thị khung 128×128 (thân cao 102px): 0.5 trong không gian camera → 51px nội bộ, khớp 1:1 sắc nét ở 720p (zoom 2). */
export const CHAR_V2_DISPLAY_SCALE = 0.5;
/** Cơ Giáp Khổng Lồ 160×160 (thân cao 132px): 0.625 → ~82px nội bộ (cao gấp ~1.6× nhân vật thường, uy dũng rõ rệt). */
export const MECHA_V2_DISPLAY_SCALE = 0.625;

export const CHAR_V2_ANIMS: Record<CharV2Anim, { frames: number; fps: number; loop: boolean }> = {
  idle: { frames: 4, fps: 6, loop: true },
  walk: { frames: 6, fps: 10, loop: true },
  run: { frames: 6, fps: 14, loop: true },
  attack: { frames: 6, fps: 14, loop: false },
  cast: { frames: 6, fps: 12, loop: false },
  hurt: { frames: 3, fps: 12, loop: false },
  ult: { frames: 8, fps: 14, loop: false },
  // Tư thế mở rộng (G3) dùng lại tờ gốc: dash → run, parry → cast, fly → idle
  dash: { frames: 6, fps: 18, loop: true },
  parry: { frames: 6, fps: 12, loop: false },
  fly: { frames: 4, fps: 6, loop: true },
};

export const MECHA_V2_ANIMS: Record<MechaV2Anim, { frames: number; fps: number; loop: boolean }> = {
  idle: { frames: 4, fps: 6, loop: true },
  walk: { frames: 6, fps: 9, loop: true },
  attack: { frames: 6, fps: 12, loop: false },
  ult: { frames: 8, fps: 12, loop: false },
  eject: { frames: 5, fps: 12, loop: false },
};

export const DK_V2_ANIMS: Record<DkV2Anim, { frames: number; fps: number; loop: boolean }> = {
  idle: { frames: 4, fps: 6, loop: true },
  fly: { frames: 6, fps: 10, loop: true },
  attack: { frames: 6, fps: 14, loop: false },
  ult: { frames: 8, fps: 14, loop: false },
};

export const CHAR_V2_SPEC = {
  base: { size: 128, anchorX: 64, anchorY: 114 },
  dauKhai: { size: 128, anchorX: 64, anchorY: 114 },
  mecha: { size: 160, anchorX: 80, anchorY: 144 },
} as const;

export function charV2TexKey(path: CultivationPathId, gender: GenderId, anim: CharV2Anim): string {
  const base = anim === "dash" ? "run" : anim === "parry" ? "cast" : anim === "fly" ? "idle" : anim;
  return `char_${path}_${gender === "female" ? "f" : "m"}_${base}`;
}

export function dauKhaiTexKey(tier: DkTierNum, anim: DkV2Anim): string {
  return `dk_${tier}_${anim}`;
}

export function mechaTexKey(tier: MechaTierKey, anim: MechaV2Anim): string {
  return `mecha_${tier}_${anim}`;
}

/** Ánh xạ 8 hướng sang 5 hàng vật lý (0..4) + cờ lật ngang cho các hướng Tây. */
export function resolveDir5(dir: IsoDir8): { row: number; dir5: IsoDir5; flipX: boolean } {
  if (dir === "sw") return { row: 1, dir5: "se", flipX: true };
  if (dir === "w") return { row: 2, dir5: "e", flipX: true };
  if (dir === "nw") return { row: 3, dir5: "ne", flipX: true };
  const idx = CHAR_V2_DIRS5.indexOf(dir);
  return { row: idx >= 0 ? idx : 0, dir5: idx >= 0 ? dir : "s", flipX: false };
}

/** Kiểm tra xem bộ sprite nhân vật độc quyền v2 của (path, gender) đã có trong Phaser hoặc manifest (tải lười) chưa. */
export function hasCustomRigV2(scene: Phaser.Scene, path: CultivationPathId, gender: GenderId): boolean {
  return scene.textures.exists(charV2TexKey(path, gender, "idle")) || hasCharV2Spec(path, gender);
}

/** Kiểm tra xem bộ sprite Cơ Giáp Khổng Lồ 160×160 của bậc `tier` đã có trong Phaser hoặc manifest chưa. */
export function hasMechaRigV2(scene: Phaser.Scene, tier: MechaTierKey): boolean {
  return scene.textures.exists(mechaTexKey(tier, "idle")) || hasMechaV2Spec(tier);
}

/** Kiểm tra xem bộ Biến hình Toàn Thân Đấu Khải `dk_<1..4>` đã có trong Phaser hoặc manifest chưa. */
export function hasDauKhaiRigV2(scene: Phaser.Scene, tier: DkTierNum): boolean {
  return scene.textures.exists(dauKhaiTexKey(tier, "idle")) || hasDauKhaiV2Spec(tier);
}

function ensureSheetAnim(
  scene: Phaser.Scene,
  texKey: string,
  spec: { frames: number; fps: number; loop: boolean },
  dir5: IsoDir5,
  row: number,
): string | null {
  if (!scene.textures.exists(texKey)) return null;
  const animKey = `${texKey}_${dir5}`;
  if (scene.anims.exists(animKey)) return animKey;
  const tex = scene.textures.get(texKey);
  const total = Math.max(1, tex.frameTotal - 1);
  const cols = Math.max(1, Math.min(spec.frames, Math.floor(total / 5) || spec.frames));
  const start = Math.min(total - 1, row * cols);
  const end = Math.min(total - 1, start + cols - 1);
  scene.anims.create({
    key: animKey,
    frames: scene.anims.generateFrameNumbers(texKey, { start, end }),
    frameRate: spec.fps,
    repeat: spec.loop ? -1 : 0,
  });
  return animKey;
}

export function ensureCharV2Anim(
  scene: Phaser.Scene,
  texKey: string,
  anim: CharV2Anim,
  dir5: IsoDir5,
  row: number,
): string | null {
  const base = (anim === "dash" ? "run" : anim === "parry" ? "cast" : anim === "fly" ? "idle" : anim) as keyof typeof CHAR_V2_ANIMS;
  return ensureSheetAnim(scene, texKey, CHAR_V2_ANIMS[base], dir5, row);
}

function toMechaAnim(anim: CharV2Anim): MechaV2Anim {
  if (anim === "walk" || anim === "run" || anim === "dash") return "walk";
  if (anim === "attack") return "attack";
  if (anim === "cast" || anim === "ult" || anim === "parry") return "ult";
  return "idle";
}

function toDkAnim(anim: CharV2Anim): DkV2Anim {
  if (anim === "attack") return "attack";
  if (anim === "ult" || anim === "cast") return "ult";
  return "fly";
}

/**
 * Bộ quản lý hiển thị một nhân vật theo chuẩn CustomRigV2 (Phương án B 128×128, Toàn Thân Đấu Khải 1→4 Tự & Cơ Giáp Khổng Lồ 160×160).
 * Trả `active = true` khi có sprite v2 thật; tự động ẩn thân LPC cũ ở GameScene.
 */
export class CustomRigV2 {
  readonly sprite: Phaser.GameObjects.Sprite;
  private path: CultivationPathId = "hon_su";
  private gender: GenderId = "male";
  private mechaTier: MechaTierKey | null = null;
  private dauKhaiTier: DkTierNum | null = null;
  private anim: CharV2Anim = "idle";
  private dir: IsoDir8 = "s";
  private _active = false;
  private _loaded = false;
  private _inMecha = false;
  private _inDauKhai = false;

  constructor(private scene: Phaser.Scene, parent?: Phaser.GameObjects.Container) {
    this.sprite = scene.add.sprite(0, 0, "__DEFAULT")
      .setOrigin(
        CHAR_V2_SPEC.base.anchorX / CHAR_V2_SPEC.base.size,
        CHAR_V2_SPEC.base.anchorY / CHAR_V2_SPEC.base.size,
      )
      .setScale(CHAR_V2_DISPLAY_SCALE / SPR)
      .setVisible(false);
    if (parent) parent.add(this.sprite);
  }

  get active(): boolean { return this._active; }
  get inMecha(): boolean { return this._inMecha; }
  get inDauKhai(): boolean { return this._inDauKhai; }

  configure(
    path: CultivationPathId,
    gender: GenderId,
    mechaTier: MechaTierKey | null = null,
    dauKhaiTier: DkTierNum | null = null,
  ) {
    if (
      this.path === path
      && this.gender === gender
      && this.mechaTier === mechaTier
      && this.dauKhaiTier === dauKhaiTier
      && this._loaded
    ) return;
    this.path = path;
    this.gender = gender;
    this.mechaTier = mechaTier;
    this.dauKhaiTier = dauKhaiTier;
    this.sync();
  }

  play(anim: CharV2Anim, dir: IsoDir8, restart = false) {
    if (!restart && this.anim === anim && this.dir === dir && this._loaded) return;
    this.anim = anim;
    this.dir = dir;
    this.sync(restart);
  }

  private sync(restart = false) {
    const { row, dir5, flipX } = resolveDir5(this.dir);

    // 1. Ưu tiên Cơ Giáp Khổng Lồ 160×160
    if (this.mechaTier && hasMechaRigV2(this.scene, this.mechaTier)) {
      const mst = wantMechaV2(this.scene, this.mechaTier);
      if (mst === "ready") {
        const ma = toMechaAnim(this.anim);
        const texKey = mechaTexKey(this.mechaTier, ma);
        const fallbackKey = mechaTexKey(this.mechaTier, "idle");
        const useKey = this.scene.textures.exists(texKey) ? texKey : fallbackKey;
        const spec = MECHA_V2_ANIMS[useKey === texKey ? ma : "idle"];
        const animKey = ensureSheetAnim(this.scene, useKey, spec, dir5, row);
        this._active = true;
        this._loaded = useKey === texKey;
        this._inMecha = true;
        this._inDauKhai = false;
        this.sprite
          .setOrigin(CHAR_V2_SPEC.mecha.anchorX / CHAR_V2_SPEC.mecha.size, CHAR_V2_SPEC.mecha.anchorY / CHAR_V2_SPEC.mecha.size)
          .setScale(MECHA_V2_DISPLAY_SCALE / SPR)
          .setAngle(0)
          .setVisible(true)
          .setFlipX(flipX);
        if (animKey && (restart || this.sprite.anims.currentAnim?.key !== animKey)) {
          this.sprite.play(animKey, !restart);
        }
        return;
      }
      this._active = true;
      this._loaded = false;
      this._inMecha = true;
      this._inDauKhai = false;
      return;
    }

    this._inMecha = false;

    // 2. Biến hình Toàn Thân Đấu Khải 1→4 Tự (128×128, cánh quang năng bay lơ lửng thật)
    if (this.dauKhaiTier && hasDauKhaiRigV2(this.scene, this.dauKhaiTier)) {
      const dst = wantDauKhaiV2(this.scene, this.dauKhaiTier);
      if (dst === "ready") {
        const da = toDkAnim(this.anim);
        const texKey = dauKhaiTexKey(this.dauKhaiTier, da);
        const fallbackKey = dauKhaiTexKey(this.dauKhaiTier, "idle");
        const useKey = this.scene.textures.exists(texKey) ? texKey : fallbackKey;
        const spec = DK_V2_ANIMS[useKey === texKey ? da : "idle"];
        const animKey = ensureSheetAnim(this.scene, useKey, spec, dir5, row);
        this._active = true;
        this._loaded = useKey === texKey;
        this._inDauKhai = true;
        const baseSc = (CHAR_V2_DISPLAY_SCALE * 1.06) / SPR;
        this.sprite
          .setOrigin(CHAR_V2_SPEC.dauKhai.anchorX / CHAR_V2_SPEC.dauKhai.size, CHAR_V2_SPEC.dauKhai.anchorY / CHAR_V2_SPEC.dauKhai.size)
          .setScale(this.anim === "dash" ? baseSc * 1.08 : baseSc, this.anim === "dash" ? baseSc * 0.94 : baseSc)
          .setAngle(this.anim === "dash" ? (flipX ? -8 : 8) : 0)
          .setVisible(true)
          .setFlipX(flipX);
        if (animKey && (restart || this.sprite.anims.currentAnim?.key !== animKey)) {
          this.sprite.play(animKey, !restart);
        }
        return;
      }
      this._active = true;
      this._loaded = false;
      this._inDauKhai = true;
      return;
    }

    this._inDauKhai = false;
    const cst = wantCharV2(this.scene, this.path, this.gender);
    if (cst !== "ready") {
      this._active = cst === "wait";
      this._loaded = false;
      this.sprite.setVisible(false);
      return;
    }
    const texKey = charV2TexKey(this.path, this.gender, this.anim);
    const fallbackKey = charV2TexKey(this.path, this.gender, "idle");
    const useKey = this.scene.textures.exists(texKey)
      ? texKey
      : this.scene.textures.exists(fallbackKey)
        ? fallbackKey
        : null;
    if (!useKey) {
      this._active = false;
      this._loaded = false;
      this.sprite.setVisible(false);
      return;
    }
    const animKey = ensureCharV2Anim(this.scene, useKey, useKey === texKey ? this.anim : "idle", dir5, row);
    this._active = true;
    this._loaded = useKey === texKey;
    const sc = CHAR_V2_DISPLAY_SCALE / SPR;
    // G3 Pose Dynamics: nghiêng người & kéo tốc khi Dash; hạ trọng tâm thủ vững khi Parry
    const sx = this.anim === "dash" ? sc * 1.09 : this.anim === "parry" ? sc * 1.05 : sc;
    const sy = this.anim === "dash" ? sc * 0.93 : this.anim === "parry" ? sc * 0.95 : sc;
    const ang = this.anim === "dash" ? (flipX ? -9 : 9) : 0;
    this.sprite
      .setOrigin(CHAR_V2_SPEC.base.anchorX / CHAR_V2_SPEC.base.size, CHAR_V2_SPEC.base.anchorY / CHAR_V2_SPEC.base.size)
      .setScale(sx, sy)
      .setAngle(ang)
      .setVisible(true)
      .setFlipX(flipX);
    if (animKey && (restart || this.sprite.anims.currentAnim?.key !== animKey)) {
      this.sprite.play(animKey, !restart);
    }
  }

  destroy() {
    this.sprite.destroy();
  }
}
