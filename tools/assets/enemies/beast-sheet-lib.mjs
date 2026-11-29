// Dùng chung cho đường làm hoạt ảnh vẽ thật của hồn thú (#688, docs/art/hon-thu-hoat-anh.md): bố cục tờ ảnh
// ChatGPT / Codex, thông tin loài, tên hướng / hoạt ảnh. Công cụ: beast-sheet-prompt / -cut / -preview / -fake.mjs.
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { ROOT, SPRITES, MANIFEST, ISO_BEAST_SIZES, ISO_DIRS } from "../shared/lib.mjs";

/** 5 hướng vẽ thật (sw / w / nw lật ngang se / e / ne, như ISO_FLIP). */
export const DIRS = ISO_DIRS;
export const DIR_VI = { s: "nam", se: "đông-nam", e: "đông", ne: "đông-bắc", n: "bắc" };
/** Hoạt ảnh và số khung (thứ tự cố định). */
export const ANIMS = [["idle", 4], ["walk", 6], ["attack", 6], ["hurt", 2], ["die", 4]];
export const ANIM_VI = { idle: "đứng", walk: "đi", attack: "đánh", hurt: "trúng đòn", die: "chết" };
export const FRAMES = Object.fromEntries(ANIMS);
/** Số cột của mọi tờ và sheet game (= số khung dài nhất). */
export const COLS = 6;
/** Hàng trong khối một hướng: mỗi dải một hàng; đứng + trúng đòn chung hàng để ô gần vuông. */
export const BANDS = [["idle", "hurt"], ["walk"], ["attack"], ["die"]];
export const BAND_ROWS = BANDS.length;
/** Vị trí (dải, cột đầu) của một hoạt ảnh trong khối hướng. */
export function animSlot(anim) {
  for (let b = 0; b < BANDS.length; b++) {
    let col = 0;
    for (const a of BANDS[b]) { if (a === anim) return { band: b, col }; col += FRAMES[a]; }
  }
  throw new Error(`không có hoạt ảnh ${anim}`);
}
/** Tên bậc theo cỡ khung (ISO_BEAST_SIZES). */
export const FRAME_TIER = ["Trắng / Vàng", "Tím / Đen", "Đỏ", "thú vương", "boss thế giới"];
export const tierNameOfFrame = (f) => FRAME_TIER[ISO_BEAST_SIZES.indexOf(f)] ?? `khung ${f}`;
/** Cỡ ảnh RAW hợp lệ theo TỈ LỆ (v2, #862): 1:1 ra 1254×1254 hoặc 1024×1024, 2:3 ra 1024×1536, 3:2 ra 1536×1024; cutter chuẩn hóa về `sheetPlan`. */
export const SHEET_SIZES = [[1024, 1024], [1254, 1254], [1536, 1024], [1024, 1536]];
/**
 * Tờ A (2:3) Codex thật hay xuất 948×1659 / 941×1672 (≈ 4:7, cùng ~1,57 triệu điểm ảnh với 1024×1536). Theo quyết định chủ repo 2026-10-26 mục 2 (#766):
 * tỉ lệ A hợp lệ trong [A_RATIO_MIN, A_RATIO_MAX] (cạnh ngắn ≥ A_MIN_SIDE); cổng chặn thật là lưới (12 dải × 6 / 6 / 6 / 4 hình), không phải cỡ.
 */
export const A_RATIO_MIN = 0.55, A_RATIO_MAX = 0.7, A_MIN_SIDE = 800;
export const ratioNear = (w, h, sw, sh, tol = 0.01) => Math.abs(w * sh - h * sw) <= tol * h * sw;
/** Ảnh cỡ w×h có hợp tờ `sh` của sheetPlan không: tờ A (2:3) theo khoảng tỉ lệ, các tờ khác theo tỉ lệ ±1%. */
export function sheetFits(w, h, sh) {
  if (sh.w * 3 === sh.h * 2) return Math.min(w, h) >= A_MIN_SIDE && w / h >= A_RATIO_MIN && w / h <= A_RATIO_MAX;
  return ratioNear(w, h, sh.w, sh.h);
}
/** Hệ số chuẩn hoá về cỡ canonical cw×ch theo diện tích (căn bậc hai): tờ lệch tỉ lệ nhẹ không bị kéo méo; bằng cw / w khi đúng tỉ lệ. */
export const canonFactor = (w, h, cw, ch) => Math.sqrt((cw * ch) / (w * h));

/**
 * Chia các hướng ra các tờ. `layout`: "auto" = theo cỡ khung (khung ≤ 96 gộp 3 + 2 hướng, ô ≈ 170×128; khung lớn mỗi hướng một tờ, ô 256×256);
 * "direction" = luôn mỗi hướng một tờ 1536×1024 (6×4, 22 khung), mã A–E theo thứ tự s, se, e, ne, n (đường v2 của skill beast-anim).
 */
export function sheetPlan(frame, layout = "auto", naming = "letter") {
  const mk = (id, dirs, w, h) => ({ id, dirs, w, h, cols: COLS, rows: dirs.length * BAND_ROWS });
  if (layout === "auto" && frame <= 96) return [mk("A", ["s", "se", "e"], 1024, 1536), mk("B", ["ne", "n"], 1024, 1024)];
  return DIRS.map((d, i) => mk(naming === "dir" ? d : "ABCDE"[i], [d], 1536, 1024));
}

/**
 * Mã tờ ↔ tên file. Tờ theo mã: `toA.png`…`toE.png` (id "A".."E"; legacy: A gộp s / se / e, B gộp ne / n; direction 3:2: A..E = s, se, e, ne, n).
 * Tờ direction THEO TÊN HƯỚNG (không đụng độ toA legacy): `to-s.png`, `to-se.png`, `to-e.png`, `to-ne.png`, `to-n.png` (id = tên hướng), một hướng một tờ 3:2, thắng tờ legacy / tờ mã ở hướng đó.
 */
export const sheetStem = (id) => (/^[A-E]$/.test(id) ? `to${id}` : `to-${id}`);
/** `toA` / `to-s` → mã tờ ("A" / "s"). */
export const sheetIdOf = (stem) => stem.replace(/^to-?/, "");
/** Tên (không đuôi) mọi tờ có thể có của một loài: toA..toE rồi to-s..to-n. */
export const SHEET_STEMS = [..."ABCDE".split("").map(sheetStem), ...DIRS.map(sheetStem)];
/** Hướng của tờ một hướng theo mã: tên hướng → chính nó; A..E → theo thứ tự s, se, e, ne, n; mã khác → null. */
export const dirOfSheetId = (id) => (DIRS.includes(id) ? id : /^[A-E]$/.test(id) ? DIRS["ABCDE".indexOf(id)] : null);

/** Tờ cỡ w×h có tỉ lệ 3:2 (tờ `direction` v2: một hướng một tờ 1536×1024). */
export const isDirectionRatio = (w, h) => ratioNear(w, h, 3, 2);

/**
 * Bố cục theo ẢNH THẬT có mặt (cấu hình trộn theo hướng, #861): mỗi hướng lấy từ tờ legacy (A gộp s / se / e, B gộp ne / n) HOẶC tờ direction.
 * Tờ direction = tờ mã A..E tỉ lệ 3:2 (A..E = s, se, e, ne, n) hoặc tờ THEO TÊN HƯỚNG (id s / se / e / ne / n, file `to-<hướng>.png`, nhận mọi tỉ lệ để cutter / check báo sai cỡ); tờ theo tên thắng tờ mã cùng hướng.
 * Hướng có tờ direction thì tờ direction thắng, hàng hướng đó của tờ legacy bị bỏ (`skip`). `dims` = { mã tờ: { w, h } }.
 * Chỉ legacy → sheetPlan "auto"; mọi tờ có mặt đều là direction → "direction" (hướng thiếu giữ mã A..E); khung > 96 mà không có tờ theo tên → "auto" như cũ.
 * Trộn: tờ direction có mặt + tờ legacy có mặt (kèm `skip`); tờ legacy vắng mà còn hướng chưa ai phủ → mục `absent: true` (chỉ để báo thiếu, `dirs` = các hướng chưa phủ); legacy vắng mà mọi hướng đã phủ thì không cần.
 */
export function mixedPlan(frame, dims) {
  const ids = Object.keys(dims), isDirLetter = (id) => /^[A-E]$/.test(id) && dims[id] && isDirectionRatio(dims[id].w, dims[id].h), src = new Map(); // hướng → mã tờ direction nguồn
  for (const id of ids) if (isDirLetter(id)) src.set(dirOfSheetId(id), id);
  for (const id of ids) if (DIRS.includes(id)) src.set(id, id);
  const dirIds = new Set(src.values());
  if ((frame > 96 && !ids.some((id) => DIRS.includes(id))) || !dirIds.size) return sheetPlan(frame, "auto");
  const direction = sheetPlan(frame, "direction", "dir");
  const plan = direction.filter((p) => src.has(p.dirs[0])).map((p) => ({ ...p, id: src.get(p.dirs[0]) }));
  if (ids.every((id) => DIRS.includes(id) || isDirLetter(id))) { // mọi tờ là direction: đủ 5 mục, hướng thiếu giữ mã A..E
    return direction.map((p) => plan.find((q) => q.dirs[0] === p.dirs[0]) ?? { ...p, id: "ABCDE"[DIRS.indexOf(p.dirs[0])] });
  }
  const covered = new Set(plan.flatMap((p) => p.dirs));
  for (const b of sheetPlan(frame, "auto")) {
    const dirs = b.dirs.filter((d) => !covered.has(d));
    if (!dirs.length) continue;
    if (isDirLetter(b.id) || !ids.includes(b.id)) plan.push({ ...b, dirs, absent: true });
    else plan.push({ ...b, skip: b.dirs.filter((d) => covered.has(d)) });
  }
  return plan;
}

/** Ảnh turnaround (v2): 1 ảnh 3:2, 5 cột (hướng s, se, e, ne, n) × 3 hàng (idle, hurt, die), mỗi ô một tư thế. */
export const TURNAROUND = { w: 1536, h: 1024, cols: DIRS.length, rows: 3, poses: ["idle", "hurt", "die"] };

/** Các ô của một tờ: { dir, anim, frame, col, row }; ô nào không thuộc hoạt ảnh nào là ô trống (cột thừa). */
export function sheetCells(sheet) {
  const cells = [];
  sheet.dirs.forEach((dir, di) => {
    for (const [anim, n] of ANIMS) {
      const { band, col } = animSlot(anim);
      for (let f = 0; f < n; f++) cells.push({ dir, anim, frame: f, col: col + f, row: di * BAND_ROWS + band });
    }
  });
  return cells;
}

/** Ô (col,row) của tờ trên ảnh thật cỡ w×h (chia theo cỡ thực, ảnh model hay lệch vài pixel so với đề). */
export function cellRect(sheet, col, row, w, h) {
  const cw = w / sheet.cols, ch = h / sheet.rows;
  return { x0: col * cw, y0: row * ch, x1: (col + 1) * cw, y1: (row + 1) * ch, w: cw, h: ch };
}

/** Mô tả tiếng Anh cho loài chưa có prompt ảnh tĩnh ComfyUI trong art/CREDITS.md (ảnh Gemini của boss). */
const DESC_OVERRIDE = {
  thien_thanh_nguu_mang: "sky-blue bull python world boss, giant azure jade-green serpent with a bull's head and two curved horns, thick body coiled in a wide S-curve, forked tongue",
  thai_than_cu_vien: "titan giant ape, massive dark grey-brown fur, grey stone armor plates on forearms and shoulders, broad chest, lower tusks like ivory, ancient battle scars",
};

/**
 * Họ hoạt ảnh CHỈ cho công cụ prompt khi họ ở client/src/sprites.ts (chuyển động vẽ bằng code) không hợp hình dạng loài (#1049):
 * `float` = phù du, không chân (sứa, bạch tuộc: trôi, co bóp, xúc tu); `swim` = thủy sinh, không chân (cá, đuối, cá mập, cá voi: bơi, vẫy đuôi).
 * #1097: `fly` = côn trùng có cánh bay lơ lửng; `vine` = dây leo (rễ cắm, bò bằng rễ / tua); `worm` = sâu / tằm (thân đốt bò sát đất, chân nhỏ giấu dưới bụng). Quỷ Diện Hải Yêu (client xếp `snake` nhưng mô tả bò bốn chi vây) ghi `quad`: loài còn ở họ `snake` sau bảng này phải thật sự không chân (test anatomy quét mô tả). Rắn (`snake`, họ client) không chân, trườn bằng bụng trên đất:
 * xử lý theo họ ở beast-sheet-prompt.mjs, không cần ghi ở đây; rắn biển có vây đuôi sống dưới nước thì ghi `swim`.
 * Không đổi họ ở client. Loài `float` / `swim` thêm vào đây thì prompt không còn nhắc feet / legs / roots / ground.
 */
export const TOOL_FAMILY = {
  u_linh_hai_mau: "float", tham_hai_ma_chuong: "float",
  loi_quang_hai_dieu: "swim", kiem_ngu: "swim", huyet_nha_cu_sa: "swim", tham_hai_ma_kinh: "swim", lam_lan_hai_xa: "swim",
  // Bướm lửa: côn trùng có cánh, bay lơ lửng (không đứng trên chân). Dây leo: rễ cắm, bò bằng rễ / tua, không chân (#1097).
  hoa_linh_diep: "fly", quy_dien_hai_yeu: "quad", huyen_minh_bang_tam: "worm", quy_dang_non: "vine", quy_dang: "vine", doc_cuc_dang: "vine",
};
/** Họ không chân: không feet / legs / ground line trong prompt. */
export const LEGLESS = new Set(["float", "swim"]);
export const FAMILIES = ["quad", "bird", "snake", "insect", "plant", "float", "swim", "fly", "vine", "worm"];

/** Thông tin một loài: tên, họ hoạt ảnh, khung, mô tả (lấy từ prompt ảnh tĩnh ở art/CREDITS.md), có ảnh tĩnh chưa. */
export function speciesInfo(id) {
  const data = readFileSync(path.join(ROOT, "shared", "data.ts"), "utf8");
  const name = data.match(new RegExp(`\\{ id: "${id}",\\s+name: "([^"]+)"`))?.[1];
  if (!name) throw new Error(`loài ${id} không có trong BEASTS`);
  const entry = JSON.parse(readFileSync(MANIFEST, "utf8")).sprites.find((e) => e.key === `beast_${id}`);
  const frame = entry?.frame?.[0] ?? null;
  const sp = readFileSync(path.join(ROOT, "client", "src", "sprites.ts"), "utf8");
  let family = "quad";
  for (const m of sp.matchAll(/^\s+(bird|snake|insect|plant): \[([^\]]*)\]/gm)) if (m[2].includes(`"${id}"`)) family = m[1];
  family = TOOL_FAMILY[id] ?? family;
  let desc = DESC_OVERRIDE[id] ?? name;
  const cred = readFileSync(path.join(ROOT, "art", "CREDITS.md"), "utf8").split("\n").find((l) => l.startsWith(`| \`shared/assets/sprites/beast/${id}.png\``));
  const p = cred?.split("|")[4]?.match(/pixel art, (.*?), (?:full body|game creature sprite)/);
  if (p && !DESC_OVERRIDE[id]) desc = p[1].replace(/^one single /, "").replace(/, (?:wolf|[a-z ]*) body proportions/, "");
  const staticFile = path.join(SPRITES, "beast", `${id}.png`);
  return { id, name, family, frame, desc, staticFile: existsSync(staticFile) ? staticFile : null };
}
export const FAMILY_VI = { quad: "thú bốn chân", bird: "chim", snake: "rắn / bò sát", insect: "côn trùng", plant: "cây / hoa", float: "phù du, không chân (trôi, co bóp, xúc tu)", swim: "thủy sinh, không chân (bơi)", fly: "côn trùng có cánh, bay lơ lửng", vine: "dây leo, rễ cắm (bò bằng rễ / tua)", worm: "sâu / tằm, thân đốt bò sát đất" };
