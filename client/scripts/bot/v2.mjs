// Kiểm thử tích hợp Game Design v2 (BOT_ONLY=v2):
// - REST Đa Nhân Vật 3 ô (/api/chars, /api/chars/create, /api/chars/select, /api/chars/repath, /api/chars/delete)
// - Đồng bộ công khai 4 byte (path, pathForm, pathTier, pvpFlag) trên MapRoom
// - Chính–Tà Opt-in (Hộ Đạo Sứ hồi 60s, Tà Hồn Truy Nã & chống lách Ẩn Tà Khí khi Bạo Tẩu)
// - Chống spam hồi chiêu kỹ năng Con Đường ở server
import { Client } from "colyseus.js";
import { WS, PASS, RUN, post, ok, waitFor, sleep } from "./lib.mjs";

export async function v2Test() {
  console.log("\n=== Nhóm v2: Đa Nhân Vật 3 ô, 6 Con Đường & Chính–Tà Opt-in ===");
  const accName = `BotV2_${RUN}`;
  const login = await post("/api/login", { name: accName, password: PASS });
  ok(login.status === 200 && !!login.token, "v2: đăng nhập tài khoản mới thành công");
  const token = login.token;

  // Hoàn tất bước ngoại hình + thức tỉnh tối thiểu để đủ điều kiện vào MapRoom
  const lk = await post("/api/looks", { token, sex: 0, hair: 0, hairCol: 0, outfitCol: 0, skin: 0 });
  ok(lk.status === 200, "v2: tạo ngoại hình ban đầu -> 200");
  const aw = await post("/api/awaken", { token, vohon: "u_minh_linh_mieu" });
  ok(aw.status === 200, "v2: thức tỉnh võ hồn nền -> 200");

  // 1. Kiểm tra danh sách nhân vật: tài khoản đã thức tỉnh tự được nâng cấp thành Ô #1 (Hồn Sư Truyền Thống)
  const list0 = await post("/api/chars", { token });
  ok(list0.status === 200 && list0.maxSlots === 3 && list0.chars?.length === 1 && list0.chars[0].slot === 1 && list0.chars[0].path === "hon_su",
    "v2: /api/chars tự backfill Ô #1 Hồn Sư Truyền Thống (maxSlots = 3)");
  const char1Id = list0.chars[0].id;

  // 2. Tạo thêm Ô #2 & Ô #3 với Giới tính & Con Đường khác nhau
  const c2 = await post("/api/chars/create", { token, slot: 2, name: `DauKhai_${RUN}`, gender: "female", path: "dau_khai" });
  ok(c2.status === 200 && c2.char?.slot === 2 && c2.char?.gender === "female", "v2: tạo Ô #2 Đấu Khải Nữ");

  const c3 = await post("/api/chars/create", { token, slot: 3, name: `TaHon_${RUN}`, gender: "male", path: "ta_hon" });
  ok(c3.status === 200 && c3.char?.slot === 3 && c3.char?.path === "ta_hon", "v2: tạo Ô #3 Tà Hồn Nam");

  // Chặn vượt 3 ô & dữ liệu sai
  const badSlot = await post("/api/chars/create", { token, slot: 4, name: `Vuot_${RUN}`, gender: "male", path: "the_tu" });
  ok(badSlot.status === 409, "v2: tạo ô #4 vượt trần -> 409");
  const dupSlot = await post("/api/chars/create", { token, slot: 1, name: `Trung_${RUN}`, gender: "male", path: "the_tu" });
  ok(dupSlot.status === 409, "v2: tạo trùng ô #1 -> 409");
  const badPath = await post("/api/chars/create", { token, slot: 1, name: `SaiDao_${RUN}`, gender: "male", path: "khong_ton_tai" });
  ok(badPath.status === 400, "v2: tạo con đường lạ -> 400");

  // 3. Trùng Tu Chuyển Đạo miễn phí 1 lần (≤ Lv.30) cho Ô #2: dau_khai -> co_giap
  const rp1 = await post("/api/chars/repath", { token, charId: c2.char.id, path: "co_giap" });
  ok(rp1.status === 200 && rp1.char?.path === "co_giap" && rp1.char?.repathUsed === true, "v2: Trùng Tu Ô #2 sang Cơ Giáp Sư -> 200");
  const rp2 = await post("/api/chars/repath", { token, charId: c2.char.id, path: "the_tu" });
  ok(rp2.status === 409, "v2: Trùng Tu lần 2 bị chặn -> 409");

  // 4. Chọn Ô #3 (Tà Hồn Sư) vào phòng thật -> kiểm tra đồng bộ PlayerState & anti-cheat Truy Nã
  const sel3 = await post("/api/chars/select", { token, charId: c3.char.id });
  ok(sel3.status === 200 && sel3.activeCharId === c3.char.id, "v2: chọn Ô #3 Tà Hồn Sư");

  const roomTa = await new Client(WS).joinOrCreate("map", { token, mapId: "thanh_hon_thon" });
  let pathState = null;
  roomTa.onMessage("path", (m) => { if (m?.k === "state") pathState = m; });
  await waitFor(() => roomTa.state?.players?.get(roomTa.sessionId)?.path === 4, 3000);
  const pTa = roomTa.state.players.get(roomTa.sessionId);
  ok(pTa?.path === 4, `v2: MapRoom đồng bộ PlayerState.path = 4 (ta_hon), thực tế ${pTa?.path}`);

  // Tà Hồn Sư không được bật cờ Hộ Đạo Sứ (pvpFlag vẫn = 0)
  roomTa.send("path", { op: "pvp", on: true });
  await sleep(250);
  ok(pTa.pvpFlag === 0, "v2: Tà Hồn Sư bị chặn bật cờ Hộ Đạo Sứ");

  // Bật Ult Tà Hồn -> pathForm = 4 (BERSERK) & pvpFlag = 2 (WANTED)
  roomTa.send("path", { op: "ult" });
  await waitFor(() => pTa.pathForm === 4 && pTa.pvpFlag === 2, 2000);
  ok(pTa.pathForm === 4 && pTa.pvpFlag === 2, "v2: Ult Tà Hồn bật Ma Hóa (form=4) & Truy Nã (pvpFlag=2)");

  // Chống lách Truy Nã: đang Bạo Tẩu gửi act slot 1 (Ẩn Tà Khí) phải bị chặn, vẫn giữ wanted!
  roomTa.send("path", { op: "act", slot: 1 });
  await sleep(250);
  ok(pTa.pvpFlag === 2, "v2: chống gian lận — không thể Ẩn Tà Khí xóa Truy Nã khi đang Bạo Tẩu");
  await roomTa.leave();

  // 5. Chọn Ô #1 (Hồn Sư Nam) vào phòng thật -> bật cờ Hộ Đạo Sứ trong thành -> kiểm tra hồi 60s
  const sel1 = await post("/api/chars/select", { token, charId: char1Id });
  ok(sel1.status === 200 && sel1.activeCharId === char1Id, "v2: chọn Ô #1 Hồn Sư Truyền Thống");
  const roomHs = await new Client(WS).joinOrCreate("map", { token, mapId: "thanh_hon_thon" });
  const fxKinds = [];
  roomHs.onMessage("path", (m) => {
    if (m?.k === "state") pathState = m;
    else if (m?.k === "fx" && typeof m.kind === "string") fxKinds.push(m.kind);
  });
  await waitFor(() => roomHs.state?.players?.get(roomHs.sessionId)?.path === 0, 3000);
  const pHs = roomHs.state.players.get(roomHs.sessionId);
  ok(pHs?.path === 0 && pHs?.pvpFlag === 0, "v2: Hồn Sư vào phòng có path=0, pvpFlag=0 (PvE hòa bình)");

  // Kiểm thử hệ thống Chiến đấu 6 Đạo v2 đồng bộ vào MapRoom: Combo 3 nhịp + Skill slot 1 (Q) + hồi chiêu thật + FX
  roomHs.send("path", { op: "combo" });
  await waitFor(() => (pathState?.comboStep ?? 0) === 1 && fxKinds.includes("combo"), 2000);
  ok(pathState?.comboStep === 1 && fxKinds.includes("combo"), "v2: MapRoom xử lý op=combo bước 1 & phát path fx");

  roomHs.send("path", { op: "skill", slot: 1 });
  await waitFor(() => (pathState?.skillCds?.[0] ?? 0) > 0 && fxKinds.includes("skill"), 2000);
  ok((pathState?.skillCds?.[0] ?? 0) > 1 && fxKinds.includes("skill"), "v2: MapRoom xử lý op=skill (Q), đặt hồi chiêu thật & phát path fx");

  roomHs.send("path", { op: "pvp", on: true });
  await waitFor(() => pHs.pvpFlag === 1, 2000);
  ok(pHs.pvpFlag === 1, "v2: bật cờ Hộ Đạo Sứ trong thành -> pvpFlag=1");

  // Thử tắt ngay lập tức -> phải bị chặn bởi hồi 60s
  roomHs.send("path", { op: "pvp", on: false });
  await sleep(250);
  ok(pHs.pvpFlag === 1 && (pathState?.pvpToggleCd ?? 0) > 30, "v2: chống spam cờ PvP — không thể tắt ngay trong 60s");
  await roomHs.leave();

  // 6. Xóa mềm Ô #3 giải phóng ô
  const del3 = await post("/api/chars/delete", { token, charId: c3.char.id });
  ok(del3.status === 200 && del3.chars?.length === 2, "v2: xóa mềm Ô #3 giải phóng ô thành công (còn 2 nhân vật)");
}
