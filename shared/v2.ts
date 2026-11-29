// Kiểu dữ liệu & hằng số chuẩn cho Kiến trúc v2: Đa Nhân Vật (3 ô/tài khoản), Giới tính Nam/Nữ, 6 Con Đường Tu Luyện.
// Dùng chung cho server (db.ts, index.ts, MapRoom), client (charSelectV2.ts, main.ts, hud) và unit test.
import {
  CULTIVATION_PATHS, isPathId, pathDefOf,
  type BloodlineId, type CultivationPathId, type GenderId,
} from "./sandboxPaths.ts";

export { CULTIVATION_PATHS, isPathId, pathDefOf };
export type { BloodlineId, CultivationPathId, GenderId };

/** Số ô nhân vật tối đa trên mỗi tài khoản (đã chốt ngày 29/11/2026). */
export const MAX_CHAR_SLOTS = 3;
/** Cấp tối đa được phép dùng 1 lần Trùng Tu Chuyển Đạo miễn phí. */
export const REPATH_MAX_LEVEL = 30;

export interface PathDataV2 {
  // Hồn Sư Truyền Thống v2
  mainVohon?: string;
  twinVohon?: string;
  twinUnlocked?: boolean;
  spiritActive?: boolean;
  // Hồn Đạo Sư
  honDaoRank?: number;
  honDaoKit?: number;
  // Đấu Khải Sư
  armorTier?: 1 | 2 | 3 | 4;
  armorTitle?: string;
  // Cơ Giáp Sư
  mechaTier?: 0 | 1 | 2 | 3;
  mechaFrame?: "heavy" | "assault" | "sniper";
  // Tà Hồn Sư
  evilHidden?: boolean;
  infamy?: number;
  // Thể Tu / Huyết Mạch
  bloodline?: BloodlineId;
  seals?: number;
}

export interface PlayerCharSummary {
  id: number;
  accountId: number;
  slot: number;
  name: string;
  gender: GenderId;
  path: CultivationPathId;
  level: number;
  xp: number;
  mapId: string;
  repathUsed: boolean;
  pathData: PathDataV2;
  createdAt: number;
}

export function isGenderId(v: unknown): v is GenderId {
  return v === "male" || v === "female";
}

export function defaultPathData(path: CultivationPathId, mainVohon?: string): PathDataV2 {
  const def = pathDefOf(path);
  if (path === "hon_su") {
    return {
      mainVohon: mainVohon || def.defaultVohon,
      twinVohon: def.twinVohon ?? "hao_thien_chuy",
      twinUnlocked: false,
      spiritActive: false,
    };
  }
  if (path === "hon_dao") return { honDaoRank: 1, honDaoKit: 0 };
  if (path === "dau_khai") return { armorTier: 1, armorTitle: "Long" };
  if (path === "co_giap") return { mechaTier: 0, mechaFrame: "assault" };
  if (path === "ta_hon") return { evilHidden: true, infamy: 0 };
  return { bloodline: "kim_long", seals: 1 };
}

export function parsePathData(path: CultivationPathId, raw: unknown): PathDataV2 {
  const base = defaultPathData(path);
  if (!raw || typeof raw !== "object") return base;
  const o = raw as Record<string, unknown>;
  return {
    ...base,
    ...(typeof o.mainVohon === "string" ? { mainVohon: o.mainVohon } : {}),
    ...(typeof o.twinVohon === "string" ? { twinVohon: o.twinVohon } : {}),
    ...(typeof o.twinUnlocked === "boolean" ? { twinUnlocked: o.twinUnlocked } : {}),
    ...(typeof o.spiritActive === "boolean" ? { spiritActive: o.spiritActive } : {}),
    ...(typeof o.honDaoRank === "number" && Number.isFinite(o.honDaoRank) ? { honDaoRank: Math.max(1, Math.min(9, Math.round(o.honDaoRank))) } : {}),
    ...(typeof o.honDaoKit === "number" && Number.isFinite(o.honDaoKit) ? { honDaoKit: Math.max(0, Math.min(3, Math.round(o.honDaoKit))) } : {}),
    ...(o.armorTier === 1 || o.armorTier === 2 || o.armorTier === 3 || o.armorTier === 4 ? { armorTier: o.armorTier } : {}),
    ...(typeof o.armorTitle === "string" ? { armorTitle: o.armorTitle.slice(0, 24) } : {}),
    ...(o.mechaTier === 0 || o.mechaTier === 1 || o.mechaTier === 2 || o.mechaTier === 3 ? { mechaTier: o.mechaTier } : {}),
    ...(o.mechaFrame === "heavy" || o.mechaFrame === "assault" || o.mechaFrame === "sniper" ? { mechaFrame: o.mechaFrame } : {}),
    ...(typeof o.evilHidden === "boolean" ? { evilHidden: o.evilHidden } : {}),
    ...(typeof o.infamy === "number" && Number.isFinite(o.infamy) ? { infamy: Math.max(0, Math.round(o.infamy)) } : {}),
    ...(o.bloodline === "kim_long" || o.bloodline === "thai_than" || o.bloodline === "ban_the" ? { bloodline: o.bloodline } : {}),
    ...(typeof o.seals === "number" && Number.isFinite(o.seals) ? { seals: Math.max(1, Math.min(18, Math.round(o.seals))) } : {}),
  };
}

// ---------- Nguyên liệu chế tác 6 Con Đường & Bảng rơi theo 11 bản đồ hiện có ----------
export interface PathMaterialDef {
  id: string;
  name: string;
  path: CultivationPathId;
  stack: number;
  desc: string;
  color: string;
}

export const PATH_MATERIALS: readonly PathMaterialDef[] = [
  { id: "mat_hon_linh_cau", name: "Hồn Linh Cầu", path: "hon_su", stack: 999, color: "#5ec8ff", desc: "Lập khế ước thu phục Hồn Thú thành Hồn Linh đồng hành (Lv.30+)." },
  { id: "mat_linh_kien_hd", name: "Linh Kiện Hồn Đạo", path: "hon_dao", stack: 999, color: "#ff9b42", desc: "Chế tạo & nâng cấp Hồn Đạo Khí cấp 1–9 và Định Trang Pháo." },
  { id: "mat_than_kim_dk", name: "Thần Kim Đoán Tạo", path: "dau_khai", stack: 999, color: "#a882ff", desc: "Rèn 11 mảnh Nhất → Tứ Tự Đấu Khải (Thiên/Linh/Hồn/Thần Kim)." },
  { id: "mat_loi_co_giap", name: "Lõi Hạch Tâm Cơ Giáp", path: "co_giap", stack: 999, color: "#ff5c7c", desc: "Lắp ráp & nâng bậc Cơ Giáp Hoàng → Tử → Hắc → Hồng." },
  { id: "mat_tran_hon_dan", name: "Trấn Hồn Đan", path: "ta_hon", stack: 999, color: "#e83b5a", desc: "Áp chế Tâm Ma Bạo Tẩu & giảm nhanh Tà Khí tích tụ." },
  { id: "mat_kinh_giao_huyet", name: "Kình Giao Tinh Huyết", path: "the_tu", stack: 999, color: "#ffd147", desc: "Rèn thể phách cực hạn & phá giải 18 Tầng Phong Ấn Huyết Mạch." },
];

export const MAP_PATH_DROPS: Readonly<Record<string, readonly { mat: string; rate: number }[]>> = {
  thanh_hon_thon: [{ mat: "mat_linh_kien_hd", rate: 0.08 }, { mat: "mat_than_kim_dk", rate: 0.06 }],
  tinh_dau_ngoai_vi: [{ mat: "mat_hon_linh_cau", rate: 0.10 }, { mat: "mat_linh_kien_hd", rate: 0.12 }, { mat: "mat_tran_hon_dan", rate: 0.08 }],
  tinh_dau_noi_dia: [{ mat: "mat_hon_linh_cau", rate: 0.16 }, { mat: "mat_loi_co_giap", rate: 0.12 }, { mat: "mat_tran_hon_dan", rate: 0.12 }],
  lac_nhat_sam_lam: [{ mat: "mat_than_kim_dk", rate: 0.18 }, { mat: "mat_kinh_giao_huyet", rate: 0.10 }],
  cuc_bac_chi_dia: [{ mat: "mat_linh_kien_hd", rate: 0.20 }, { mat: "mat_loi_co_giap", rate: 0.18 }],
  hai_than_dao: [{ mat: "mat_kinh_giao_huyet", rate: 0.24 }, { mat: "mat_than_kim_dk", rate: 0.20 }, { mat: "mat_loi_co_giap", rate: 0.20 }],
  loi_tinh_dau: [{ mat: "mat_than_kim_dk", rate: 0.50 }, { mat: "mat_loi_co_giap", rate: 0.50 }, { mat: "mat_hon_linh_cau", rate: 0.45 }],
  luyen_hon_canh: [{ mat: "mat_linh_kien_hd", rate: 0.30 }, { mat: "mat_than_kim_dk", rate: 0.30 }, { mat: "mat_kinh_giao_huyet", rate: 0.25 }],
};

export function pathMaterialsForMap(mapId: string): readonly { mat: string; rate: number }[] {
  return MAP_PATH_DROPS[mapId] ?? [];
}

/** Chính sách Tự Săn an toàn thuần túy (dễ unit test): quyết định chiêu tự động cho từng Đạo khi bật Auto 1. */
export function decidePathAutoAction(input: {
  path: CultivationPathId;
  level: number;
  res: number;
  hpPct: number;
  inCombat: boolean;
  spiritActive: boolean;
  mechaActive: boolean;
  overheat: boolean;
  actCd: readonly [number, number, number];
  ultCd: number;
}): { kind: "act"; slot: 1 | 2 | 3 } | { kind: "ult" } | null {
  const { path, level, res, hpPct, inCombat, spiritActive, mechaActive, overheat, actCd, ultCd } = input;
  if (path === "ta_hon") {
    // Luôn ưu tiên Trấn Tâm xả Tà Khí ở 72% để tuyệt đối không tự chết Tâm Ma khi treo Auto!
    if (res >= 72 && actCd[2] <= 0) return { kind: "act", slot: 3 };
    return null;
  }
  if (path === "hon_dao") {
    if (!overheat && res >= 85 && actCd[1] <= 0) return { kind: "act", slot: 2 };
    return null;
  }
  if (path === "hon_su") {
    if (level >= 30 && !spiritActive && actCd[1] <= 0) return { kind: "act", slot: 2 };
    return null;
  }
  if (path === "dau_khai") {
    if (inCombat && hpPct < 0.72 && actCd[1] <= 0) return { kind: "act", slot: 2 };
    return null;
  }
  if (path === "co_giap") {
    if (inCombat && !mechaActive && res >= 100 && ultCd <= 0) return { kind: "ult" };
    return null;
  }
  if (path === "the_tu") {
    if (inCombat && res >= 60 && actCd[2] <= 0) return { kind: "act", slot: 3 };
  }
  return null;
}

// ---------- Vạn Đạo Cộng Hưởng Tổ Đội & Chi Phí Tiến Hóa Con Đường (Giai đoạn E) ----------
export const DAU_KHAI_PARTS = 11;
export const MECHA_FRAMES = ["heavy", "assault", "sniper"] as const;
export type MechaFrameId = (typeof MECHA_FRAMES)[number];

/** Tổ đội đa con đường nhận buff sát thương Vạn Đạo Cộng Hưởng: 2 đạo +10%, 3 đạo +15%, 4 đạo khác nhau +20%. */
export function partySynergyBonus(distinctPaths: number): number {
  const n = Math.max(1, Math.min(4, Math.floor(distinctPaths)));
  return n >= 2 ? Math.min(20, n * 5) / 100 : 0;
}

/** Ngưỡng cấp tối thiểu & chi phí Hồn Tệ (đồng) cho mỗi mốc tiến hóa Con Đường (nguồn xả Hồn Tệ bền vững). */
export function pathUpgradeReq(path: CultivationPathId, nextStage: number): { minLevel: number; honTe: number } | null {
  if (path === "dau_khai") {
    const reqs: Record<number, { minLevel: number; honTe: number }> = {
      2: { minLevel: 60, honTe: 50_000 },
      3: { minLevel: 80, honTe: 180_000 },
      4: { minLevel: 95, honTe: 500_000 },
    };
    return reqs[nextStage] ?? null;
  }
  if (path === "co_giap") {
    const reqs: Record<number, { minLevel: number; honTe: number }> = {
      1: { minLevel: 45, honTe: 40_000 },  // Tử Cấp
      2: { minLevel: 70, honTe: 150_000 }, // Hắc Cấp
      3: { minLevel: 90, honTe: 450_000 }, // Hồng Cấp
    };
    return reqs[nextStage] ?? null;
  }
  if (path === "hon_dao") {
    if (nextStage < 2 || nextStage > 9) return null;
    return { minLevel: (nextStage - 1) * 10, honTe: Math.round(5_000 * Math.pow(1.65, nextStage - 2)) };
  }
  if (path === "the_tu") {
    if (nextStage < 2 || nextStage > 18) return null;
    return { minLevel: Math.min(99, nextStage * 5), honTe: Math.round(3_000 * Math.pow(1.28, nextStage - 2)) };
  }
  return null;
}
