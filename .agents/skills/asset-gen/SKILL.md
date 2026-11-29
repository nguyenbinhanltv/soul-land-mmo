---
name: asset-gen
description: Hướng dẫn thao tác làm ảnh và đưa vào game theo quy cách isometric ở docs/art/quy-cach-isometric.md (hồn sư LPC 64×64, phụ thể/vũ khí 96×96 hoặc 128×128, hồn thú 64–192, ô nền thoi 32×16 / 64×32, vật đứng, chân dung, biểu tượng, mảnh giao diện, NPC phụ LPC): chọn nguồn ảnh theo họ asset, dây chuyền tools/assets/* (normalize → pack → normal → preview → validate), ComfyUI tự host, kho nguồn ngoài Git (../Soul_Land_ArtSrc + assetcat), và tích hợp 4 công cụ AI ngoài (assetcat, spritefx, agent-sprite-forge, spine-animation-ai). Dùng khi tạo asset mới hoặc sửa tools/assets, shared/assets/sprites, shared/assets/iso, manifest.json, art/CREDITS.md.
---

# Làm ảnh và đưa vào game

Quy tắc mỹ thuật: `docs/art/quy-cach-isometric.md`, `docs/art/nhan-vat-hon-thu.md`, `docs/art/hon-su-lpc.md`, `docs/art/nguon-giay-phep.md`, và **quy trình đa agent mới tại `docs/art/quy-trinh-san-xuat-assets.md`**. Kiến trúc công cụ: `tools/README.md` và `tools/assets/shared/README.md`.
- Hoạt ảnh vẽ thật của hồn thú & phụ thể: xem skill riêng `beast-anim`.
- Bộ kit UI gốc (Mực + Giấy): xem skill riêng `ui-kit`.
- Năm công cụ AI/VFX bổ sung (tại `tools/external/`): xem các skill `pixelfx` (244 hiệu ứng VFX pixel art viết bằng code → `fx_pfx_*`), `spritefx` (hiệu ứng VFX pixel art theo JSON spec), `assetcat` (quản lý & tìm kiếm kho ảnh RAW `../Soul_Land_ArtSrc`), `agent-sprite-forge` (tạo sprite sheet nhân vật/quái/cơ giáp/đấu khải tự động), `spine-animation-ai` (rig/hoạt ảnh xương Spine 2D).

Không sửa luật chơi khi thêm asset; màu tóc / áo / da chỉ nằm ở `shared/data.ts`.

## 0. Luồng Sản Xuất Đa Agent (Antigravity / Codex → Claude Code)
Xem đầy đủ tại `docs/art/quy-trinh-san-xuat-assets.md`:
1. **Tầng 1 — Antigravity / Codex (Concept & Texture):** Lên **concept thiết kế nhân vật Nam / Nữ mới hoàn toàn (không dùng nhân vật open-source LPC cũ cho v2)**, cơ giáp, đấu khải, hồn thú, texture liền mép, UI Mực + Giấy và Audio Cue Sheet; xuất vào hộp bàn giao ngoài Git `../Soul_Land_ArtSrc/_inbox/<YYYYMMDD>_<loai>_<ten>/` gồm ảnh RAW + `NGUON.md` + `handoff.json`.
2. **Tầng 2 — Claude Code (Lắp ráp bằng 21 Agent Skills):** Đọc `handoff.json`, chọn đúng skill (`agent-sprite-forge` để tạo bộ animation nhân vật/cơ giáp/đấu khải mới hoàn toàn, `beast-anim`, `pixelfx`, `spritefx`, `spine-animation-ai`, `ui-kit`, `assetcat`, `tools/sfx/`) để tách nền, chuẩn hóa pixel-look 1×, ghép sprite/clip, sinh normal map `_n.png`, đăng ký `manifest.json` và `art/CREDITS.md` → chạy `node tools/assets/shared/credits.mjs`, `npm run check`, `npm run test:assets`.
3. **Tầng 3 — Chủ dự án (QA Trực quan):** Kiểm thực tế ở 60 FPS trong **Phòng Tập Dev** (`npm run dev:sandbox` → `http://localhost:5173/choi/?sandbox=1`) rồi commit cục bộ vào `main`.

## 1. Kho ảnh nguồn ngoài Git (`../Soul_Land_ArtSrc`)
- Toàn bộ ảnh/âm thanh RAW dung lượng lớn (~2,1 GB) lưu ngoài Git tại `../Soul_Land_ArtSrc` (ghi đè qua biến môi trường `ART_SRC_DIR`).
- Trong `art/src/` của repo Git **chỉ giữ** tệp nhẹ (`NGUON.md`, `*.prompt.txt`, `*.json`, `lessons.md`) và 12 PNG tham chiếu nhỏ bắt buộc cho `validate.mjs` / `manh-compose.mjs`.
- Các công cụ trong `tools/` dùng `artSrcPath(...)` (`tools/assets/shared/lib.mjs`) để tự tìm file ở `art/src/` trước rồi rơi về `ART_SRC_EXT`.
- Duyệt/tìm kiếm/gắn thẻ nhanh kho RAW bằng **AssetCat** (`npm run ext:assetcat`, skill `assetcat`).

## 2. Quy cách tóm tắt
| Asset | Khung, sheet | Gốc | Key |
|---|---|---|---|
| Hồn sư người chơi | 64×64 (LPC ghép lúc chạy ở `lpcRig.ts`) | (32, 58) | `lpcp_*` trong `shared/assets/lpcparts/` |
| Phụ thể / Vũ khí | 96×96 hoặc 128×128 (5 hướng × 2 giới) | (48, 74) / (64, 90) | `vh_{id}_b/f`, `vhanim_{id}_b/f`, `vkanim_{id}_b/f` |
| Pháp tướng Chân Thân | 160×160, 16 cột × 5 hướng | (80, 124) | `pt_{id}` |
| Hồn thú | 64 / 96 / 128 / 160 / 192 (tĩnh 3 khung hoặc anim 6×20) | giữa đáy, cách mép 8 | `beast_{loài}`, `beast_{loài}_anim` |
| NPC phụ, dân thường | 64×64, sheet 24 × 6, một lớp đã tô màu | (32, 58) | `lpc_{tên}` |
| Ô nền | 32×32 (thoi 32×16); ô lớn 64×64 (thoi 64×32) | | tên ô trong `shared/assets/iso/tiles.json` |
| Vật đứng | cạnh bội `ISO_PROP_STEP` (16) | giữa đáy, cách mép 2 | `prop_{vật}` |
| Chân dung võ hồn / NPC / thú | 64×64 / 112×112 / 64×64, ≤ 32 màu | | `portrait_{id}`, `npc_{mã}`, `thu_{loài}` |
| Biểu tượng hồn kỹ / vật phẩm / trạng thái / hệ | 32×32 / 32×32 / 24×24 / 24×24 | | `skill_*`, `item_*`, `status_*`, `he_*` |
| Mảnh UI gốc (kit v2) | 2× + 1× (từ `ui:import`) | | `ui2_{tên}`, `gi_*`, `card_{sr,ssr,ur}` |

- **8 hướng:** vẽ 5 hướng `s`, `se`, `e`, `ne`, `n`; `sw` / `w` / `nw` lật ngang từ `se` / `e` / `ne`.
- **Viền ngoài:** `#1a1020` (không đen tuyền) cho nhân vật, hồn thú, vật đứng; ô nền không viền.
- **Bảng màu:** `art/palette.gpl` + `art/palettes/<mapId>.gpl` + `col`/`robe` võ hồn + màu `TIERS`.
- **Không vẽ vào sprite:** bóng đất, vòng hồn hoàn, hào quang, mắt phát sáng hồn thú (client vẽ).

## 3. Chọn nguồn theo họ asset
| Họ asset | Nguồn & công cụ |
|---|---|
| Hồn sư người chơi & NPC phụ | **LPC** (`tools/assets/characters/lpc-parts.mjs`, `lpc-compose.mjs`); chỉ dùng lớp có giấy phép hợp lệ trong `CREDITS.csv`, ghi rõ cờ SA/GPL |
| Vũ khí phụ thể (25/25 xong) & Pháp tướng | ChatGPT / Codex sinh tờ 5 hướng → `tools/assets/characters/phuthe-sheet-*` / `phaptuong-sheet-cut.mjs` |
| Hồn thú (67 loài) | Tĩnh 3 hướng (ComfyUI) + hoạt ảnh vẽ thật 5 hướng (`beast-anim`, `tools/assets/enemies/beast-sheet-*`); có thể thử tạo nguyên mẫu bằng `agent-sprite-forge` |
| Hiệu ứng kỹ năng VFX | **PixelFX** (`tools/external/pixelfx/`, skill `pixelfx` → `tools/assets/vfx/pixelfx-import.mjs`) và **SpriteFX** (`tools/external/spritefx/`, skill `spritefx`), hoặc PixelLab Tier 1 (chỉ cho VFX/xoay hướng) |
| Giao diện UI gốc (Mực + Giấy) | Codex + `tools/ui/` (skill `ui-kit`), `ui-import.mjs` |
| Ô nền, vật đứng, công trình | ComfyUI tự host (`comfy-guide.mjs`, `comfy-shape.mjs`, `comfy-key.mjs`) hoặc ChatGPT / Codex → `gemini-import.mjs` → `iso-build.mjs`; **một bản đồ một nguồn ô nền** |
| Chân dung, biểu tượng | ChatGPT / Codex hoặc ComfyUI → `gemini-import.mjs` / `equip-import.mjs`; huy hiệu hệ vẽ bằng code `tools/ui/he-icons.mjs` |
| Hoạt ảnh xương 2D (tùy chọn) | **Spine Animation AI** (`tools/external/spine-animation-ai/`, skill `spine-animation-ai`) |

- **Luật bản quyền:** chỉ lấy tài nguyên miễn phí (Q34); gói giới hạn giấy phép nằm ở kho riêng (`docs/asset-rieng.md`, cấm đưa vào AI); **không** tham chiếu ảnh game thương mại/phim/truyện bản quyền.
- **PixelLab:** chỉ giữ ngoại lệ cho VFX/xoay hướng (Q22); không dùng cho ảnh tĩnh/nhân vật.

## 4. Dây chuyền `tools/assets/` (Node thuần)
Mọi lệnh chia theo miền tại `tools/` (xem `tools/README.md`):
- **Dùng chung (`tools/assets/shared/`):** `lib.mjs`, `normalize.mjs`, `pack.mjs`, `normal.mjs`, `normal-quant.mjs`, `preview.mjs`, `validate.mjs`, `quality.mjs`, `credits.mjs`, `gemini-import.mjs`, `palette.mjs`, `to-png.mjs`, `ghep-khung.mjs`, `inbox.mjs`.
- **Nhân vật & Phụ thể (`tools/assets/characters/`):** `lpc-parts.mjs`, `lpc-compose.mjs`, `phuthe-sheet-*.mjs`, `phuthe-hammer-atlas.mjs`, `phaptuong-sheet-cut.mjs`, `vohon-*.mjs`, `manh-*.mjs`, `npc-reply-*.mjs`.
- **Hồn thú (`tools/assets/enemies/`):** `beast-sheet-*.mjs`, `beast-import.mjs`, `beast-nguon.mjs`, `beast-status.mjs`, `static-sheet.mjs`.
- **Bản đồ (`tools/assets/map/`):** `build.mjs`, `iso-build.mjs`, `iso-atlas.mjs`, `iso-preview.mjs`, `comfy-guide.mjs`, `comfy-shape.mjs`, `comfy-key.mjs`, `do-luong.mjs`, `quet-chan.mjs`.
- **Hiệu ứng (`tools/assets/vfx/`):** `lpc-item.mjs`, `fx-*.mjs`, `skill-icons*.mjs`, `pixelfx-*.mjs`.
- **Giao diện (`tools/ui/`):** `ui-sheet-*.mjs`, `ui-import.mjs`, `ui-kit-preview.mjs`, `menu-icon-import.mjs`, `equip-import.mjs`, `he-icons.mjs`, `danh-hieu-*.mjs`.

### Lệnh cơ bản hay dùng
```bash
# 1. Ô nền / vật đứng (từ ComfyUI hoặc ChatGPT/Codex)
node tools/assets/map/comfy-guide.mjs <tmp>/dan_nha.png --w 3 --d 2.2 --h 1.25 --roof 1.6
node tools/assets/map/comfy-key.mjs <tmp>/vat_128.png <tmp>/vat_tach.png --shadow --holes 20
node tools/assets/map/comfy-key.mjs <tmp>/o_co_128.png <tmp>/o_co.png --diamond 128
node tools/assets/shared/gemini-import.mjs --kind tile   --cell 1 --logo off --grid 1x1 --names co_moi --out <tmp>/tile <tmp>/o_co.png
node tools/assets/shared/gemini-import.mjs --kind object --size 48x96 --cell 1 --logo off --grid 1x1 --names den_da --out <tmp>/obj <tmp>/vat_tach.png
node tools/assets/map/iso-build.mjs prop den_da <tmp>/obj/den_da.png --map thanh_hon_thon
node tools/assets/shared/normal.mjs shared/assets/sprites/iso/props/den_da.png

# 2. Biểu tượng / chân dung
node tools/assets/shared/gemini-import.mjs --kind item --icon --cell 1 --logo off --grid 1x1 --names vat_moi --out <tmp>/item <tmp>/raw.png
node tools/assets/shared/validate.mjs --register item_vat_moi --iso --tool "ChatGPT + gemini-import.mjs" --prompt "..." --note "..."

# 3. NPC phụ LPC & gói LPC parts
node tools/assets/characters/lpc-compose.mjs --lpc <repo_LPC> --game --recipe art/src/lpc/<ten>.json
node tools/assets/characters/lpc-parts.mjs --lpc <repo_LPC> [--only <ma>]

# 4. Kiểm tra toàn bộ sau khi nhập
npm run check
npm run test:assets
```

## 5. ComfyUI tự host (MCP `comfyui-pixel`)
- Chạy trên Mac trong LAN cổng `8188` (xem `MACBOOK_IP` trong `server.py` ngoài repo; kiểm hàng đợi `curl -s http://<MAC_IP>:8188/queue` trống trước khi gửi, mỗi lần 1 job).
- Workflow: SDXL base 1.0 + LoRA `pixel-art-xl` + VAE `sdxl-vae-fp16-fix`, mặc định `mode="lcm"` (8 bước, ~85s/ảnh) hoặc `mode="full"` (28 bước), xuất 1024 → scale `nearest-exact` 128 px + lượng tử 24 màu.
- **Công thức prompt:** `[tả hình bằng tiếng Anh, không dùng tên riêng Đấu La] + [góc nhìn] + [muted desaturated earthy colors + màu vùng] + [crisp pixel clusters, dark outline] + [no ground, no base, isolated on plain white background]`.
- Công trình bắt buộc dùng ảnh dẫn (`comfy-guide.mjs` / `comfy-shape.mjs`) + `init_image`, `denoise=0.70–0.75`. Ô nền xin texture vuông nhìn từ trên xuống liền mép rồi `comfy-key --diamond 128`.

## 6. Ghi công & Kiểm duyệt cục bộ
1. Mọi asset mới vào `shared/assets/` phải đăng ký qua `validate.mjs --register` (hoặc `NGUON.md` riêng cho `beast-anim` / `phuthe-anim`), ghi đúng nhóm trong `art/CREDITS.md` (tách rạch ròi **Asset tự vẽ** vs **Asset tạo bằng AI** vs **LPC / Asset ngoài**), rồi chạy `node tools/assets/shared/credits.mjs` để cập nhật `shared/assets/credits/credits.json`.
2. Mọi ô nền / vật đứng mới phải có normal map `_n.png` (lượng tử 5-bit qua `normal.mjs`).
3. Xem trước cạnh asset cùng vùng (`preview.mjs` / `iso-preview.mjs`) và kiểm thực tế trong game (`npm run dev:server` + `npm run dev:client`, mở `http://localhost:5173/choi/`).
4. Chạy `npm run check`, `npm run build`, `npm run test:assets` đạt xanh 100% trước khi gộp vào `main`.
