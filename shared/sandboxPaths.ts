// Dữ liệu dùng chung cho Prototype Giai đoạn A: 6 Con Đường Tu Luyện (Game Design v2) + Chọn Giới Tính Nam/Nữ
// Chỉ dùng trong Phòng Tập Dev (SandboxRoom + client/src/sandbox/*), không ảnh hưởng số cân bằng sản phẩm ở shared/data.ts.

export type GenderId = "male" | "female";

export type CultivationPathId =
  | "hon_su"
  | "hon_dao"
  | "dau_khai"
  | "co_giap"
  | "ta_hon"
  | "the_tu";

export type MechaTier = 0 | 1 | 2 | 3; // 0: Hoàng, 1: Tử, 2: Hắc, 3: Hồng
export type ArmorTier = 1 | 2 | 3 | 4; // Nhất → Tứ Tự Đấu Khải
export type HonDaoKit = 0 | 1 | 2 | 3; // 0: Kiếm, 1: Pháo, 2: Hộ Tráo, 3: Pháo Đài / Thăm Dò
export type BloodlineId = "kim_long" | "thai_than" | "ban_the";

export interface PathActionDef {
  id: string;
  key: string;
  name: string;
  desc: string;
}

export interface CultivationPathDef {
  id: CultivationPathId;
  name: string;
  shortName: string;
  era: string;
  color: string;
  accent: string;
  resourceName: string;
  summary: string;
  defaultVohon: string;
  twinVohon?: string;
  radar: { burst: number; survive: number; mobility: number; speed: number; difficulty: number };
  actions: PathActionDef[];
  ultName: string;
  ultDesc: string;
}

export const MECHA_TIERS: readonly { tier: MechaTier; name: string; col: string; hull: number; dmgMult: number }[] = [
  { tier: 0, name: "Hoàng Cấp Cơ Giáp", col: "#f4c542", hull: 4500, dmgMult: 1.25 },
  { tier: 1, name: "Tử Cấp Cơ Giáp", col: "#b96dff", hull: 7500, dmgMult: 1.40 },
  { tier: 2, name: "Hắc Cấp Cơ Giáp", col: "#526585", hull: 12000, dmgMult: 1.55 },
  { tier: 3, name: "Hồng Cấp Thần Cơ", col: "#ff4b6e", hull: 18000, dmgMult: 1.75 },
];

export const ARMOR_TIERS: readonly { tier: ArmorTier; name: string; col: string; defaultTitle: string; dmgMult: number }[] = [
  { tier: 1, name: "Nhất Tự Đấu Khải (Thiên Đoán)", col: "#72d6ff", defaultTitle: "Long", dmgMult: 1.22 },
  { tier: 2, name: "Nhị Tự Đấu Khải (Linh Đoán)", col: "#86f0b0", defaultTitle: "Kim Long", dmgMult: 1.35 },
  { tier: 3, name: "Tam Tự Đấu Khải (Hồn Đoán)", col: "#d59eff", defaultTitle: "Kim Long Vũ", dmgMult: 1.50 },
  { tier: 4, name: "Tứ Tự Đấu Khải (Thần Kim)", col: "#ffd859", defaultTitle: "Kim Long Nguyệt Vũ", dmgMult: 1.70 },
];

export const HON_DAO_KITS: readonly { id: HonDaoKit; name: string; short: string; col: string; dmgMult: number; heatDelta: number }[] = [
  { id: 0, name: "Hồn Đạo Kiếm (Tản Nhiệt)", short: "Kiếm", col: "#7be8ff", dmgMult: 1.0, heatDelta: -6 },
  { id: 1, name: "Liên Châu Hồn Đạo Pháo", short: "Pháo", col: "#ff9b42", dmgMult: 1.25, heatDelta: 14 },
  { id: 2, name: "Vô Địch Hộ Tráo", short: "Hộ Tráo", col: "#6ef5b2", dmgMult: 0.9, heatDelta: 4 },
  { id: 3, name: "Pháo Đài & Thăm Dò", short: "Trận Pháo", col: "#d19cff", dmgMult: 1.05, heatDelta: 8 },
];

export const BLOODLINES: readonly { id: BloodlineId; name: string; col: string }[] = [
  { id: "kim_long", name: "Kim Long Vương", col: "#ffd147" },
  { id: "thai_than", name: "Thái Thản Thần Huyết", col: "#ff8c42" },
  { id: "ban_the", name: "Bản Thể Nhị Thứ Giác Tỉnh", col: "#e2f0ff" },
];

export const CULTIVATION_PATHS: readonly CultivationPathDef[] = [
  {
    id: "hon_su",
    name: "Hồn Sư Truyền Thống",
    shortName: "Hồn Sư",
    era: "Đấu La 1–2 · Chính Thống",
    color: "#5ec8ff",
    accent: "#b5e8ff",
    resourceName: "Linh Lực Cộng Hưởng",
    summary: "1 Nhân vật chính + 1 Võ Hồn chủ đạo + Hồn Linh đồng hành + Song Sinh Võ Hồn (Lv.50) + Lĩnh Vực.",
    defaultVohon: "lam_ngan_thao",
    twinVohon: "hao_thien_chuy",
    radar: { burst: 85, survive: 80, mobility: 75, speed: 70, difficulty: 60 },
    actions: [
      { id: "twin_swap", key: "Alt+1", name: "Đổi Song Sinh", desc: "Hoán đổi tức thì Võ Hồn 1 ↔ Võ Hồn 2 + nổ sóng Tiên Cơ" },
      { id: "soul_spirit", key: "Alt+2", name: "Hồn Linh Trợ Chiến", desc: "Triệu hồi / kích hoạt Hồn Linh tự động bắn hỗ trợ & hồi máu" },
      { id: "domain_pulse", key: "Alt+3", name: "Xung Chấn Lĩnh Vực", desc: "Bùng phát hào quang Lĩnh Vực đẩy lùi & tăng bạo kích" },
    ],
    ultName: "Pháp Tướng & Lĩnh Vực",
    ultDesc: "Phóng thích Võ Hồn Chân Thân (Pháp Tướng) kèm Lĩnh Vực Phong Hào +25% sát thương.",
  },
  {
    id: "hon_dao",
    name: "Hồn Đạo Sư",
    shortName: "Hồn Đạo",
    era: "Đấu La 2 · Tuyệt Thế Đường Môn",
    color: "#ff9b42",
    accent: "#ffe08a",
    resourceName: "Nhiệt Năng (Quá Áp 70–90%)",
    summary: "Đổi 4 bộ Hồn Đạo Khí, giữ Nhiệt Năng ở Vùng Quá Áp Vàng (70–90%) nhận +28% sát thương, tránh Quá Tải 100%.",
    defaultVohon: "linh_mau",
    radar: { burst: 92, survive: 68, mobility: 70, speed: 88, difficulty: 78 },
    actions: [
      { id: "kit_next", key: "Alt+1", name: "Đổi Hồn Đạo Khí", desc: "Xoay 4 bộ: Kiếm / Pháo / Vô Địch Hộ Tráo / Pháo Đài & Thăm Dò" },
      { id: "shield_burst", key: "Alt+2", name: "Vô Địch Hộ Tráo", desc: "Kích khiên năng lượng chặn sát thương + xả 20% nhiệt" },
      { id: "turret_drop", key: "Alt+3", name: "Đặt Pháo Đài", desc: "Đặt trụ pháo tự bắn mục tiêu quanh mình trong 12 giây" },
    ],
    ultName: "Định Trang Hồn Đạo Pháo",
    ultDesc: "Gồng siêu pháo bắn tia hủy diệt tầm xa xuyên mục tiêu (+35 Nhiệt Năng).",
  },
  {
    id: "dau_khai",
    name: "Đấu Khải Sư",
    shortName: "Đấu Khải",
    era: "Đấu La 3 · Long Vương Truyền Thuyết",
    color: "#a882ff",
    accent: "#ffd859",
    resourceName: "Cộng Hưởng Đấu Khải",
    summary: "Rèn 11 mảnh Nhất → Tứ Tự Đấu Khải, kích Bán Khải cục bộ tích Cộng Hưởng rồi phóng Toàn Thân bay lơ lửng.",
    defaultVohon: "hao_thien_chuy",
    radar: { burst: 90, survive: 92, mobility: 95, speed: 68, difficulty: 80 },
    actions: [
      { id: "half_fist", key: "Alt+1", name: "Bán Khải Quyền", desc: "Bọc giáp tay tăng +35% sát thương đòn kế & +25 Cộng Hưởng" },
      { id: "half_guard", key: "Alt+2", name: "Bán Khải Khiên", desc: "Bọc giáp ngực tạo khiên hấp thụ + +20 Cộng Hưởng" },
      { id: "sky_dash", key: "Alt+3", name: "Đạp Không Lướt", desc: "Kích giáp chân tăng tốc mạnh & lướt né tức thì" },
    ],
    ultName: "Toàn Thân Đấu Khải",
    ultDesc: "Khoác trọn bộ Đấu Khải phát quang có cánh bay lơ lửng + nổ sóng Đấu Khải Chấn.",
  },
  {
    id: "co_giap",
    name: "Cơ Giáp Sư",
    shortName: "Cơ Giáp",
    era: "Đấu La 3 & 4 · Thần Cơ Chiến Giáp",
    color: "#ff5c7c",
    accent: "#ffd470",
    resourceName: "Lõi Hạch Tâm & Độ Bền Hull",
    summary: "Tích Lõi dạng Phi Công rồi Triệu Hồi Cơ Giáp Khổng Lồ (Hoàng→Hồng). Hull vỡ tự kích Thoát Hiểm (Eject) nổ lõi!",
    defaultVohon: "ta_mau_bach_ho",
    radar: { burst: 88, survive: 96, mobility: 65, speed: 84, difficulty: 45 },
    actions: [
      { id: "pilot_mark", key: "Alt+1", name: "Đánh Dấu / Bắn Pháo Vai", desc: "Dạng Phi Công tích +28 Lõi; dạng Cơ Giáp khai hỏa loạt tên lửa vai" },
      { id: "mecha_eject", key: "Alt+2", name: "Thoát Hiểm (Eject)", desc: "Khi đang lái Cơ Giáp: bật thoát an toàn & KÍCH NỔ LÕI AOE cực đại!" },
      { id: "mecha_tier", key: "Alt+3", name: "Đổi Bậc Cơ Giáp", desc: "Xoay nhanh thử 4 bậc Hoàng → Tử → Hắc → Hồng" },
    ],
    ultName: "Triệu Hồi & Nhập Khoang Cơ Giáp",
    ultDesc: "Giáng Cơ Giáp khổng lồ xuống chiến trường gây choáng AOE + thanh Giáp Hull hấp thụ sát thương.",
  },
  {
    id: "ta_hon",
    name: "Tà Hồn Sư",
    shortName: "Tà Hồn",
    era: "Tà Đạo · Thánh Linh Giáo",
    color: "#e83b5a",
    accent: "#ff90a8",
    resourceName: "Tà Khí (Tâm Ma ≥80%) & Oán Niệm",
    summary: "Thôn Phệ tàn hồn tăng tốc tu luyện & hút máu cực mạnh. Quá 80% Tà Khí kích Ma Hóa Bạo Tẩu & Lệnh Truy Nã!",
    defaultVohon: "u_minh_linh_mieu",
    radar: { burst: 98, survive: 62, mobility: 82, speed: 100, difficulty: 92 },
    actions: [
      { id: "hide_evil", key: "Alt+1", name: "Ẩn / Lộ Tà Khí", desc: "Ngụy trang Chính Đạo (an toàn trong thành) hoặc giải phóng sát khí" },
      { id: "devour", key: "Alt+2", name: "Thôn Phệ Tàn Hồn", desc: "Hút oán hồn quanh thân: hồi 15% HP, +2 Oán Niệm, +24 Tà Khí, +75% XP ảo" },
      { id: "calm_mind", key: "Alt+3", name: "Trấn Tâm Xả Tà", desc: "Áp chế Tâm Ma: giảm ngay 40 Tà Khí & tạm tắt Ma Hóa" },
    ],
    ultName: "Tà Hồn Ma Hóa (Bạo Tẩu)",
    ultDesc: "+45% Công, +22% Hút máu, nhưng tự rút 2.5% HP/s & phát Lệnh Truy Nã Chính–Tà!",
  },
  {
    id: "the_tu",
    name: "Thể Tu / Huyết Mạch",
    shortName: "Thể Tu",
    era: "Đấu La 3 · Kim Long Vương / Bản Thể",
    color: "#ffd147",
    accent: "#fff1a8",
    resourceName: "Khí Huyết & 18 Tầng Phong Ấn",
    summary: "Cận chiến không lệ thuộc hồn hoàn, canh Kim Cang Phản Chấn (Parry) phản sát thương & phá 18 Tầng Phong Ấn!",
    defaultVohon: "lam_dien_ba_vuong_long",
    radar: { burst: 94, survive: 95, mobility: 80, speed: 76, difficulty: 84 },
    actions: [
      { id: "parry_stance", key: "Alt+1", name: "Kim Cang Phản Chấn", desc: "Mở cửa sổ Parry 1.4s: đỡ 80% dmg, Choáng ngược & phản kích vượt cấp!" },
      { id: "break_seal", key: "Alt+2", name: "Phá Giải Phong Ấn", desc: "Phá thêm +1 tầng Phong Ấn Huyết Mạch (1 → 18) tăng sức mạnh trực tiếp" },
      { id: "dragon_claw", key: "Alt+3", name: "Kim Long Khủng Trảo", desc: "Tiêu 30 Khí Huyết tung trảo khí phá giáp diện rộng phía trước" },
    ],
    ultName: "Long Thần Biến (Bá Thể)",
    ultDesc: "Vảy Kim Long phủ toàn thân 12s: Miễn khống chế, +50% Công cận chiến & sóng chấn động!",
  },
];

export interface PathProtoState {
  gender: GenderId;
  path: CultivationPathId;
  /** Tài nguyên chính (0..100): Linh Lực / Nhiệt Năng / Cộng Hưởng / Năng Lượng Lõi / Tà Khí / Khí Huyết */
  res: number;
  resMax: number;
  /** Siêu trạng thái R đang bật (giây còn lại; 0 = tắt) */
  ultT: number;
  ultMax: number;
  // Riêng từng nhánh
  twinSlot: 0 | 1;            // Hồn Sư: 0 = Chủ đạo, 1 = Song sinh
  twinVohon: string;          // Hồn Sư: mã võ hồn thứ 2
  spiritActive: boolean;      // Hồn Sư: Hồn Linh đang đồng hành
  spiritX: number;
  spiritY: number;

  honDaoKit: HonDaoKit;       // Hồn Đạo: 0..3
  overheatT: number;          // Hồn Đạo: giây bị khóa Quá Tải
  overclock: boolean;         // Hồn Đạo: đang ở Vùng Quá Áp Vàng 70..90%
  turretT: number;            // Hồn Đạo: thời gian còn lại của Pháo Đài
  turretX: number;
  turretY: number;

  armorTier: ArmorTier;       // Đấu Khải: 1..4 Tự
  armorTitle: string;         // Đấu Khải: tên tự đặt
  halfFistReady: boolean;     // Đấu Khải: đòn kế được buff Bán Khải Quyền

  mechaTier: MechaTier;       // Cơ Giáp: 0..3 (Hoàng→Hồng)
  mechaActive: boolean;       // Cơ Giáp: đang lái Cơ Giáp khổng lồ
  mechaHull: number;
  mechaHullMax: number;
  ejectInvT: number;          // Cơ Giáp: miễn thương sau Eject

  evilHidden: boolean;        // Tà Hồn: đang Ẩn Tà Khí
  evilStacks: number;         // Tà Hồn: tầng Oán Niệm 0..10
  wanted: boolean;            // Tà Hồn: đang bị phát Lệnh Truy Nã
  berserk: boolean;           // Tà Hồn: đang Tâm Ma Bạo Tẩu
  devourXpBonus: number;      // Tà Hồn: tổng XP bonus ảo tích được khi test

  bloodline: BloodlineId;     // Thể Tu: dòng huyết mạch
  seals: number;              // Thể Tu: 1..18 tầng Phong Ấn
  parryT: number;             // Thể Tu: cửa sổ Phản Chấn còn lại
  parryCount: number;         // Thể Tu: số lần Parry thành công
  // Sandbox Dev v2.0: Combo 3 nhịp + 4 kỹ năng Q/E/C/V + Phản ứng Trạng thái
  comboStep: 0 | 1 | 2 | 3;
  comboT: number;
  skillCds: [number, number, number, number];
  ultCd: number;
  perfectParryCount: number;
  reactionCount: number;
}

export function pathDefOf(id: CultivationPathId): CultivationPathDef {
  return CULTIVATION_PATHS.find((p) => p.id === id) ?? CULTIVATION_PATHS[0];
}

export function isPathId(v: unknown): v is CultivationPathId {
  return typeof v === "string" && CULTIVATION_PATHS.some((p) => p.id === v);
}

export function createInitialPathState(x = 0, y = 0): PathProtoState {
  return {
    gender: "male",
    path: "hon_su",
    res: 60,
    resMax: 100,
    ultT: 0,
    ultMax: 12,
    twinSlot: 0,
    twinVohon: "hao_thien_chuy",
    spiritActive: true,
    spiritX: x - 24,
    spiritY: y - 16,
    honDaoKit: 1,
    overheatT: 0,
    overclock: false,
    turretT: 0,
    turretX: x,
    turretY: y,
    armorTier: 4,
    armorTitle: "Kim Long Nguyệt Vũ",
    halfFistReady: false,
    mechaTier: 3,
    mechaActive: false,
    mechaHull: 0,
    mechaHullMax: MECHA_TIERS[3].hull,
    ejectInvT: 0,
    evilHidden: false,
    evilStacks: 0,
    wanted: false,
    berserk: false,
    devourXpBonus: 0,
    bloodline: "kim_long",
    seals: 9,
    parryT: 0,
    parryCount: 0,
    comboStep: 0,
    comboT: 0,
    skillCds: [0, 0, 0, 0],
    ultCd: 0,
    perfectParryCount: 0,
    reactionCount: 0,
  };
}
