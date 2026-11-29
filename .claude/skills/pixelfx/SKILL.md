---
name: pixelfx
description: Tạo, tùy biến bảng màu và xuất sprite sheet hiệu ứng VFX pixel art viết bằng code từ thư viện pixelfx (244 hiệu ứng sẵn có: lửa, nổ, nước, băng, sét, kiếm khí, đánh trúng, đạn đạo, vòng trận, thánh quang, hắc ám, trạng thái, tự nhiên, thời tiết, UI, nhặt đồ) theo vòng lặp phác thảo → render contact sheet → xem bằng mắt → tinh chỉnh. Dùng khi cần chọn hoặc tạo VFX hồn kỹ mới, đổi bảng màu theo hệ võ hồn, hoặc xuất sprite sheet `fx_pfx_*` nhập vào Soul Land qua `pixelfx-import.mjs`.
license: MIT
---

# PixelFX — Hiệu ứng VFX pixel art bằng code

> **Tích hợp Soul Land:** Cài sẵn tại `tools/external/pixelfx/` (Node >= 18 thuần, không cần cài thư viện, giấy phép MIT). Chạy mọi lệnh qua `npm run ext:pixelfx -- <lệnh>`. Danh mục 244 hiệu ứng ở `tools/external/pixelfx/docs/CATALOG.md`, hướng dẫn viết hiệu ứng mới ở `tools/external/pixelfx/docs/AUTHORING.md`.
> **Luật bản quyền & kiến trúc Soul Land (#1802):** **KHÔNG** nhúng mã runtime `pixelfx` vào client (tốn CPU từng điểm ảnh); luôn xuất sprite sheet offline rồi nhập bằng `tools/assets/vfx/pixelfx-import.mjs` (đăng ký khóa `fx_pfx_<tên>`, 15 fps, cắt gọn ≤ 2048 px, đổi màu theo `tools/assets/vfx/pixelfx/palettes.json`). **Không dùng phông Patch Pixel** (không phải MIT).

## Lệnh sử dụng (`npm run ext:pixelfx -- ...`)

```powershell
# 1. Tìm trong 244 hiệu ứng sẵn có trước khi viết mới
npm run ext:pixelfx -- list frost
npm run ext:pixelfx -- list slash loop

# 2. Render contact sheet để xem bằng mắt (ghi ra tools/external/pixelfx/records/<id>/contact.png)
npm run ext:pixelfx -- render ice/frost-nova
npm run ext:pixelfx -- render fire/torch --opts '{"palette":["#102","#215","#43a","#8cf","#fff"]}'

# 3. Xuất sprite sheet PNG + JSON (không có nhân vật mẫu để ghép lên hồn sư Soul Land)
npm run ext:pixelfx -- render ice/frost-nova --sheet --no-actor

# 4. Tạo hiệu ứng mới, kiểm tra kỹ thuật và xem thư viện trên trình duyệt cục bộ
npm run ext:pixelfx -- new arcane/soul-ring [--loop]
npm run ext:pixelfx -- check arcane/soul-ring
npm run ext:pixelfx -- gallery
```

## Quy trình chuẩn cho Soul Land
1. **Tìm hiệu ứng có sẵn trước:** chạy `npm run ext:pixelfx -- list <từ-khóa>` và đọc `tools/external/pixelfx/docs/CATALOG.md`. Phần lớn yêu cầu chỉ cần đổi `palette`, `seed`, `flip`, `angle`, `light` hoặc `meta.options` của hiệu ứng sẵn có.
2. **Xem contact sheet trước khi chọn:** chạy `render <id>` rồi mở `tools/external/pixelfx/records/<id>/contact.png` để duyệt trực quan (thư mục `records/` đã nằm trong `.gitignore`).
3. **Nếu cần hiệu ứng mới (vòng lặp phác thảo → render → nhìn → sửa):**
   - Đọc `tools/external/pixelfx/docs/AUTHORING.md` (2 buffer `color` + `light`, tọa độ cục bộ, không dùng `Math.random`, kết thúc rỗng cho one-shot, nối vòng mượt cho loop).
   - Tạo nháp bằng `npm run ext:pixelfx -- new <nhóm>/<tên>`, lặp tối thiểu 3 vòng render + xem `contact.png` và tinh chỉnh (nhanh vào/chậm ra với `ease.outQuart`, 1–2 khung chớp trắng ở lõi, bước màu rõ nét, rìa tối để đọc rõ ở 1×).
   - Chạy `npm run ext:pixelfx -- check <nhóm>/<tên>` cho tới khi 0 lỗi (không vẽ tràn khung, không lệch vòng, không ngẫu nhiên thiếu seed).
4. **Nhập vào Soul Land (`fx_pfx_*`):**
   - Khai báo hiệu ứng vào spec `tools/assets/vfx/pixelfx/lo-*.json` (chọn bảng màu theo hệ trong `palettes.json`).
   - Xem trước ngoài repo: `node tools/assets/vfx/pixelfx-import.mjs --spec tools/assets/vfx/pixelfx/<spec>.json --preview <thu-muc-tam>`.
   - Nhập chính thức (mặc định tự dùng `tools/external/pixelfx`): `node tools/assets/vfx/pixelfx-import.mjs --spec tools/assets/vfx/pixelfx/<spec>.json --allow-sha`.
   - Xác thực: `node tools/assets/vfx/pixelfx-import.mjs --check`, `npm run check`, `npm run test:assets`.

Tài liệu upstream đầy đủ: `tools/external/pixelfx/skills/pixelfx/SKILL.md`.
