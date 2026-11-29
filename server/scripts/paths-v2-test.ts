// Unit test cho PathManager v2 & Quy tắc Chính–Tà Opt-in an toàn + chống lạm dụng hồi chiêu.
import assert from "node:assert/strict";
import { PATH_RULES, PVP_FLAG, matchOptInPvp, pathIndexOf } from "../src/rooms/paths/index.ts";
import { CULTIVATION_PATHS } from "../../shared/sandboxPaths.ts";
import { STATUS_REACTIONS, activeCombosOf, activeSkillsOf, combatKitOf, matchStatusReaction } from "../../shared/pathSkills.ts";
import { MAPS } from "../../shared/data.ts";
import { MAP_PATH_DROPS, PATH_MATERIALS, decidePathAutoAction, partySynergyBonus, pathMaterialsForMap, pathUpgradeReq } from "../../shared/v2.ts";

// 1. Ánh xạ đủ 6 con đường sang chỉ số uint8 (0..5)
assert.equal(CULTIVATION_PATHS.length, 6);
CULTIVATION_PATHS.forEach((p, i) => assert.equal(pathIndexOf(p.id), i));

// 2. Quy tắc Chính–Tà Opt-in: người chơi PvE (0) TUYỆT ĐỐI không bao giờ là mục tiêu hay bị gank
for (const other of [PVP_FLAG.PVE, PVP_FLAG.GUARDIAN, PVP_FLAG.WANTED]) {
  assert.equal(matchOptInPvp(PVP_FLAG.PVE, other, false, false), false, `PvE không được đánh nhau với flag ${other}`);
  assert.equal(matchOptInPvp(other, PVP_FLAG.PVE, false, false), false, `Flag ${other} không được gank PvE`);
}

// 3. Cùng phe (1x1 hoặc 2x2) không tự đánh nhau ngoài rừng
assert.equal(matchOptInPvp(PVP_FLAG.GUARDIAN, PVP_FLAG.GUARDIAN, false, false), false);
assert.equal(matchOptInPvp(PVP_FLAG.WANTED, PVP_FLAG.WANTED, false, false), false);

// 4. Chỉ Hộ Đạo Sứ (1) <-> Tà Hồn Truy Nã (2) ngoài vùng an toàn và khác tổ đội mới giao chiến được
assert.equal(matchOptInPvp(PVP_FLAG.GUARDIAN, PVP_FLAG.WANTED, false, false), true);
assert.equal(matchOptInPvp(PVP_FLAG.WANTED, PVP_FLAG.GUARDIAN, false, false), true);
assert.equal(matchOptInPvp(PVP_FLAG.GUARDIAN, PVP_FLAG.WANTED, true, false), false, "Cùng tổ đội không đánh nhau");
assert.equal(matchOptInPvp(PVP_FLAG.GUARDIAN, PVP_FLAG.WANTED, false, true), false, "Trong vùng an toàn cấm PvP");

// 5. Bất biến Anti-Cheat hồi chiêu (không thể spam bất tử hay nhấp nháy cờ PvP)
assert(PATH_RULES.pvpToggleCdSec >= 60, "Đổi cờ Hộ Đạo Sứ phải có hồi ≥ 60s");
assert(PATH_RULES.parryCdSec > PATH_RULES.parryWindowSec * 4, "Parry CD phải lớn hơn nhiều cửa sổ Parry");
assert(PATH_RULES.ejectCdSec > PATH_RULES.ejectInvSec * 10, "Eject CD phải chặn spam miễn thương");
assert(PATH_RULES.twinUnlockLv === 50 && PATH_RULES.honLinhUnlockLv === 30, "Mốc Hồn Linh 30 & Song Sinh 50 chuẩn thiết kế");

// 6. Bảng nguyên liệu 6 Đạo & ánh xạ bản đồ phải trỏ đúng mã bản đồ thật trong MAPS
assert.equal(PATH_MATERIALS.length, 6);
const matIds = new Set(PATH_MATERIALS.map((m) => m.id));
for (const [mid, drops] of Object.entries(MAP_PATH_DROPS)) {
  assert(Object.hasOwn(MAPS, mid), `Bản đồ rơi nguyên liệu không tồn tại: ${mid}`);
  for (const d of drops) {
    assert(matIds.has(d.mat), `Nguyên liệu lạ trong MAP_PATH_DROPS.${mid}: ${d.mat}`);
    assert(d.rate > 0 && d.rate <= 1, `Tỉ lệ rơi không hợp lệ: ${d.rate}`);
  }
}
assert(pathMaterialsForMap("hai_than_dao").some((d) => d.mat === "mat_kinh_giao_huyet"), "Hải Thần Đảo phải rơi Kình Giao Tinh Huyết");

// 7. Chính sách Tự Săn an toàn (PathAutoPolicy): Tà Hồn Sư treo máy tự Trấn Tâm ở 72% (trước ngưỡng 80% Tâm Ma!)
const taAuto = decidePathAutoAction({
  path: "ta_hon", level: 40, res: 74, hpPct: 0.9, inCombat: true,
  spiritActive: false, mechaActive: false, overheat: false, actCd: [0, 0, 0], ultCd: 0,
});
assert.deepEqual(taAuto, { kind: "act", slot: 3 }, "Tà Hồn treo Auto phải tự Trấn Tâm xả Tà Khí");

const hdAuto = decidePathAutoAction({
  path: "hon_dao", level: 40, res: 88, hpPct: 0.9, inCombat: true,
  spiritActive: false, mechaActive: false, overheat: false, actCd: [0, 0, 0], ultCd: 0,
});
assert.deepEqual(hdAuto, { kind: "act", slot: 2 }, "Hồn Đạo treo Auto phải tự bật Hộ Tráo xả nhiệt tránh Quá Tải");

const cgAuto = decidePathAutoAction({
  path: "co_giap", level: 50, res: 100, hpPct: 1, inCombat: true,
  spiritActive: false, mechaActive: false, overheat: false, actCd: [0, 0, 0], ultCd: 0,
});
assert.deepEqual(cgAuto, { kind: "ult" }, "Cơ Giáp treo Auto đủ 100 Lõi trong giao chiến phải tự gọi Cơ Giáp");

// 8. Vạn Đạo Cộng Hưởng Tổ Đội & Chi Phí Tiến Hóa Con Đường (Giai đoạn E)
assert.equal(partySynergyBonus(1), 0);
assert.equal(partySynergyBonus(2), 0.10);
assert.equal(partySynergyBonus(3), 0.15);
assert.equal(partySynergyBonus(4), 0.20);
assert.equal(partySynergyBonus(6), 0.20, "Trần Vạn Đạo Cộng Hưởng là +20%");

const dk2 = pathUpgradeReq("dau_khai", 2), dk4 = pathUpgradeReq("dau_khai", 4);
assert(dk2 && dk4 && dk4.honTe > dk2.honTe && dk4.minLevel === 95);
assert.equal(pathUpgradeReq("dau_khai", 5), null);
const cg3 = pathUpgradeReq("co_giap", 3);
assert(cg3 && cg3.minLevel === 90 && cg3.honTe > 0);
assert.equal(pathUpgradeReq("co_giap", 4), null);
const tt18 = pathUpgradeReq("the_tu", 18);
assert(tt18 && tt18.honTe > 0 && pathUpgradeReq("the_tu", 19) === null);

// 9. Bộ Kỹ Năng Chiến Đấu v2 (shared/pathSkills.ts): 6 Đạo × (3 Combo + 4 Kỹ năng Q/E/C/V + 2 Bị động + 1 Ult) + Cơ Giáp 2 bộ + 4 Phản ứng
for (const p of CULTIVATION_PATHS) {
  const kit = combatKitOf(p.id);
  assert.equal(kit.combos.length, 3, `${p.id} phải có đủ 3 nhịp combo`);
  assert.equal(kit.skills.length, 4, `${p.id} phải có đủ 4 kỹ năng Q/E/C/V`);
  assert.deepEqual(kit.skills.map((s) => s.key), ["Q", "E", "C", "V"], `${p.id} phím kỹ năng chuẩn Q/E/C/V`);
  assert.equal(kit.passives.length, 2, `${p.id} phải có đủ 2 nội tại`);
  assert(kit.ult.dmgMult >= 0 && kit.ult.name.length > 0, `${p.id} phải có Tuyệt kỹ R hợp lệ`);
}
const pilotSkills = activeSkillsOf("co_giap", false);
const mechaSkills = activeSkillsOf("co_giap", true);
assert.notEqual(pilotSkills[0].id, mechaSkills[0].id, "Cơ Giáp Sư khi nhập khoang phải đổi sang bộ 4 kỹ năng Cơ Giáp");
assert.notEqual(activeCombosOf("co_giap", false)[0].name, activeCombosOf("co_giap", true)[0].name, "Cơ Giáp Sư phải có chuỗi combo riêng khi lái Cơ Giáp");
assert.equal(STATUS_REACTIONS.length, 4, "Phải có đủ 4 Phản ứng Trạng thái lõi");
assert.equal(matchStatusReaction(new Set(["resonant"]), "twin_swap")?.id, "spirit_detonate");
assert.equal(matchStatusReaction(new Set(["shocked"]), "overclock")?.id, "short_circuit");
assert.equal(matchStatusReaction(new Set(["bleed"]), "evil_burst")?.id, "blood_burst");
assert.equal(matchStatusReaction(new Set(["armor_break"]), "heavy_strike")?.id, "shatter");

console.log("✓ paths-v2-test: PASS (6 Đạo, Bộ Kỹ Năng v2, Chính–Tà Opt-in, Anti-Cheat, Nguyên liệu, Auto, Vạn Đạo Cộng Hưởng & Tiến Hóa)");
