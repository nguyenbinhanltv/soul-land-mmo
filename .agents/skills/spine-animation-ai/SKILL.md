---
name: spine-animation-ai
description: Tạo hoạt ảnh xương Spine 2D (skeletal / cutout animation) từ ảnh nhân vật có sẵn (các bộ phận PNG tách rời, texture atlas, hoặc ảnh toàn thân): tách bộ phận, tự động căn vị trí bằng OpenCV SIFT + RANSAC, dựng cây xương và Spine JSON v4.2, đóng gói `.atlas` + `.png`, và xuất trang HTML5 Spine Web Player xem trước. Dùng khi cần thử nghiệm rigging xương 2D hoặc tạo hoạt ảnh Spine cho nhân vật/boss/NPC minh họa. (Lưu ý giấy phép PolyForm Noncommercial 1.0.)
license: PolyForm-Noncommercial-1.0.0
---

# Spine Animation AI — Hoạt ảnh xương 2D

> **Tích hợp Soul Land:** Cài sẵn tại `tools/external/spine-animation-ai/` (`.venv` Python với `opencv-python`, `Pillow`, `numpy` do `uv` dựng). Chạy script qua `npm run ext:spine -- <tên_script.py> [tham số]`.
> **Lưu ý giấy phép:** công cụ dùng giấy phép **PolyForm Noncommercial 1.0.0** (chỉ dùng cho mục đích phi thương mại / thử nghiệm; không dùng sản phẩm sinh trực tiếp từ công cụ này nếu thương mại hóa game mà chưa có giấy phép thương mại).

## Bộ 5 script sẵn có (`tools/external/spine-animation-ai/scripts/`)
| Script | Chức năng | Lệnh chạy |
|---|---|---|
| `split_character.py` | Tách ảnh toàn thân thành bộ phận PNG (dùng Google Gemini + OpenCV, cần `GEMINI_API_KEY` + gói `google-genai`) | `npm run ext:spine -- split_character.py <anh.png> --output-dir <tmp>/parts` |
| `position_parts.py` | Tự động căn tọa độ & thứ tự lớp các bộ phận PNG khớp ảnh mẫu toàn thân (SIFT + RANSAC) | `npm run ext:spine -- position_parts.py --reference <mau.png> --parts <tmp>/parts --output <tmp>/layout.json --debug <tmp>/debug` |
| `build_spine_json.py` | Dựng file xương & keyframe Spine JSON v4.2 (`idle`, `walk`, `run`, `attack`, `jump`, `wave`) | `npm run ext:spine -- build_spine_json.py --help` |
| `make_atlas.py` | Đóng gói các bộ phận PNG thành `<ten>.png` + `<ten>.atlas` chuẩn Spine | `npm run ext:spine -- make_atlas.py --parts <tmp>/parts --output <tmp> --name <ten>` |
| `generate_spine_player.py` | Sinh trang HTML5 Spine Web Player xem trước tương tác (không cần server) | `npm run ext:spine -- generate_spine_player.py --skeleton <a.json> --atlas <a.atlas> --atlas-image <a.png> --output <tmp>/preview.html` |

## Quy trình chuẩn
1. **Chuẩn bị bộ phận:** nếu đã có các PNG tách rời (`head`, `torso`, `left-upper-arm`...) bỏ qua bước 0. Nếu chỉ có 1 ảnh toàn thân, tách bộ phận bằng `split_character.py` (cần cài thêm `uv pip install google-genai` trong `.venv` và đặt biến môi trường `GEMINI_API_KEY`, không ghi key vào repo).
2. **Tự động định vị:** chạy `position_parts.py` với ảnh tham chiếu toàn thân, kiểm tra `debug/comparison.png` bằng mắt để chỉnh độ lệch nếu bộ phận bị che khuất.
3. **Dựng cây xương & hoạt ảnh:** hệ tọa độ Spine hướng Y lên, gốc `(0, 0)` ở giữa bàn chân (`root → hip → torso → neck → head / arms / legs`). Tham khảo định dạng v4.2, preset chuyển động và công thức đường cong cubic-bezier tại `tools/external/spine-animation-ai/SKILL.template.md` và `tools/external/spine-animation-ai/references/`.
4. **Đóng Atlas & Xem trước:** chạy `make_atlas.py` rồi `generate_spine_player.py` xuất ra thư mục tạm **ngoài repo** để duyệt trực quan trước khi dùng.
5. **Nếu cần chuyển sang sprite sheet cho Soul Land:** render/chụp các khung góc cần thiết rồi chạy dây chuyền `tools/assets/shared/normalize.mjs` → `pack.mjs` → `validate.mjs`.
