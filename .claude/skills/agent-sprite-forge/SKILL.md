---
name: agent-sprite-forge
description: Bộ 5 quy trình sản xuất tài sản game 2D bằng AI + Python tất định từ Agent Sprite Forge (`generate2dsprite`, `video2dsprite`, `generate2dmap`, `generate2dmedia`, `codeart2d`): tạo ảnh gốc chuẩn (master still), chuyển ảnh → video → sprite animation mượt (tách nền soft-matte, căn khung, chọn vòng lặp, đo nhịp), xử lý pixel-look 1× theo ảnh mẫu tham chiếu, dựng bản đồ/nền 2D, và vẽ bằng code khi không có model sinh ảnh. Dùng khi cần nguyên mẫu nhân vật/hồn thú/vật đứng mới, chuyển clip video thành sprite sheet, hoặc tinh chỉnh pixel-look tự động.
license: MIT
---

# Agent Sprite Forge — Dây chuyền tạo Sprite & Animation 2D

> **Tích hợp Soul Land:** Cài sẵn tại `tools/external/agent-sprite-forge/` (`.venv` Python với `numpy`, `Pillow`, `scipy` do `uv` dựng, giấy phép MIT). Chạy mọi script qua `npm run ext:forge -- <đường-dẫn-script.py> [tham số]`. Mọi tệp xuất tạm bắt buộc đặt **ngoài repo** (hoặc trong `../Soul_Land_ArtSrc/`).

## Kiểm tra năng lực máy (chạy đầu phiên)
```powershell
npm run ext:forge -- skills/generate2dmedia/scripts/forge_doctor.py --host-tools none
```
Lệnh in bảng `ROUTES` cho biết máy hiện có API key nào (OpenAI, Gemini, xAI, BytePlus, fal.ai) hoặc CLI cục bộ nào (Codex / Grok CLI) đang sẵn sàng. **Không bao giờ ghi API key vào repo Git.**

## 5 Sub-skill bên trong (`tools/external/agent-sprite-forge/skills/`)
Đọc đúng `SKILL.md` của phân nhánh trước khi chạy thao tác sâu:

| Sub-skill | File đặc tả | Khi nào dùng | Script chính |
|---|---|---|---|
| **`generate2dsprite`** | `tools/external/agent-sprite-forge/skills/generate2dsprite/SKILL.md` | Tạo master still, sprite sheet vật đứng/biểu tượng/hồn thú, chế độ **pixel-look 1×** bám lưới ảnh mẫu (`pixel_look.py`), đóng gói frame + bảng màu | `skills/generate2dsprite/scripts/pixel_look.py`, `build_animation_clips.py` |
| **`video2dsprite`** | `tools/external/agent-sprite-forge/skills/video2dsprite/SKILL.md` | Từ 1 master still đã duyệt → tạo clip video cho từng động tác (`idle`, `walk`, `attack`, `hurt`), tách nền, căn chân, tự chọn vòng lặp mượt và đọc lại lưới pixel (`pixel_motion.py`) | `skills/video2dsprite/scripts/video2dsprite.py`, `sprite_set.py`, `pixel_motion.py` |
| **`generate2dmap`** | `tools/external/agent-sprite-forge/skills/generate2dmap/SKILL.md` | Sinh tileset, prop pack, nền parallax, kiểm tra va chạm & đường đi, xuất sang Tiled / Godot / LDtk | `skills/generate2dmap/scripts/...` |
| **`generate2dmedia`** | `tools/external/agent-sprite-forge/skills/generate2dmedia/SKILL.md` | Tầng định tuyến gọi API / CLI cục bộ thống nhất (`route_media.py`), kiểm tra chi phí, quản lý tuyến sinh ảnh/video | `skills/generate2dmedia/scripts/route_media.py`, `forge_doctor.py` |
| **`codeart2d`** | `tools/external/agent-sprite-forge/skills/codeart2d/SKILL.md` | **Phương án dự phòng tường minh** (chỉ khi yêu cầu vẽ bằng code hoặc `route_media.py` trả `no-route`): vẽ PixelSpec JSON, SVG, autotile, khung dẫn pose | `skills/codeart2d/scripts/...` |

## Quy tắc tích hợp vào Soul Land
1. **Dùng chế độ `pixel` hoặc `pixel-look` (`pixel_look.py`):** Soul Land dùng pixel art sắc nét (alpha nhị phân 0/255, viền `#1a1020`, không bóng/hào quang vẽ cứng). Đọc thêm `tools/external/agent-sprite-forge/skills/generate2dsprite/references/pixel-looks.md`.
2. **Kiểm định theo chuẩn Soul Land:** sau khi Forge xuất khung ảnh ra thư mục tạm, luôn đưa qua dây chuyền gốc của Soul Land (`tools/assets/shared/normalize.mjs` / `pack.mjs` / `normal.mjs` / `validate.mjs --register` hoặc `beast-sheet-check.mjs` / `phuthe-sheet-check.mjs`).
3. **Bản quyền & Ghi công:** ghi rõ model/route đã tạo + `Agent Sprite Forge (MIT)` vào `art/CREDITS.md` (hoặc `NGUON.md` riêng của loài) rồi chạy `npm run check`.
