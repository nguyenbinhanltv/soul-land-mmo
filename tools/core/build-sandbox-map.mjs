// Sinh bản đồ Phòng Sandbox Dev v2.0 — "Vạn Đạo Diễn Võ Trường" (100×80 ô, 6 phân khu rộng thoáng + Minimap PNG).
// Bản đồ này KHÔNG nằm trong MAPS (shared/data.ts); chỉ server bật DEV_SANDBOX=1 mới nạp được.
// Chạy lại khi sửa bố cục: node tools/core/build-sandbox-map.mjs
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Img, encodePng } from "../assets/shared/lib.mjs";

const ROOT = path.resolve(fileURLToPath(new URL("../../", import.meta.url)));
const OUT = path.join(ROOT, "shared", "assets", "phong_tap_dev.json");
const MINI_OUT = path.join(ROOT, "shared", "assets", "mini", "phong_tap_dev.png");
const MW = 100, MH = 80, TILE = 16;

// Bảng GID thống nhất với SANDBOX_MAP_SET trong client/src/isoMap.ts:
// Ground (chỉ GID 9 = nước hồ là collides):
//  1=co, 2=co_rung, 3=co_hoa, 4=dat_lang, 5=pho_da, 6=san_da_co, 7=duong_dat, 8=da_cuoi_cung,
//  9=nuoc_ho (SOLID), 10=duong_luu_ly (cầu đi được), 11=tuyet, 12=cat_trang, 13=la_do,
//  16=san_da_loi, 25=reu_phat_quang_loi, 26=cat_dau_truong, 33=bang_nut, 34=suoi_nong
// Trees / Props / Buildings:
//  14=roof, 15=wall, 17=cay_la_rong, 18=thong_tuyet, 19=cay_hoa_anh_dao, 20=cay_thu_do, 28=bui_hoa_nhiet_doi (xuyên),
//  30=lua_trai, 31=lo_lua_dong, 32=lo_ren_lang, 35=cot_den_do, 36=cot_co_do_vang, 37=dai_phun_nuoc,
//  38=sen_phat_sang (xuyên), 39=co_thu_phat_quang, 40=bang_tinh, 41=tinh_the_tim,
//  42=thao_truong_coc_tap, 43=thao_truong_gia_vu_khi, 44=cau_go_ngang (xuyên),
//  --- 6 Vật thể kiến trúc độc quyền Sandbox Dev v2.0 ---
//  45=sb_gate_vandao (Cổng Tam Quan Vạn Đạo, SOLID)
//  46=sb_pillar_dao (Trụ Trận Pháp Vạn Đạo, SOLID + glow)
//  47=sb_mecha_pad (Bệ Bảo Dưỡng Cơ Giáp, đi xuyên trên mặt bệ!)
//  48=sb_forge_armor (Lò Đoán Tạo Đấu Khải, SOLID + glow)
//  49=sb_altar_blood (Huyết Đàn Thánh Linh, SOLID + glow)
//  50=sb_ginkgo_gold (Cây Ngân Hạnh Kim Quang, SOLID + glow)
const SOLID_GIDS = [
  9, 14, 15, 17, 18, 19, 20, 30, 31, 32, 35, 36, 37, 39, 40, 41, 42, 43,
  45, 46, 48, 49, 50,
];

const ground = new Array(MW * MH).fill(1);
const trees = new Array(MW * MH).fill(0);
const canopy = new Array(MW * MH).fill(0);

const idx = (x, y) => y * MW + x;
const inB = (x, y) => x >= 0 && y >= 0 && x < MW && y < MH;
const fillG = (x0, y0, x1, y1, g) => {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (inB(x, y)) ground[idx(x, y)] = g;
};
const fillT = (x0, y0, x1, y1, g) => {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (inB(x, y)) trees[idx(x, y)] = g;
};
const setT = (x, y, g) => { if (inB(x, y)) trees[idx(x, y)] = g; };

// 1. Viền bản đồ 2 lớp cây bao quanh (rừng cổ thụ xen kẽ ngân hạnh vàng)
for (let x = 0; x < MW; x++) {
  setT(x, 0, 17); setT(x, 1, x % 9 === 0 ? 50 : 17);
  setT(x, MH - 1, 17); setT(x, MH - 2, x % 9 === 0 ? 50 : 17);
}
for (let y = 0; y < MH; y++) {
  setT(0, y, 17); setT(1, y, y % 9 === 0 ? 50 : 17);
  setT(MW - 1, y, 17); setT(MW - 2, y, y % 9 === 0 ? 50 : 17);
}

// 2. Đại lộ chữ thập & vành đai kết nối 6 phân khu (rộng 4 ô, lát đường lưu ly & đá cổ)
fillG(48, 3, 51, 76, 5); // Trục Bắc - Nam xuyên Khu 0 <-> Khu 4
fillG(3, 28, 96, 31, 5); // Trục Tây - Đông xuyên Khu 1 <-> Khu 0 <-> Khu 2
fillG(17, 26, 20, 48, 7); // Lối nối Khu 1 <-> Khu 3
fillG(79, 26, 82, 48, 7); // Lối nối Khu 2 <-> Khu 5
fillG(32, 58, 68, 61, 7); // Trục Nam nối Khu 3 <-> Khu 4 <-> Khu 5

// 3. KHU 0 (F1): QUẢNG TRƯỜNG VẠN ĐẠO — Spawn, Safe Zone, 6 Trụ Đạo & 8 NPC (x: 36..63, y: 18..40)
fillG(36, 18, 63, 40, 3);  // viền cỏ hoa
fillG(38, 20, 61, 38, 8);  // nền đá cuội cung sáng
fillG(41, 22, 58, 36, 5);  // quảng trường bạch ngọc rộng thoáng (tâm spawn 49..50, 28..29)
fillG(47, 26, 52, 31, 10); // đài lưu ly trung tâm đặt điểm spawn cực kỳ thoáng
// Cổng Tam Quan Vạn Đạo ở lối Bắc + 4 Cây Ngân Hạnh Kim Quang 4 góc
setT(50, 19, 45); // Cổng Tam Quan Vạn Đạo
setT(38, 20, 50); setT(61, 20, 50); setT(38, 38, 50); setT(61, 38, 50);
// 6 Trụ Trận Pháp Vạn Đạo xếp đối xứng vòng ngoài (chừa trọn tâm 44..55 trống 100%)
setT(42, 22, 46); setT(57, 22, 46);
setT(39, 29, 46); setT(60, 29, 46);
setT(42, 36, 46); setT(57, 36, 46);
// Lò Đoán Tạo Đấu Khải phía Tây & Huyết Đàn Thánh Linh phía Đông
setT(40, 25, 48);
setT(59, 25, 49);
// 4 đèn lồng khí linh & đài phun nước nam quảng trường
setT(45, 22, 35); setT(54, 22, 35); setT(45, 36, 35); setT(54, 36, 35);
setT(50, 37, 37);

// 4. KHU 1 (F2): LÔI ĐÀI BÁT QUÁI — Smart Dummies, Boss 3 Pha & Vạch Đo Cự Ly (x: 4..32, y: 4..26)
fillG(4, 4, 32, 26, 6);    // sân đá cổ rộng
fillG(8, 7, 28, 23, 26);   // sàn cát đấu trường trung tâm (tâm lôi đài: 18, 15)
fillG(16, 13, 20, 17, 8);  // tâm lôi đài nổi bật
setT(5, 5, 36); setT(31, 5, 36); setT(5, 25, 36); setT(31, 25, 36); // 4 cột cờ đỏ vàng
setT(6, 7, 42); setT(6, 9, 43); // cọc tập + giá vũ khí
setT(30, 15, 31); setT(6, 15, 31); // 2 lò lửa đồng hai cánh

// 5. KHU 2 (F3): ĐẤU TRƯỜNG LIÊN HOÀN — Combo, Status Reactions, Parry & Puppet PvP (x: 67..95, y: 4..26)
fillG(67, 4, 95, 26, 16);  // sàn đá lõi tương phản cực rõ với VFX
fillG(71, 7, 91, 23, 8);   // võ đài trung tâm (tâm: 81, 15)
setT(68, 5, 41); setT(94, 5, 41); setT(68, 25, 41); setT(94, 25, 41); // 4 tinh thể tím phát sáng
setT(81, 5, 49); // Huyết Đàn Thánh Linh biểu tượng đối kháng Chính-Tà

// 6. KHU 3 (F4): TRƯỜNG ĐUA KHINH CÔNG — Vật Lý, Dash, Va Chạm, Cầu Ngọc (x: 4..32, y: 46..75)
fillG(4, 46, 32, 75, 6);
// 6a. Khe hẹp 1 / 2 / 3 ô (y=50)
fillT(6, 50, 29, 50, 15);
setT(10, 50, 0);
setT(15, 50, 0); setT(16, 50, 0);
setT(22, 50, 0); setT(23, 50, 0); setT(24, 50, 0);
// 6b. Góc chữ L & dãy cột 1×1 test MOVE_NUDGE (y=54..58)
fillT(7, 54, 12, 54, 15);
fillT(12, 54, 12, 58, 15);
setT(16, 56, 15); setT(20, 56, 15); setT(24, 56, 15); setT(28, 56, 15);
// 6c. Tường chặn Lướt + bụi mềm xuyên qua (y=62)
fillT(7, 62, 16, 62, 15);
for (const bx of [19, 21, 23, 25, 27]) setT(bx, 62, 28);
// 6d. Sông linh đàm (y=68..70) + 2 cầu lưu ly/gỗ đi qua được
fillG(5, 68, 31, 70, 9);
fillG(12, 68, 14, 70, 10); setT(13, 69, 44);
fillG(23, 68, 25, 70, 10); setT(24, 69, 44);

// 7. KHU 4 (F5): BỆ THỬ CƠ GIÁP & ĐẤU KHẢI + SÂN KHẤU 8 HƯỚNG (x: 37..62, y: 46..75)
fillG(37, 46, 62, 75, 16); // nền đá lõi tối tôn sáng Cơ Giáp & VFX
fillG(42, 51, 57, 68, 5);  // sân trình diễn rộng 16×18 ô
setT(50, 59, 47);          // Bệ Bảo Dưỡng Cơ Giáp (đi xuyên được — đứng ngay giữa bệ để gọi Hồng Cấp Thần Cơ!)
setT(42, 51, 46); setT(57, 51, 46); setT(42, 68, 46); setT(57, 68, 46); // 4 trụ ánh sáng sân khấu
setT(39, 59, 48);          // Lò Đoán Tạo Đấu Khải cạnh sân khấu

// 8. KHU 5 (F6): TỨ QUÝ LINH VIÊN — 8 Biome, Ánh Sáng 24h, Occlusion & 7 Prop Động (x: 67..95, y: 46..75)
const strips = [2, 11, 12, 13, 16, 25, 33, 34];
strips.forEach((g, i) => fillG(68 + i * 3, 47, 70 + i * 3, 55, g));
setT(69, 48, 17); setT(72, 48, 18); setT(75, 48, 19); setT(78, 48, 20);
setT(81, 48, 39); setT(84, 48, 50); setT(87, 48, 40); setT(90, 48, 41);
// Nhà 3D test Occlusion & ánh cửa ban đêm (x: 69..74, y: 59..63)
fillG(67, 57, 95, 75, 4);
fillT(69, 59, 74, 61, 14);
fillT(69, 62, 74, 62, 15);
// Trưng bày đủ 7 prop động `_clip` + phát sáng (y=60)
setT(77, 60, 30); setT(79, 60, 31); setT(81, 60, 32);
setT(83, 60, 35); setT(85, 60, 36); setT(87, 60, 37);
// Hồ sen phát sáng 32 khung (x: 78..92, y: 67..72)
fillG(78, 67, 92, 72, 9);
for (const sx of [80, 83, 86, 89]) setT(sx, 69, 38);
setT(76, 68, 50); setT(93, 68, 50); // 2 cây Ngân Hạnh Vàng soi bóng xuống hồ

// 9. Object layer (spawn rộng giữa Khu 0, safe zone Khu 0, zone săn count=0, 8 NPC sắp vòng cung thoáng)
let oid = 1;
const rectObj = (name, type, tx, ty, tw, th, properties = []) => ({
  id: oid++, name, type, x: tx * TILE, y: ty * TILE, width: tw * TILE, height: th * TILE, rotation: 0, visible: true, properties,
});
const npcObj = (id, name, tx, ty) => ({
  id: oid++, name, type: "npc", point: true, x: tx * TILE + 8, y: ty * TILE + 8, width: 0, height: 0, rotation: 0, visible: true,
  properties: [{ name: "npc", type: "string", value: id }],
});

const objects = [
  rectObj("Quảng Trường Vạn Đạo", "spawn", 49, 28, 3, 3),
  rectObj("Khu An Toàn (Khu 0)", "safe", 36, 18, 28, 23),
  rectObj("Vạn Đạo Diễn Võ Trường", "zone", 3, 3, MW - 6, MH - 6, [
    { name: "hint", type: "string", value: "Phòng Sandbox Dev v2.0 — tự do kiểm thử 6 Đạo, Combo, Parry & Cơ Giáp" },
    { name: "weights", type: "string", value: "1,0,0,0,0" },
    { name: "count", type: "int", value: 0 },
    { name: "beasts", type: "string", value: "nhu_cot_tho_hoang:1,phong_lang:1" },
    { name: "years", type: "string", value: "100-10000" },
  ]),
  // 8 NPC xếp hình vòng cung rộng quanh Khu 0 & các khu chuyên môn (chừa tâm 45..54 trống hoàn toàn!)
  npcObj("dai_su", "Ngọc Tiểu Cương (Hướng Dẫn & Quest)", 50, 23),
  npcObj("lo_ren", "Thần Tượng Đấu Khải (Lâu Cao)", 43, 25),
  npcObj("tho_may", "Viện Trưởng Hồn Đạo (Hiên Tử Văn)", 56, 25),
  npcObj("phat_lan_duc", "Truyền Linh Sứ (Võ Hồn & Hồn Linh)", 43, 33),
  npcObj("su_gia_hao_thien", "Thánh Linh Sứ Giả (6 Đạo & Chính–Tà)", 56, 33),
  npcObj("thuong_nhan", "Thương Nhân Thực Nghiệm", 50, 35),
  npcObj("dau_hon_truong", "Trọng Tài Lôi Đài", 29, 15),
  npcObj("chu_giao_vu_hon_dien", "Chỉ Huy Thần Cơ (Cơ Giáp 4 Bậc)", 43, 59),
];

const tiled = {
  compressionlevel: -1,
  type: "map",
  version: "1.10",
  tiledversion: "1.10.2",
  orientation: "orthogonal",
  renderorder: "right-down",
  infinite: false,
  width: MW,
  height: MH,
  tilewidth: TILE,
  tileheight: TILE,
  nextlayerid: 5,
  nextobjectid: oid,
  layers: [
    { id: 1, name: "ground", type: "tilelayer", data: ground, width: MW, height: MH, opacity: 1, visible: true, x: 0, y: 0 },
    { id: 2, name: "trees", type: "tilelayer", data: trees, width: MW, height: MH, opacity: 1, visible: true, x: 0, y: 0 },
    { id: 3, name: "zones", type: "objectgroup", draworder: "topdown", objects, opacity: 1, visible: true, x: 0, y: 0 },
    { id: 4, name: "canopy", type: "tilelayer", data: canopy, width: MW, height: MH, opacity: 1, visible: true, x: 0, y: 0 },
  ],
  tilesets: [
    {
      firstgid: 1,
      name: "tiles",
      image: "tiles.png",
      imagewidth: 128,
      imageheight: 128,
      tilewidth: TILE,
      tileheight: TILE,
      columns: 8,
      tilecount: 64,
      margin: 0,
      spacing: 0,
      tiles: SOLID_GIDS.map((gid) => ({
        id: gid - 1,
        properties: [{ name: "collides", type: "bool", value: true }],
      })),
    },
  ],
};

writeFileSync(OUT, JSON.stringify(tiled));

// 10. Tự sinh ảnh minimap `shared/assets/mini/phong_tap_dev.png` (200×160 px — hết hẳn 404 minimap!)
const G_COL = {
  1: [72, 118, 62], 2: [52, 92, 50], 3: [92, 134, 76], 4: [142, 118, 86],
  5: [168, 162, 152], 6: [122, 118, 114], 7: [138, 114, 82], 8: [192, 186, 174],
  9: [46, 112, 162], 10: [126, 206, 224], 11: [218, 228, 240], 12: [222, 204, 162],
  13: [158, 72, 54], 16: [68, 66, 92], 25: [58, 146, 132], 26: [204, 174, 122],
  33: [164, 206, 232], 34: [84, 176, 178],
};
const mini = new Img(MW * 2, MH * 2);
for (let y = 0; y < MH; y++) {
  for (let x = 0; x < MW; x++) {
    const g = ground[idx(x, y)], t = trees[idx(x, y)];
    let col = G_COL[g] ?? [72, 118, 62];
    if (t === 15 || t === 14) col = [92, 76, 68];
    else if (t === 50) col = [235, 192, 68];
    else if (t === 45 || t === 46 || t === 48) col = [110, 212, 240];
    else if (t === 49) col = [212, 62, 92];
    else if (t === 47) col = [90, 126, 162];
    else if (t > 0 && t !== 28 && t !== 38 && t !== 44) col = [38, 68, 42];
    for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
      mini.set(x * 2 + dx, y * 2 + dy, [col[0], col[1], col[2], 255]);
    }
  }
}
mkdirSync(path.dirname(MINI_OUT), { recursive: true });
writeFileSync(MINI_OUT, encodePng(mini));

console.log(`[build-sandbox-map] Đã sinh ${path.relative(ROOT, OUT)} (${MW}×${MH} ô, ${objects.length} objects) & ${path.relative(ROOT, MINI_OUT)}`);
