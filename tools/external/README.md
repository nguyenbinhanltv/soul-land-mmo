# Bộ công cụ & AI Skills ngoài (`tools/external/`)

Năm bộ công cụ mã nguồn mở được cài cục bộ (4 bộ Python dùng `uv` `.venv/` đã chặn trong `.gitignore`, 1 bộ Node thuần `pixelfx`) và tích hợp sẵn vào **`.agents/skills/`** (đồng bộ 1-1 sang **`.claude/skills/`** cho mọi harness: Claude Code, Codex, Antigravity, Gemini CLI, Cursor, OpenCode, Copilot):

| Công cụ | Nguồn & Giấy phép | Vai trò trong Soul Land | Lệnh `npm` | Skill AI |
|---|---|---|---|---|
| **PixelFX** | [patch-gg/pixelfx](https://github.com/patch-gg/pixelfx) (`MIT`, Node thuần) | 244 hiệu ứng VFX pixel art viết bằng code + công cụ phác thảo/render/kiểm tra, xuất sprite sheet offline nhập vào game qua `pixelfx-import.mjs` (`fx_pfx_*`) | `npm run ext:pixelfx -- <lệnh>` | `.agents/skills/pixelfx/SKILL.md` |
| **AssetCat** | [digitalhobbit/assetcat](https://github.com/digitalhobbit/assetcat) (`MIT`, Python) | Lập chỉ mục, tìm kiếm, xem contact sheet, kiểm tra bản quyền & AI provenance cho kho ảnh RAW 2,1 GB tại `../Soul_Land_ArtSrc` | `npm run ext:assetcat -- <lệnh>` | `.agents/skills/assetcat/SKILL.md` |
| **SpriteFX** | [HoangLong256/spritefx](https://github.com/HoangLong256/spritefx) (`MIT`, Python) | Sinh hiệu ứng VFX pixel art từ file JSON spec (chém, nổ, băng, sét, lửa, vòng trận, hào quang) khóa bảng màu + audit pixel/motion tự động | `npm run ext:spritefx -- <lệnh>` | `.agents/skills/spritefx/SKILL.md` |
| **Agent Sprite Forge** | [0x0funky/agent-sprite-forge](https://github.com/0x0funky/agent-sprite-forge) (`MIT`, Python) | Dây chuyền tạo sprite 2D, ảnh → video → sprite animation, bản đồ 2D, pixel-look từ ảnh mẫu, kèm QA/đóng gói engine | `npm run ext:forge -- <script.py> ...` | `.agents/skills/agent-sprite-forge/SKILL.md` |
| **Spine Animation AI** | [GenielabsOpenSource/spine-animation-ai](https://github.com/GenielabsOpenSource/spine-animation-ai) (`PolyForm NC 1.0` — **phi thương mại**, Python) | Tách bộ phận nhân vật, định vị tự động bằng OpenCV SIFT, dựng xương Spine JSON v4.2, đóng atlas và xuất trang HTML5 Spine Web Player | `npm run ext:spine -- <script.py> ...` | `.agents/skills/spine-animation-ai/SKILL.md` |

> [!WARNING]
> **Lưu ý giấy phép Spine Animation AI:** sử dụng giấy phép **PolyForm Noncommercial 1.0.0** (chỉ dùng cho mục đích phi thương mại / thử nghiệm; nếu thương mại hóa game, không dùng tài nguyên sinh trực tiếp từ công cụ này hoặc mua giấy phép thương mại). Ba công cụ còn lại (**AssetCat**, **SpriteFX**, **Agent Sprite Forge**) đều mang giấy phép **MIT**.

## Cài lại môi trường Python trên máy mới (dùng `uv`)

```powershell
# 1. AssetCat
cd tools/external/assetcat; uv sync

# 2. SpriteFX
cd tools/external/spritefx; uv venv --clear; uv pip install -e ".[test]"

# 3. Agent Sprite Forge
cd tools/external/agent-sprite-forge; uv venv --clear; uv pip install -r requirements.txt

# 4. Spine Animation AI
cd tools/external/spine-animation-ai; uv venv --clear; uv pip install opencv-python Pillow numpy
```

## Lệnh nhanh thường dùng

```powershell
# Quản lý & duyệt kho ảnh RAW 2,1 GB (D:\METAGRIT\Soul_Land_ArtSrc)
npm run ext:assetcat -- stats
npm run ext:assetcat -- search phong_lang
npm run ext:assetcat -- serve              # mở giao diện web duyệt ảnh cục bộ

# Sinh và kiểm duyệt hiệu ứng VFX pixel art (SpriteFX)
npm run ext:spritefx -- doctor
npm run ext:spritefx -- build examples/slash.json --out D:\tmp\vfx-out

# Kiểm tra tuyến sinh ảnh/video của Agent Sprite Forge
npm run ext:forge -- --help

# Đóng gói atlas / xem trước xương Spine 2D
npm run ext:spine -- make_atlas.py --help
npm run ext:spine -- position_parts.py --help
```

## Tích hợp với dây chuyền Soul Land
- **Kho RAW:** mọi ảnh đầu vào / đầu ra trung gian đặt ngoài Git tại `../Soul_Land_ArtSrc` (hoặc thư mục tạm ngoài repo).
- **Nhập vào game:** sau khi sinh VFX từ `spritefx` hoặc sprite từ `agent-sprite-forge`, đưa qua dây chuyền `tools/assets/shared/validate.mjs --register` (hoặc `tools/assets/vfx/pixelfx-import.mjs`), cập nhật `art/CREDITS.md`, và chạy `npm run check` trước khi gộp về `main`.
