// Nhập gói asset ngoài giấy phép hạn chế (cấm phân phối lại file) vào KHO RIÊNG, không vào repo công khai (#623, docs/asset-rieng.md).
//   node tools/assets/shared/import-pack.mjs --out <thư mục ngoài repo> [--giga <thư mục gói>] [--holy <…>] [--forest <…>] [--fire --free --bdragon --pimen ] [--only key,key]
//        [--manifest shared/assets/sprites/private-manifest.json] [--credits art/CREDITS.md]
//   node tools/assets/shared/import-pack.mjs --list <ảnh.png>        liệt kê các mảnh rời (hộp bao) của một ảnh lớn, để chọn `rect` cho vật đứng
// Đọc `tools/assets/shared/private-packs.json` (mô tả, không có ảnh). Với mỗi mục:
//   fx   dải một hàng (Gigapack: sheet + .txt cạnh bên; Holy: Spritesheet + `fw`) → nhuộm theo độ sáng vào `ramp` 4 màu của bảng màu game
//        (posterize, alpha 4 mức), viền #1a1020 nếu `outline`, cắt viền trống chung mọi khung (giữ tâm), tách lớp sáng `_glow` nếu `glow`.
//   prop cắt `rect` [x, y, w, h] từ ảnh lớn, bỏ viền trống, tô lại về bảng màu game (màu gần nhất), ghi kèm điểm chân.
// Ra (cấu trúc của kho riêng): <out>/packs/<gói>/<tên>.png (+ _glow), <out>/present.json (file có thật; client chỉ tải những file này),
// <out>/licenses/<gói>.md, <out>/CREDITS-private.md, <out>/preview.html. Không nhúng ảnh gói vào bất cứ file nào của repo.
// --manifest ghi private-manifest.json (chỉ siêu dữ liệu: key, file, khung, fps, đánh dấu "private"); --credits cập nhật khối riêng trong art/CREDITS.md.
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";
import { Img, decodePng, encodePng, hex, toHex, readGpl, ROOT, OUTLINE } from "./lib.mjs";

const args = process.argv.slice(2);
const opt = (n, d = "") => { const i = args.indexOf(n); return i >= 0 ? args.splice(i, 2)[1] : d; };
const onlyArg = opt("--only"), only = onlyArg ? new Set(onlyArg.split(",")) : null; // opt() gỡ tham số khỏi args: mỗi tham số chỉ đọc một lần
const outDir = opt("--out"), manifestOut = opt("--manifest"), creditsOut = opt("--credits"), listFile = opt("--list");
const SPEC = JSON.parse(readFileSync(path.join(ROOT, "tools", "assets", "shared", "private-packs.json"), "utf8"));
// Luật đặt tên (chủ repo 2026-10-25): khóa = tên file theo quy ước game (fx_* hiệu ứng, vat_* vật đứng, tiếng Việt không dấu theo công dụng), KHÔNG giữ tên gốc của gói.
// Tên gốc + đường dẫn trong gói chỉ ở private-rename.json (bảng "tên game ← tên gốc"), CREDITS và licenses/.
const RENAME = JSON.parse(readFileSync(path.join(ROOT, "tools", "assets", "shared", "private-rename.json"), "utf8")).map;
for (const e of SPEC.entries) {
  const m = RENAME[e.key];
  if (!/^(fx|vat)_[a-z0-9_]+$/.test(e.key)) { console.error(`✗ khóa "${e.key}" không theo quy ước game (fx_* / vat_*, chữ thường không dấu)`); process.exit(1); }
  if (!m || m.pack !== e.pack) { console.error(`✗ "${e.key}" thiếu mục trong private-rename.json (hoặc lệch gói)`); process.exit(1); }
  e.src = m.src;
}
if (new Set(SPEC.entries.map((e) => e.key)).size !== SPEC.entries.length) { console.error("✗ khóa trùng trong private-packs.json"); process.exit(1); }
const roots = Object.fromEntries(Object.keys(SPEC.packs).map((k) => [k, opt(`--${k}`)])); // --giga --holy --forest --fire --free --bdragon --pimen

const lum = (r, g, b) => (0.299 * r + 0.587 * g + 0.114 * b) / 255;
const A_LEVELS = [0, 96, 176, 255];
const qa = (a) => A_LEVELS.reduce((b, v) => (Math.abs(v - a) < Math.abs(b - a) ? v : b), 0);

/** Hộp bao các mảnh rời (nối 8 hướng, bỏ qua mảnh dưới 6 điểm). */
function components(img) {
  const seen = new Uint8Array(img.w * img.h), out = [];
  for (let y = 0; y < img.h; y++) for (let x = 0; x < img.w; x++) {
    if (seen[y * img.w + x] || !img.alpha(x, y)) continue;
    const st = [[x, y]]; seen[y * img.w + x] = 1; let x0 = x, x1 = x, y0 = y, y1 = y, n = 0;
    while (st.length) {
      const [cx, cy] = st.pop(); n++; x0 = Math.min(x0, cx); x1 = Math.max(x1, cx); y0 = Math.min(y0, cy); y1 = Math.max(y1, cy);
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const X = cx + dx, Y = cy + dy;
        if (X < 0 || Y < 0 || X >= img.w || Y >= img.h || seen[Y * img.w + X] || !img.alpha(X, Y)) continue;
        seen[Y * img.w + X] = 1; st.push([X, Y]);
      }
    }
    if (n >= 6) out.push([x0, y0, x1 - x0 + 1, y1 - y0 + 1]);
  }
  return out.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}
if (listFile) {
  const img = decodePng(readFileSync(listFile));
  components(img).forEach((r, i) => console.log(`${i}\t[${r.join(", ")}]`));
  process.exit(0);
}
if (!outDir) { console.error("Cách dùng: import-pack.mjs --out <thư mục> [--giga d] [--holy d] [--forest d] [--only k,k] [--manifest f] [--credits f] | --list <png>"); process.exit(1); }
const fold = (p) => (process.platform === "win32" ? p.toLowerCase() : p); // Windows: chữ ổ đĩa / thư mục không phân biệt hoa thường
if (fold(path.resolve(outDir)).startsWith(fold(ROOT + path.sep))) { console.error(`--out nằm trong repo game (${ROOT}): ảnh gói giấy phép hạn chế không được vào repo công khai. Dùng thư mục ngoài repo.`); process.exit(1); }

const palette = readGpl(path.join(ROOT, "art", "palette.gpl")).map(hex);
const nearest = (r, g, b) => { let best = palette[0], bd = 1e9; for (const p of palette) { const d = (p[0] - r) ** 2 + (p[1] - g) ** 2 + (p[2] - b) ** 2; if (d < bd) { bd = d; best = p; } } return best; };

/** Đọc khung đầu của file .txt cạnh sheet Gigapack ("đường dẫn = x y w h"); null nếu không có. */
function sheetFrameW(file) {
  const t = file.replace(/\.png$/, ".txt");
  if (!existsSync(t)) return null;
  const m = readFileSync(t, "utf8").match(/=\s*\d+\s+\d+\s+(\d+)\s+(\d+)/);
  return m ? +m[1] : null;
}

/** Sheet nhiều hàng (xếp dọc một cột, hoặc lưới theo hàng) → dải một hàng; bỏ các ô trống ở cuối. */
function toStrip(sheet, fw, fh, layout) {
  const cols = layout === "vertical" ? 1 : Math.floor(sheet.w / fw), rows = Math.floor(sheet.h / fh), cells = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    let any = false;
    for (let y = 0; y < fh && !any; y++) for (let x = 0; x < fw; x++) if (sheet.alpha(c * fw + x, r * fh + y)) { any = true; break; }
    cells.push([c, r, any]);
  }
  while (cells.length && !cells[cells.length - 1][2]) cells.pop();
  const out = new Img(fw * cells.length, fh);
  cells.forEach(([c, r], i) => out.blit(sheet, c * fw, r * fh, fw, fh, i * fw, 0));
  return out;
}

function importFx(e, root) {
  const file = path.join(root, e.src);
  let sheet = decodePng(readFileSync(file));
  if (e.rect) { const [rx, ry, rw, rh] = e.rect, c = new Img(rw, rh); c.blit(sheet, rx, ry, rw, rh, 0, 0); sheet = c; }
  const fw = e.fw ?? sheetFrameW(file) ?? sheet.h, fh = e.fh ?? (e.layout === "grid" ? fw : sheet.h);
  if (e.layout === "vertical" || e.layout === "grid") sheet = toStrip(sheet, fw, fh, e.layout);
  const n = Math.round(sheet.w / fw);
  if (n * fw !== sheet.w) throw new Error(`${e.key}: bề ngang ${sheet.w} không chia hết cho khung ${fw}`);
  const ramp = SPEC.ramps[e.ramp].map(hex), K = ramp.length;
  // Độ sáng chuẩn hóa theo cả sheet: điểm sáng nhất = màu sáng nhất của dải.
  // Gói toàn màu sáng (Holy) thì kéo giãn từ điểm tối nhất tới sáng nhất, không thì mọi điểm dồn vào màu trên cùng của dải.
  let maxL = 0.001, minL = 1;
  for (let i = 0; i < sheet.w * sheet.h; i++) if (sheet.data[i * 4 + 3] > 40) { const v = lum(sheet.data[i * 4], sheet.data[i * 4 + 1], sheet.data[i * 4 + 2]); maxL = Math.max(maxL, v); minL = Math.min(minL, v); }
  if (minL >= maxL) minL = 0;
  // Tìm vùng có hình chung mọi khung (đối xứng quanh tâm khung) để cắt viền trống.
  let hx = 0, hy = 0;
  for (let f = 0; f < n; f++) for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) if (sheet.alpha(f * fw + x, y) > 20) { hx = Math.max(hx, Math.abs(x + 0.5 - fw / 2)); hy = Math.max(hy, Math.abs(y + 0.5 - fh / 2)); }
  const pad = e.outline ? 2 : 1, ow = Math.min(fw, 2 * Math.ceil(hx + pad)), oh = Math.min(fh, 2 * Math.ceil(hy + pad));
  const body = new Img(ow * n, oh), glow = new Img(ow * n, oh), ox = (fw - ow) / 2, oy = (fh - oh) / 2;
  for (let f = 0; f < n; f++) for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
    const sx = f * fw + x + ox, sy = y + oy, [r, g, b, a] = sheet.get(sx, sy);
    const qaa = qa(a);
    if (!qaa) continue;
    const l = Math.max(0, Math.min(1, (lum(r, g, b) - minL * (e.stretch === false ? 0 : 1)) / (maxL - minL * (e.stretch === false ? 0 : 1)))), idx = Math.min(K - 1, Math.floor(Math.pow(l, e.gamma ?? 0.9) * K)), c = ramp[idx];
    body.set(f * ow + x, y, [...c, qaa]);
    if (e.glow && idx === K - 1) glow.set(f * ow + x, y, [...c, 120]);
  }
  if (e.outline) {
    const o = hex(OUTLINE), src = new Img(body.w, body.h, body.data.slice());
    for (let f = 0; f < n; f++) for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
      const X = f * ow + x;
      if (src.alpha(X, y) >= 96) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = x + dx, v = y + dy; if (u >= 0 && v >= 0 && u < ow && v < oh && src.alpha(f * ow + u, v) >= 176) { body.set(X, y, [...o, 255]); break; } }
    }
  }
  if (e.glow) {
    // Lớp sáng nở thêm 1 điểm để vầng mềm hơn khi cộng sáng.
    const src = new Img(glow.w, glow.h, glow.data.slice());
    for (let f = 0; f < n; f++) for (let y = 0; y < oh; y++) for (let x = 0; x < ow; x++) {
      if (src.alpha(f * ow + x, y)) continue;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const u = x + dx, v = y + dy; if (u >= 0 && v >= 0 && u < ow && v < oh && src.alpha(f * ow + u, v)) { const c = src.get(f * ow + u, v); glow.set(f * ow + x, y, [c[0], c[1], c[2], 60]); break; } }
    }
  }
  return { files: { "": body, ...(e.glow ? { _glow: glow } : {}) }, frame: [ow, oh], frames: n };
}

function importProp(e, root) {
  const src = decodePng(readFileSync(path.join(root, e.src))), [rx, ry, rw, rh] = e.rect;
  const out = new Img(rw, rh);
  for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
    const [r, g, b, a] = src.get(rx + x, ry + y);
    if (a < 128) continue;
    out.set(x, y, e.snap === false ? [r, g, b, 255] : [...nearest(r, g, b), 255]);
  }
  return { files: { "": out }, frame: [rw, rh], frames: 1, foot: [Math.round(rw / 2), rh - 1] };
}

mkdirSync(outDir, { recursive: true });
const present = [], manifest = [], used = new Set(), done = [];
for (const e of SPEC.entries) {
  if (only && !only.has(e.key)) continue;
  const root = roots[e.pack];
  if (!root) { console.log(`bỏ qua ${e.key}: thiếu --${e.pack}`); continue; }
  const r = e.kind === "prop" ? importProp(e, root) : importFx(e, root);
  mkdirSync(path.join(outDir, "packs"), { recursive: true });
  const rec = { key: e.key, kind: e.kind, private: true, tier: SPEC.packs[e.pack].tier, pack: e.pack, file: `packs/${e.key}.png`, frame: r.frame, frames: r.frames, ...(e.kind === "fx" ? { fps: e.fps, normal: !!e.normal } : { foot: r.foot }), ...(r.files._glow ? { glow: `packs/${e.key}_hao.png` } : {}), use: e.use };
  for (const [suf, img] of Object.entries(r.files)) { const fn = `packs/${e.key}${suf ? "_hao" : ""}.png`; writeFileSync(path.join(outDir, fn), encodePng(img)); present.push(fn); }
  manifest.push(rec); used.add(e.pack); done.push(rec);
  console.log(`✓ ${e.key}: ${r.frames} khung ${r.frame.join("×")}${r.files._glow ? " + lớp sáng" : ""}`);
}
// Gộp với present.json cũ khi chạy từng phần (--only): file đã có trong kho vẫn còn trên đĩa nên client vẫn phải tải được.
const presentFile = path.join(outDir, "present.json");
const oldFiles = existsSync(presentFile) ? (JSON.parse(readFileSync(presentFile, "utf8")).files ?? []).filter((f) => existsSync(path.join(outDir, f))) : [];
writeFileSync(presentFile, JSON.stringify({ about: "File có thật trong kho riêng; client chỉ tải những file này (client/src/privateAssets.ts).", files: [...new Set([...oldFiles, ...present])].sort() }, null, 1) + "\n");

mkdirSync(path.join(outDir, "licenses"), { recursive: true });
for (const p of used) {
  const k = SPEC.packs[p];
  const map = done.filter((d) => d.pack === p).map((d) => `| \`${d.key}\` | ${RENAME[d.key].goc} |`).join("\n");
  writeFileSync(path.join(outDir, "licenses", `${p}.md`), `# ${k.name}\n\n- Tác giả: ${k.author}\n- Nguồn: ${k.source}\n- Giấy phép: ${k.license}\n- Ghi công: ${k.credit}\n${k.noAI ? "- CẤM đưa vào model AI / làm ảnh tham chiếu.\n" : ""}\n## Tên game ← tên gốc\n\n| Tên game | Tên gốc trong gói |\n|---|---|\n${map}\n`);
}
const creditBlock = () => {
  const rows = [...used].map((p) => { const k = SPEC.packs[p], n = done.filter((d) => d.pack === p).length; return `| ${k.name} | ${k.author} | ${k.tier === "cong_khai" ? "(dùng được cả trong repo công khai) " : "(chỉ kho riêng) "}${k.license} | ${k.source} | ${n} mục: ${done.filter((d) => d.pack === p).map((d) => `\`${d.key}\` ← ${RENAME[d.key].goc}`).join("; ")} |`; });
  return `<!-- private-assets:start -->\n## Asset kho riêng (không nằm trong repo công khai)\n\nẢnh các gói dưới đây nằm ở kho riêng \`nguyenbinhanltv/soul-land-assets-private\` (docs/asset-rieng.md), CI kéo về lúc build image; repo này chỉ giữ mô tả (\`tools/assets/shared/private-packs.json\`, \`shared/assets/sprites/private-manifest.json\`), không nhúng file. Bản đã xử lý: nhuộm về bảng màu game, cắt viền, đóng sheet, viền #1a1020 (\`tools/assets/shared/import-pack.mjs\`).\n\n| Gói | Tác giả | Giấy phép | Nguồn | Tên game ← tên gốc |\n|---|---|---|---|---|\n${rows.join("\n")}\n<!-- private-assets:end -->\n`;
};
writeFileSync(path.join(outDir, "CREDITS-private.md"), creditBlock());
if (manifestOut) {
  const f = path.resolve(manifestOut), prev = existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : { sprites: [] };
  const keep = (prev.sprites ?? []).filter((s) => SPEC.entries.some((e) => e.key === s.key) && !manifest.some((m) => m.key === s.key)); // mục đã gỡ khỏi private-packs.json thì gỡ khỏi manifest
  writeFileSync(f, JSON.stringify({ about: "Asset kho riêng (docs/asset-rieng.md): chỉ siêu dữ liệu, ảnh không nằm trong repo. Client tải theo private/present.json; thiếu file thì bỏ qua và giữ hình cũ. Sinh bởi tools/assets/shared/import-pack.mjs.", sprites: [...keep, ...manifest].sort((a, b) => a.key.localeCompare(b.key)) }, null, 2) + "\n");
}
if (creditsOut) {
  const f = path.resolve(creditsOut);
  let t = readFileSync(f, "utf8"); const b = creditBlock(), re = /<!-- private-assets:start -->[\s\S]*?<!-- private-assets:end -->\n?/;
  t = re.test(t) ? t.replace(re, b) : t.replace(/\s*$/, "\n\n") + b;
  writeFileSync(f, t);
}

// Kiểm không còn tên gốc của gói lọt vào packs / manifest / present.json / preview (chỉ CREDITS, licenses/ và private-rename.json được chứa).
const GENERIC = new Set(["spritesheet", "effects", "frames"]);
const originals = new Set();
for (const m of Object.values(RENAME)) for (const part of m.src.split("/")) { const t = part.replace(/\.[a-z]+$/i, "").toLowerCase(); if (t.length >= 8 && !GENERIC.has(t)) originals.add(t); }
const leaks = [];
const scan = (label, text) => { const low = text.toLowerCase(); for (const o of originals) if (low.includes(o)) leaks.push(`${label}: "${o}"`); };
present.forEach((p) => scan(`file ${p}`, p));
scan("manifest", JSON.stringify(manifest));
if (leaks.length) { console.error(`✗ còn tên gốc của gói trong đầu ra:\n  ${leaks.join("\n  ")}`); process.exit(1); }

// Trang xem trước: mỗi mục chạy lặp trên nền tối (×3, nearest).
const cell = (d, p) => { const w = d.frame[0], h = d.frame[1], dur = (d.frames / (d.fps ?? 8)).toFixed(2);
  return `<div class=c><div class=s style="width:${w * 3}px;height:${h * 3}px;background:url(${d.file}) 0 0/${w * 3 * d.frames}px ${h * 3}px;animation:k_${d.key} ${dur}s steps(${d.frames}) infinite"></div><b>${d.key}</b><small>${d.frames} khung ${w}×${h}${d.glow ? " · +sáng" : ""}</small></div>`; };
writeFileSync(path.join(outDir, "preview.html"), `<!doctype html><meta charset=utf-8><title>Xem trước kho riêng</title><style>body{background:#0c1712;color:#ddd;font:13px sans-serif;display:flex;flex-wrap:wrap;gap:16px;padding:16px}.c{background:#1c2230;padding:10px;text-align:center}.s{image-rendering:pixelated;margin:auto}small{display:block;color:#889}${done.filter((d) => d.kind === "fx").map((d) => `@keyframes k_${d.key}{to{background-position-x:-${d.frame[0] * 3 * d.frames}px}}`).join("")}</style>${done.filter((d) => d.kind === "fx").map(cell).join("")}`);
console.log(`xong: ${done.length} mục → ${outDir}`);
