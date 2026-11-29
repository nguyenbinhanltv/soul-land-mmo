// Nguồn chân lý dữ liệu chiến đấu v2 cho cả 6 Con Đường Tu Luyện (Sandbox Dev v2.0 & Game chính):
// - Đòn đánh thường 3 nhịp Combo (riêng Cơ Giáp Sư có 2 bộ: Phi Công & Cơ Giáp 160×160)
// - 4 Kỹ năng Chủ động (Q / E / C / V) + 2 Bị động nội tại + 1 Tuyệt kỹ R
// - Bảng Phản Ứng Trạng Thái (Status Reactions) dùng chung giữa Server & Client
import type { CultivationPathId } from "./sandboxPaths.ts";

export type SkillSlot = 1 | 2 | 3 | 4;
export type SkillKey = "Q" | "E" | "C" | "V";
export type SkillKind =
  | "strike"
  | "dash"
  | "shield"
  | "turret"
  | "aoe"
  | "parry"
  | "summon"
  | "buff"
  | "toggle"
  | "eject"
  | "missile"
  | "beam"
  | "pull";

export interface ComboStepDef {
  step: 1 | 2 | 3;
  name: string;
  dmgMult: number;
  range: number;
  arcDeg: number;
  resGain: number;
  hitstopMs: number;
  shakeTier: 0 | 1 | 2 | 3;
  vfx: string;
  sfx: string;
  mark?: string;
}

export interface PathSkillDef {
  id: string;
  slot: SkillSlot;
  key: SkillKey;
  name: string;
  shortName: string;
  desc: string;
  cdSec: number;
  resCost: number;
  resGain: number;
  dmgMult: number;
  range: number;
  radius: number;
  kind: SkillKind;
  anim: "attack" | "cast" | "ult";
  status?: string;
  reaction?: string;
  vfx: string;
  sfx: string;
  hitstopMs: number;
  shakeTier: 0 | 1 | 2 | 3;
  color: string;
  icon: string;
}

export interface PathPassiveDef {
  id: string;
  name: string;
  desc: string;
  icon: string;
}

export interface PathUltDef {
  id: string;
  name: string;
  desc: string;
  cdSec: number;
  durationSec: number;
  dmgMult: number;
  radius: number;
  vfx: string;
  sfx: string;
  hitstopMs: number;
  shakeTier: 0 | 1 | 2 | 3;
  color: string;
}

export interface PathCombatKit {
  path: CultivationPathId;
  combos: readonly [ComboStepDef, ComboStepDef, ComboStepDef];
  skills: readonly [PathSkillDef, PathSkillDef, PathSkillDef, PathSkillDef];
  mechaCombos?: readonly [ComboStepDef, ComboStepDef, ComboStepDef];
  mechaSkills?: readonly [PathSkillDef, PathSkillDef, PathSkillDef, PathSkillDef];
  passives: readonly [PathPassiveDef, PathPassiveDef];
  ult: PathUltDef;
}

export interface StatusReactionDef {
  id: string;
  name: string;
  requireMark: string;
  triggerTag: string;
  bonusMult: number;
  aoeRadius: number;
  color: string;
  vfx: string;
  sfx: string;
  desc: string;
}

/** 4 Phản ứng Trạng thái lõi (tạo chiều sâu phối hợp đơn & tổ đội Vạn Đạo). */
export const STATUS_REACTIONS: readonly StatusReactionDef[] = [
  {
    id: "spirit_detonate",
    name: "Cộng Hưởng Bộc Phá",
    requireMark: "resonant",
    triggerTag: "twin_swap",
    bonusMult: 0.45,
    aoeRadius: 96,
    color: "#7ef0ff",
    vfx: "fx_pfx_electric_burst",
    sfx: "hit_energy",
    desc: "Kích nổ dấu Cộng Hưởng sau khi Hoán Đổi Song Sinh gây nổ lan xuyên giáp.",
  },
  {
    id: "short_circuit",
    name: "Đoản Mạch Quá Áp",
    requireMark: "shocked",
    triggerTag: "overclock",
    bonusMult: 0.5,
    aoeRadius: 112,
    color: "#ffd452",
    vfx: "fx_pfx_spark_nova",
    sfx: "hit_crit",
    desc: "Chiêu Hồn Đạo ở Vùng Quá Áp đánh trúng mục tiêu Cảm Điện gây giật lan diện rộng.",
  },
  {
    id: "blood_burst",
    name: "Huyết Bạo Tàn Hồn",
    requireMark: "bleed",
    triggerTag: "evil_burst",
    bonusMult: 0.55,
    aoeRadius: 100,
    color: "#ff3b6b",
    vfx: "fx_pfx_crimson_burst",
    sfx: "hit_heavy",
    desc: "Tà Hồn kích nổ mục tiêu đang Liệt Thương gây nổ máu AOE & hồi 6% sinh lực.",
  },
  {
    id: "shatter",
    name: "Chấn Nát Phá Giáp",
    requireMark: "armor_break",
    triggerTag: "heavy_strike",
    bonusMult: 0.6,
    aoeRadius: 92,
    color: "#ffd147",
    vfx: "fx_pfx_gold_slam",
    sfx: "hit_heavy",
    desc: "Đòn nặng Thể Tu / Đấu Khải đánh vào mục tiêu Phá Giáp gây Chấn Nát chí mạng.",
  },
];

export const PATH_COMBAT_KITS: Record<CultivationPathId, PathCombatKit> = {
  hon_su: {
    path: "hon_su",
    combos: [
      { step: 1, name: "Hồn Kích", dmgMult: 0.95, range: 72, arcDeg: 90, resGain: 6, hitstopMs: 24, shakeTier: 0, vfx: "slash_cyan", sfx: "swing_light" },
      { step: 2, name: "Liên Trảm", dmgMult: 1.15, range: 78, arcDeg: 110, resGain: 8, hitstopMs: 32, shakeTier: 1, vfx: "slash_cyan", sfx: "swing_med" },
      { step: 3, name: "Tiên Cơ Phá", dmgMult: 1.5, range: 96, arcDeg: 140, resGain: 14, hitstopMs: 52, shakeTier: 2, vfx: "burst_cyan", sfx: "hit_energy", mark: "resonant" },
    ],
    skills: [
      { id: "hs_q_soul_strike", slot: 1, key: "Q", name: "Hồn Kỹ Chủ Đạo", shortName: "Hồn Kỹ", desc: "Phóng hồn lực xuyên thẳng theo võ hồn đang cầm, kích nổ dấu Cộng Hưởng.", cdSec: 4, resCost: 0, resGain: 15, dmgMult: 1.85, range: 150, radius: 64, kind: "strike", anim: "cast", reaction: "twin_swap", vfx: "beam_cyan", sfx: "hit_energy", hitstopMs: 48, shakeTier: 1, color: "#5ec8ff", icon: "魂" },
      { id: "hs_e_twin_swap", slot: 2, key: "E", name: "Hoán Đổi Song Sinh", shortName: "Song Sinh", desc: "Hoán đổi Võ Hồn 1 ↔ 2, nổ sóng Tiên Cơ đẩy lùi & +30% tốc đánh 4s.", cdSec: 6, resCost: 0, resGain: 18, dmgMult: 1.35, range: 0, radius: 96, kind: "aoe", anim: "cast", reaction: "twin_swap", vfx: "nova_cyan", sfx: "hit_energy", hitstopMs: 55, shakeTier: 2, color: "#7ef0ff", icon: "◎" },
      { id: "hs_c_soul_spirit", slot: 3, key: "C", name: "Khế Ước Hồn Linh", shortName: "Hồn Linh", desc: "Triệu hồi Hồn Linh trợ chiến; đang bật sẽ lệnh Hồn Linh lao tới gây Choáng & hồi 12% HP.", cdSec: 8, resCost: 0, resGain: 10, dmgMult: 1.45, range: 160, radius: 76, kind: "summon", anim: "cast", status: "stun", vfx: "spirit_orb", sfx: "hit_energy", hitstopMs: 40, shakeTier: 1, color: "#9cf6ff", icon: "★" },
      { id: "hs_v_domain_pulse", slot: 4, key: "V", name: "Lĩnh Vực Trấn Áp", shortName: "Lĩnh Vực", desc: "Trải trận đồ lam ngọc 8s: giảm 20% thủ địch bên trong & tăng bạo kích đồng đội.", cdSec: 12, resCost: 20, resGain: 0, dmgMult: 2.0, range: 0, radius: 128, kind: "aoe", anim: "ult", status: "armor_break", vfx: "domain_cyan", sfx: "ult_stomp", hitstopMs: 60, shakeTier: 2, color: "#5ec8ff", icon: "◈" },
    ],
    passives: [
      { id: "hs_p1", name: "Tụ Linh Quyết", desc: "Chạm 100 Linh Lực tự rút 25% hồi chiêu kỹ năng tiếp theo.", icon: "◎" },
      { id: "hs_p2", name: "Song Hồn Tương Sinh", desc: "Trong 3s sau khi Hoán Đổi Song Sinh, đòn đánh xuyên 25% giáp & nổ Cộng Hưởng.", icon: "★" },
    ],
    ult: {
      id: "hs_r_avatar", name: "Võ Hồn Chân Thân", desc: "Pháp Tướng giáng lâm 12s: +25% sát thương, +35% tầm đánh & hào quang Phong Hào.",
      cdSec: 28, durationSec: 12, dmgMult: 2.8, radius: 132, vfx: "ult_cyan", sfx: "ult_avatar", hitstopMs: 75, shakeTier: 3, color: "#5ec8ff",
    },
  },

  hon_dao: {
    path: "hon_dao",
    combos: [
      { step: 1, name: "Xạ Kích Hồn Đạn", dmgMult: 0.9, range: 145, arcDeg: 45, resGain: 10, hitstopMs: 18, shakeTier: 0, vfx: "shot_amber", sfx: "shot_light" },
      { step: 2, name: "Song Liên Xạ", dmgMult: 1.15, range: 155, arcDeg: 55, resGain: 12, hitstopMs: 26, shakeTier: 1, vfx: "shot_amber", sfx: "shot_med" },
      { step: 3, name: "Đạn Nén Nhiệt", dmgMult: 1.55, range: 170, arcDeg: 75, resGain: 16, hitstopMs: 46, shakeTier: 2, vfx: "burst_amber", sfx: "hit_energy", mark: "shocked" },
    ],
    skills: [
      { id: "hd_q_kit_morph", slot: 1, key: "Q", name: "Biến Hình Hồn Đạo Khí", shortName: "Đổi Khí", desc: "Xoay 4 bộ (Kiếm / Pháo / Hộ Tráo / Trận Pháo) kèm 1 đòn chuyển dạng tức thì.", cdSec: 3, resCost: 0, resGain: 10, dmgMult: 1.55, range: 140, radius: 68, kind: "toggle", anim: "attack", reaction: "overclock", vfx: "slash_amber", sfx: "hit_energy", hitstopMs: 40, shakeTier: 1, color: "#ff9b42", icon: "⚔" },
      { id: "hd_e_jet_dash", slot: 2, key: "E", name: "Đẩy Phản Lực", shortName: "Phản Lực", desc: "Lướt phản lực né đòn, đặt mìn Hồn Đạo phát nổ gây Cảm Điện sau 0.6s.", cdSec: 6.5, resCost: 0, resGain: 12, dmgMult: 1.4, range: 110, radius: 84, kind: "dash", anim: "attack", status: "shocked", vfx: "dash_amber", sfx: "dash_jet", hitstopMs: 36, shakeTier: 1, color: "#ffe08a", icon: "▲" },
      { id: "hd_c_shield_vent", slot: 3, key: "C", name: "Vô Địch Hộ Tráo", shortName: "Hộ Tráo", desc: "Kích khiên 30% HP tối đa + xả ngay 25 Nhiệt (thoát trạng thái Quá Tải).", cdSec: 10, resCost: 25, resGain: 0, dmgMult: 0.9, range: 0, radius: 86, kind: "shield", anim: "cast", vfx: "shield_mint", sfx: "hit_energy", hitstopMs: 30, shakeTier: 1, color: "#6ef5b2", icon: "◎" },
      { id: "hd_v_turret", slot: 4, key: "V", name: "Pháo Đài Tự Động", shortName: "Pháo Đài", desc: "Đặt tháp pháo tự bắn 12s; khi ở Vùng Quá Áp (70–90%) bắn tia Laser xuyên!", cdSec: 13, resCost: 0, resGain: 14, dmgMult: 1.75, range: 170, radius: 96, kind: "turret", anim: "cast", reaction: "overclock", vfx: "turret_violet", sfx: "hit_heavy", hitstopMs: 42, shakeTier: 1, color: "#d19cff", icon: "◈" },
    ],
    passives: [
      { id: "hd_p1", name: "Lõi Quá Áp (70–90%)", desc: "Duy trì Nhiệt Năng trong vùng vàng nhận +28% Sát thương & +15% Bạo kích.", icon: "☀" },
      { id: "hd_p2", name: "Đoản Mạch Cảm Điện", desc: "Chiêu Quá Áp đánh vào mục tiêu Cảm Điện gây nổ Đoản Mạch lan diện rộng.", icon: "◆" },
    ],
    ult: {
      id: "hd_r_cannon", name: "Định Trang Pháo Cấp 9", desc: "Khai hỏa chùm tia hủy diệt xuyên bản đồ (+35 Nhiệt; bắn trong Quá Áp +40% DMG).",
      cdSec: 26, durationSec: 4, dmgMult: 3.6, radius: 220, vfx: "cannon_amber", sfx: "ult_cannon", hitstopMs: 85, shakeTier: 3, color: "#ffd452",
    },
  },

  dau_khai: {
    path: "dau_khai",
    combos: [
      { step: 1, name: "Quyền Kình", dmgMult: 1.0, range: 68, arcDeg: 95, resGain: 8, hitstopMs: 26, shakeTier: 0, vfx: "slash_gold", sfx: "swing_light" },
      { step: 2, name: "Liên Hoàn Cước", dmgMult: 1.2, range: 74, arcDeg: 115, resGain: 10, hitstopMs: 36, shakeTier: 1, vfx: "slash_gold", sfx: "swing_med" },
      { step: 3, name: "Khải Văn Chấn", dmgMult: 1.6, range: 90, arcDeg: 145, resGain: 16, hitstopMs: 56, shakeTier: 2, vfx: "burst_gold", sfx: "hit_heavy", mark: "armor_break" },
    ],
    skills: [
      { id: "dk_q_half_fist", slot: 1, key: "Q", name: "Bán Khải Phá Không Quyền", shortName: "Bán Khải Quyền", desc: "Bọc giáp tay tung cú đấm xuyên giáp cực mạnh, phá hủy 50% khiên mục tiêu.", cdSec: 5, resCost: 0, resGain: 22, dmgMult: 2.1, range: 96, radius: 74, kind: "strike", anim: "attack", reaction: "heavy_strike", status: "armor_break", vfx: "fist_gold", sfx: "hit_heavy", hitstopMs: 64, shakeTier: 2, color: "#ffd859", icon: "武" },
      { id: "dk_e_sky_dash", slot: 2, key: "E", name: "Đạp Không Bộ", shortName: "Đạp Không", desc: "Kích giáp chân lướt siêu tốc để lại tàn ảnh ánh kim & chém lướt mục tiêu.", cdSec: 5.5, resCost: 0, resGain: 16, dmgMult: 1.45, range: 135, radius: 70, kind: "dash", anim: "attack", vfx: "dash_violet", sfx: "dash_wing", hitstopMs: 38, shakeTier: 1, color: "#b48eff", icon: "▲" },
      { id: "dk_c_half_guard", slot: 3, key: "C", name: "Bán Khải Hộ Tâm Khiên", shortName: "Hộ Tâm Khiên", desc: "Bọc giáp ngực giảm 35% sát thương 4s + tạo khiên 25% HP & +20 Cộng Hưởng.", cdSec: 9, resCost: 0, resGain: 20, dmgMult: 0.85, range: 0, radius: 84, kind: "shield", anim: "cast", vfx: "shield_gold", sfx: "cue_parry", hitstopMs: 32, shakeTier: 1, color: "#ffd859", icon: "◎" },
      { id: "dk_v_wing_pull", slot: 4, key: "V", name: "Trận Pháp Cộng Minh", shortName: "Giáp Trảm", desc: "Phóng 11 mảnh kiếm khí hình quạt kéo mục tiêu gần lại tâm & gây Phá Giáp.", cdSec: 11, resCost: 20, resGain: 0, dmgMult: 2.2, range: 140, radius: 112, kind: "pull", anim: "cast", status: "armor_break", reaction: "heavy_strike", vfx: "nova_violet", sfx: "hit_crit", hitstopMs: 58, shakeTier: 2, color: "#d59eff", icon: "★" },
    ],
    passives: [
      { id: "dk_p1", name: "Thiên Đoán Hợp Nhất", desc: "Mỗi bậc Tự Đấu Khải (1→4 Tự) cộng thêm tầng giảm thương & hệ số sát thương.", icon: "★" },
      { id: "dk_p2", name: "Khải Linh Hộ Chủ", desc: "Khi sinh lực xuống dưới 25%, tự bung khiên Thần Kim hấp thụ 25% HP tối đa.", icon: "◎" },
    ],
    ult: {
      id: "dk_r_full_armor", name: "Toàn Thân Đấu Khải", desc: "Khoác trọn bộ Đấu Khải cánh quang năng bay lơ lửng 15s + sóng Đấu Khải Chấn!",
      cdSec: 26, durationSec: 15, dmgMult: 3.1, radius: 136, vfx: "ult_gold", sfx: "ult_armor", hitstopMs: 80, shakeTier: 3, color: "#ffd859",
    },
  },

  co_giap: {
    path: "co_giap",
    combos: [
      { step: 1, name: "Hồn Lục Xung", dmgMult: 0.9, range: 135, arcDeg: 45, resGain: 12, hitstopMs: 18, shakeTier: 0, vfx: "shot_crimson", sfx: "shot_light" },
      { step: 2, name: "Liên Xạ Phi Công", dmgMult: 1.1, range: 140, arcDeg: 55, resGain: 14, hitstopMs: 24, shakeTier: 1, vfx: "shot_crimson", sfx: "shot_med" },
      { step: 3, name: "Đạn Đánh Dấu", dmgMult: 1.4, range: 155, arcDeg: 65, resGain: 20, hitstopMs: 42, shakeTier: 1, vfx: "burst_crimson", sfx: "cue_lock", mark: "shocked" },
    ],
    mechaCombos: [
      { step: 1, name: "Thiết Quyền Nghiền", dmgMult: 1.45, range: 96, arcDeg: 110, resGain: 4, hitstopMs: 48, shakeTier: 2, vfx: "slam_mecha", sfx: "hit_heavy" },
      { step: 2, name: "Quét Ngang Trọng Lực", dmgMult: 1.75, range: 108, arcDeg: 140, resGain: 4, hitstopMs: 58, shakeTier: 2, vfx: "slash_crimson", sfx: "hit_heavy" },
      { step: 3, name: "Dậm Đất Sóng Xung Kích", dmgMult: 2.35, range: 126, arcDeg: 360, resGain: 6, hitstopMs: 78, shakeTier: 3, vfx: "nova_crimson", sfx: "ult_stomp", mark: "armor_break" },
    ],
    skills: [
      { id: "cg_q_mark", slot: 1, key: "Q", name: "Đạn Đánh Dấu Điểm Yếu", shortName: "Đánh Dấu", desc: "Bắn tia định vị tích +28 Lõi; mục tiêu chịu +20% sát thương từ Cơ Giáp.", cdSec: 4.5, resCost: 0, resGain: 28, dmgMult: 1.5, range: 165, radius: 64, kind: "strike", anim: "attack", status: "armor_break", vfx: "beam_crimson", sfx: "hit_energy", hitstopMs: 38, shakeTier: 1, color: "#ff5c7c", icon: "◈" },
      { id: "cg_e_grapple", slot: 2, key: "E", name: "Lướt Chiến Thuật", shortName: "Lướt Né", desc: "Đẩy phản lực chiến thuật né đòn & nạp +15 Lõi Hạch Tâm.", cdSec: 5.5, resCost: 0, resGain: 15, dmgMult: 1.15, range: 120, radius: 64, kind: "dash", anim: "attack", vfx: "dash_cyan", sfx: "dash_jet", hitstopMs: 28, shakeTier: 1, color: "#7ef0ff", icon: "▲" },
      { id: "cg_c_drone", slot: 3, key: "C", name: "Drone Sửa Chữa & Nạp Lõi", shortName: "Drone Nạp", desc: "Gọi Drone hồi 12% HP và nạp ngay +30 Lõi để gọi Cơ Giáp nhanh.", cdSec: 9, resCost: 0, resGain: 30, dmgMult: 0.7, range: 0, radius: 80, kind: "buff", anim: "cast", vfx: "shield_mint", sfx: "hit_energy", hitstopMs: 20, shakeTier: 0, color: "#86f0b0", icon: "◎" },
      { id: "cg_v_airstrike", slot: 4, key: "V", name: "Oanh Tạc Định Vị", shortName: "Oanh Tạc", desc: "Gọi loạt tên lửa quỹ đạo giáng xuống vùng mục tiêu gây Choáng diện rộng.", cdSec: 12, resCost: 0, resGain: 18, dmgMult: 2.3, range: 170, radius: 116, kind: "missile", anim: "cast", status: "stun", vfx: "nova_crimson", sfx: "hit_crit", hitstopMs: 65, shakeTier: 2, color: "#ffd470", icon: "★" },
    ],
    mechaSkills: [
      { id: "cg_mq_salvo", slot: 1, key: "Q", name: "Loạt Tên Lửa Pháo Vai", shortName: "Pháo Vai", desc: "Cơ Giáp khai hỏa 8 tên lửa tầm nhiệt dội xuống toàn bộ mục tiêu trong tầm.", cdSec: 5, resCost: 0, resGain: 0, dmgMult: 2.65, range: 195, radius: 128, kind: "missile", anim: "attack", vfx: "missile_crimson", sfx: "ult_cannon", hitstopMs: 62, shakeTier: 2, color: "#ff5c7c", icon: "★" },
      { id: "cg_me_charge", slot: 2, key: "E", name: "Đẩy Phản Lực Càn Quét", shortName: "Càn Quét", desc: "Cơ Giáp lao thẳng húc văng & gây Choáng toàn bộ kẻ địch cản đường.", cdSec: 7, resCost: 0, resGain: 0, dmgMult: 2.35, range: 150, radius: 96, kind: "dash", anim: "attack", status: "stun", vfx: "dash_crimson", sfx: "ult_stomp", hitstopMs: 68, shakeTier: 3, color: "#ffd470", icon: "▲" },
      { id: "cg_mc_aegis", slot: 3, key: "C", name: "Lá Chắn Năng Lượng Toàn Thân", shortName: "Khiên Cơ Giáp", desc: "Phục hồi 25% Hull Cơ Giáp & phản lại sóng năng lượng quanh thân.", cdSec: 11, resCost: 0, resGain: 0, dmgMult: 1.5, range: 0, radius: 108, kind: "shield", anim: "ult", vfx: "shield_crimson", sfx: "cue_parry", hitstopMs: 42, shakeTier: 1, color: "#7ef0ff", icon: "◎" },
      { id: "cg_mv_eject", slot: 4, key: "V", name: "Thoát Hiểm & Nổ Lõi (Eject)", shortName: "Eject Nổ Lõi", desc: "Bật phi công thoát an toàn (miễn thương 1.5s) và KÍCH NỔ LÕI sát thương cực đại!", cdSec: 18, resCost: 0, resGain: 0, dmgMult: 4.2, range: 0, radius: 156, kind: "eject", anim: "ult", status: "stun", vfx: "eject_nova", sfx: "ult_eject", hitstopMs: 92, shakeTier: 3, color: "#ff4b6e", icon: "◆" },
    ],
    passives: [
      { id: "cg_p1", name: "Lõi Siêu Dẫn 4 Bậc", desc: "Mỗi bậc Cơ Giáp (Hoàng → Tử → Hắc → Hồng) tăng mạnh Hull & hệ số sát thương.", icon: "◈" },
      { id: "cg_p2", name: "Thoát Hiểm Tự Động", desc: "Khi Hull Cơ Giáp cạn về 0, tự kích Eject nổ lõi & miễn thương cứu phi công.", icon: "▲" },
    ],
    ult: {
      id: "cg_r_drop", name: "Giáng Lâm Cơ Giáp Khổng Lồ", desc: "Triệu hồi Cơ Giáp 160×160 giáng xuống gây Choáng AOE + thanh Giáp Hull & đổi bộ chiêu Cơ Giáp!",
      cdSec: 22, durationSec: 24, dmgMult: 3.0, radius: 140, vfx: "mecha_drop", sfx: "ult_stomp", hitstopMs: 88, shakeTier: 3, color: "#ff5c7c",
    },
  },

  ta_hon: {
    path: "ta_hon",
    combos: [
      { step: 1, name: "Huyết Trảo", dmgMult: 1.05, range: 72, arcDeg: 100, resGain: 8, hitstopMs: 24, shakeTier: 0, vfx: "slash_crimson", sfx: "swing_light" },
      { step: 2, name: "Ảnh Chém", dmgMult: 1.25, range: 80, arcDeg: 120, resGain: 10, hitstopMs: 34, shakeTier: 1, vfx: "slash_crimson", sfx: "swing_med" },
      { step: 3, name: "Hút Hồn Phược", dmgMult: 1.65, range: 94, arcDeg: 145, resGain: 14, hitstopMs: 54, shakeTier: 2, vfx: "burst_crimson", sfx: "hit_energy", mark: "bleed" },
    ],
    skills: [
      { id: "th_q_blood_lance", slot: 1, key: "Q", name: "Huyết Ảnh Xuyên Tâm", shortName: "Huyết Xuyên", desc: "Phóng gai huyết sát xuyên hàng dọc gây Liệt Thương (chảy máu theo giây).", cdSec: 4, resCost: 0, resGain: 14, dmgMult: 1.95, range: 155, radius: 68, kind: "strike", anim: "attack", status: "bleed", vfx: "beam_crimson", sfx: "cast_evil", hitstopMs: 46, shakeTier: 1, color: "#e83b5a", icon: "⚔" },
      { id: "th_e_shadow_step", slot: 2, key: "E", name: "Độn Ảnh / Ẩn Tà Khí", shortName: "Độn Ảnh", desc: "Trong trận: hóa bóng đen lướt nhanh sau lưng địch. Ngoài trận: Ẩn Tà Khí ngụy trang.", cdSec: 6, resCost: 0, resGain: 8, dmgMult: 1.45, range: 130, radius: 74, kind: "dash", anim: "cast", vfx: "dash_crimson", sfx: "dash_shadow", hitstopMs: 36, shakeTier: 1, color: "#b668ff", icon: "▲" },
      { id: "th_c_devour", slot: 3, key: "C", name: "Thôn Phệ Tàn Hồn", shortName: "Thôn Phệ", desc: "Hút oán hồn quanh thân: hồi 15% HP, +2 Oán Niệm, +22 Tà Khí & kích nổ Huyết Bạo.", cdSec: 7.5, resCost: 0, resGain: 22, dmgMult: 1.8, range: 0, radius: 104, kind: "aoe", anim: "cast", reaction: "evil_burst", vfx: "nova_crimson", sfx: "cast_evil", hitstopMs: 56, shakeTier: 2, color: "#ff4f79", icon: "●" },
      { id: "th_v_calm_blast", slot: 4, key: "V", name: "Trấn Tâm Huyết Tế", shortName: "Trấn Tâm", desc: "Xả 35 Tà Khí áp chế Tâm Ma, chuyển hóa thành sóng nổ tím-đỏ gây làm chậm diện rộng.", cdSec: 10, resCost: 35, resGain: 0, dmgMult: 2.35, range: 0, radius: 120, kind: "aoe", anim: "ult", reaction: "evil_burst", vfx: "burst_violet", sfx: "hit_crit", hitstopMs: 62, shakeTier: 2, color: "#d59eff", icon: "◈" },
    ],
    passives: [
      { id: "th_p1", name: "Oán Niệm Tích Tụ", desc: "Mỗi tầng Oán Niệm (tối đa 10) cộng +3% Công & +1.5% Hút máu.", icon: "●" },
      { id: "th_p2", name: "Huyết Bạo Tàn Hồn", desc: "Đánh mục tiêu đang Liệt Thương khi ở Ma Hóa gây nổ Huyết Bạo AOE & hồi 6% HP.", icon: "◆" },
    ],
    ult: {
      id: "th_r_berserk", name: "Tà Hồn Ma Hóa (Bạo Tẩu)", desc: "+45% Công, +22% Hút máu, tự rút 2.5% HP/s & mở Huyết Vực Truy Nã!",
      cdSec: 26, durationSec: 15, dmgMult: 3.2, radius: 132, vfx: "ult_crimson", sfx: "ult_evil", hitstopMs: 82, shakeTier: 3, color: "#e83b5a",
    },
  },

  the_tu: {
    path: "the_tu",
    combos: [
      { step: 1, name: "Thiết Quyền", dmgMult: 1.1, range: 64, arcDeg: 95, resGain: 10, hitstopMs: 32, shakeTier: 1, vfx: "slash_gold", sfx: "swing_med" },
      { step: 2, name: "Cùi Chỏ Phá Giáp", dmgMult: 1.35, range: 70, arcDeg: 115, resGain: 12, hitstopMs: 44, shakeTier: 1, vfx: "slash_gold", sfx: "hit_heavy", mark: "armor_break" },
      { step: 3, name: "Long Vĩ Chấn Địa", dmgMult: 1.8, range: 92, arcDeg: 160, resGain: 18, hitstopMs: 68, shakeTier: 2, vfx: "slam_gold", sfx: "ult_stomp", mark: "armor_break" },
    ],
    skills: [
      { id: "tt_q_dragon_claw", slot: 1, key: "Q", name: "Kim Long Khủng Trảo", shortName: "Khủng Trảo", desc: "Tiêu 25 Khí Huyết xé không gian hình nón phía trước, gây Phá Giáp & Chấn Nát.", cdSec: 4.5, resCost: 25, resGain: 0, dmgMult: 2.35, range: 108, radius: 92, kind: "strike", anim: "attack", status: "armor_break", reaction: "heavy_strike", vfx: "claw_gold", sfx: "hit_heavy", hitstopMs: 68, shakeTier: 2, color: "#ffd147", icon: "⚔" },
      { id: "tt_e_titan_charge", slot: 2, key: "E", name: "Bá Vương Xung Phong", shortName: "Xung Phong", desc: "Húc vai Bá Thể không thể bị ngắt, lao tới hất tung & gây Choáng mục tiêu.", cdSec: 7, resCost: 0, resGain: 18, dmgMult: 1.7, range: 135, radius: 84, kind: "dash", anim: "attack", status: "stun", reaction: "heavy_strike", vfx: "dash_gold", sfx: "ult_stomp", hitstopMs: 56, shakeTier: 2, color: "#ff9b42", icon: "▲" },
      { id: "tt_c_parry", slot: 3, key: "C", name: "Kim Cang Phản Chấn", shortName: "Phản Chấn", desc: "Mở thế thủ 1.2s đỡ 80% thương; trúng 0.4s đầu (Perfect Parry) miễn 100% thương, Choáng ngược & phản sát thương cực đại!", cdSec: 7.5, resCost: 0, resGain: 25, dmgMult: 2.8, range: 0, radius: 108, kind: "parry", anim: "cast", status: "stun", vfx: "parry_gold", sfx: "cue_parry", hitstopMs: 88, shakeTier: 3, color: "#fff1a8", icon: "◎" },
      { id: "tt_v_seal_surge", slot: 4, key: "V", name: "Phá Ấn Kim Long", shortName: "Phá Ấn", desc: "Phá thêm +1 tầng Phong Ấn (1→18) & bùng phát Khí Huyết hồi 15% HP + +25% tốc đánh 6s.", cdSec: 11, resCost: 0, resGain: 30, dmgMult: 1.6, range: 0, radius: 98, kind: "buff", anim: "ult", vfx: "nova_gold", sfx: "ult_dragon", hitstopMs: 52, shakeTier: 2, color: "#ffd147", icon: "★" },
    ],
    passives: [
      { id: "tt_p1", name: "Bất Khuất Chiến Ý", desc: "Máu càng thấp, giảm sát thương & tốc độ tích Khí Huyết càng cao (tối đa +35%).", icon: "戰" },
      { id: "tt_p2", name: "Chấn Nát Phá Giáp", desc: "Đòn nặng trúng mục tiêu đang Phá Giáp hoặc Choáng chắc chắn Chí Mạng (+60% nổ Chấn Nát).", icon: "◆" },
    ],
    ult: {
      id: "tt_r_dragon_god", name: "Long Thần Biến (Bá Thể)", desc: "Vảy Kim Long phủ toàn thân 12s: Miễn mọi khống chế, +50% Công cận chiến & dư chấn nứt đất!",
      cdSec: 26, durationSec: 12, dmgMult: 3.4, radius: 144, vfx: "ult_gold", sfx: "ult_dragon", hitstopMs: 88, shakeTier: 3, color: "#ffd147",
    },
  },
};

export function combatKitOf(path: CultivationPathId): PathCombatKit {
  return PATH_COMBAT_KITS[path] ?? PATH_COMBAT_KITS.hon_su;
}

export function activeSkillsOf(path: CultivationPathId, inMecha = false): readonly [PathSkillDef, PathSkillDef, PathSkillDef, PathSkillDef] {
  const kit = combatKitOf(path);
  return inMecha && kit.mechaSkills ? kit.mechaSkills : kit.skills;
}

export function activeCombosOf(path: CultivationPathId, inMecha = false): readonly [ComboStepDef, ComboStepDef, ComboStepDef] {
  const kit = combatKitOf(path);
  return inMecha && kit.mechaCombos ? kit.mechaCombos : kit.combos;
}

/** Kiểm tra kích hoạt Phản Ứng Trạng Thái thuần túy (dễ unit-test & dùng chung Server/Client). */
export function matchStatusReaction(activeMarks: ReadonlySet<string>, triggerTag?: string): StatusReactionDef | null {
  if (!triggerTag || activeMarks.size === 0) return null;
  for (const r of STATUS_REACTIONS) {
    if (r.triggerTag === triggerTag && activeMarks.has(r.requireMark)) return r;
  }
  return null;
}
