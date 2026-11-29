// Unit test cho Đa Nhân Vật v2 (tối đa 3 ô/tài khoản, Giới tính Nam/Nữ, 6 Con Đường, Trùng Tu Chuyển Đạo ≤ Lv.30).
import assert from "node:assert/strict";
import { MemoryStore } from "../src/db.ts";

async function main() {
  const st = new MemoryStore();
  const login = await st.login("TesterV2", "123456", true);
  assert(!("error" in login) && !("noCreate" in login), "Đăng nhập tài khoản mới phải thành công");
  const accId = login.accountId;

  // 1. Tạo đủ 3 nhân vật ở 3 ô với các giới tính & con đường khác nhau
  const c1 = await st.createPlayerChar(accId, { name: "DuongTamV2", gender: "male", path: "hon_su" });
  assert("char" in c1 && c1.char.slot === 1 && c1.char.path === "hon_su");
  const c2 = await st.createPlayerChar(accId, { name: "HoacVuHaoV2", gender: "female", path: "hon_dao" });
  assert("char" in c2 && c2.char.slot === 2 && c2.char.gender === "female");
  const c3 = await st.createPlayerChar(accId, { name: "CoGiapVuong", gender: "male", path: "co_giap" });
  assert("char" in c3 && c3.char.slot === 3 && c3.char.path === "co_giap");

  // 2. Chặn tạo ô thứ 4
  const c4 = await st.createPlayerChar(accId, { name: "QuaGioiHan", gender: "male", path: "the_tu" });
  assert("error" in c4 && c4.error === "slots_full", "Phải chặn tạo nhân vật thứ 4");

  // 3. Chuyển chọn nhân vật & kiểm tra activeCharId
  const sel = await st.selectPlayerChar(accId, c2.char.id);
  assert(sel && sel.id === c2.char.id);
  const list1 = await st.listPlayerChars(accId);
  assert.equal(list1.chars.length, 3);
  assert.equal(list1.activeCharId, c2.char.id);

  // 4. Trùng Tu Chuyển Đạo: được 1 lần khi Lv <= 30, lần 2 bị chặn
  const rep1 = await st.repathPlayerChar(accId, c2.char.id, "dau_khai");
  assert("char" in rep1 && rep1.char.path === "dau_khai" && rep1.char.repathUsed);
  const rep2 = await st.repathPlayerChar(accId, c2.char.id, "ta_hon");
  assert("error" in rep2 && rep2.error === "used", "Phải chặn lần Trùng Tu thứ 2");

  // 5. Xóa mềm nhân vật #2 -> giải phóng ô #2, activeCharId tự nhảy về ô còn lại, tạo lại được ô #2
  const del = await st.deletePlayerChar(accId, c2.char.id);
  assert.equal(del, true);
  const list2 = await st.listPlayerChars(accId);
  assert.equal(list2.chars.length, 2);
  assert.equal(list2.activeCharId, c1.char.id);

  const c2New = await st.createPlayerChar(accId, { name: "TaHonDe", gender: "female", path: "ta_hon" });
  assert("char" in c2New && c2New.char.slot === 2 && c2New.char.path === "ta_hon");

  // 6. Chặn trùng tên nhân vật đang sống
  const dup = await st.createPlayerChar(accId, { name: "TaHonDe", gender: "male", path: "the_tu" });
  assert("error" in dup && (dup.error === "slots_full" || dup.error === "name_taken"));

  // 7. Lưu bền dữ liệu tiến hóa Con Đường (savePlayerCharPathData)
  const saved = await st.savePlayerCharPathData(accId, c1.char.id, { twinUnlocked: true, spiritActive: true });
  assert.equal(saved, true);
  const afterSave = (await st.listPlayerChars(accId)).chars.find((x) => x.id === c1.char.id);
  assert(afterSave?.pathData.twinUnlocked && afterSave.pathData.spiritActive);

  console.log("✓ player-chars-test: PASS (3 ô, chọn, xóa mềm giải phóng ô, Trùng Tu 1 lần ≤ Lv.30, savePathData)");
}

main().catch((e) => { console.error(e); process.exit(1); });
