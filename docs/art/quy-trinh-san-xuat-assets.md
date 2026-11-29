# Quy trình Sản xuất Assets Đa Agent (Antigravity + Codex → Claude Code)

> Tài liệu chuẩn hóa dây chuyền sản xuất tài nguyên game (nhân vật, hoạt ảnh, cơ giáp, đấu khải, hồn thú, VFX, SFX, vật thể map, UI) theo quy trình **Local-First**, tách rõ vai trò giữa **Tầng sáng tạo Concept/Texture (Antigravity & Codex)** và **Tầng lắp ráp/tích hợp kỹ thuật (Claude Code + 21 Agent Skills)**.
> Quy cách kích thước khung/hướng/màu: `docs/art/quy-cach-isometric.md`. Giấy phép & nguồn: `docs/art/nguon-giay-phep.md`. Thao tác lệnh: skill `asset-gen`.

---

## 1. Kiến trúc 3 Tầng (Multi-Agent Asset Factory)

```mermaid
flowchart LR
    subgraph T1["Tầng 1: Concept & Texture (Antigravity / Codex)"]
        A1["Antigravity (image-generator / Art Direction)"]
        A2["Codex (image_gen / Concept Sheet & Texture)"]
        A1 --> H["Hộp Bàn Giao ngoài Git: ../Soul_Land_ArtSrc/_inbox/<batch_id>/"]
        A2 --> H
    end

    subgraph T2["Tầng 2: Lắp ráp & Tích hợp (Claude Code + Skills)"]
        H --> C1["Đọc handoff.json + kích hoạt đúng Agent Skill"]
        C1 --> C2["Cắt / Tách nền / Rig / Pixel-look / VFX / Audio / Normal Map"]
        C2 --> C3["validate.mjs + credits.mjs + manifest.json + npm run check"]
    end

    subgraph T3["Tầng 3: Kiểm duyệt Trực quan (Chủ dự án)"]
        C3 --> Q1["Mở Phòng Tập Dev (npm run dev:sandbox)"]
        Q1 --> Q2{"Đạt 60 FPS & đồng bộ mỹ thuật?"}
        Q2 -- "Đạt" --> Q3["Commit cục bộ vào main"]
        Q2 -- "Chỉnh sửa" --> T1
    end
```

### Phân vai rõ ràng (không chồng chéo)
1. **Antigravity & Codex (Tầng 1 — Sáng tạo Concept, Master Still & Texture):**
   - **Antigravity:** Định hướng mỹ thuật tổng thể, tạo concept nhân vật/trang phục/cơ giáp/đấu khải/công trình bằng `image-generator`, đối chiếu bảng màu (`art/palette.gpl`, `art/palettes/<map>.gpl`), viết Audio Cue Sheet cho SFX, tạo file hợp đồng `handoff.json`.
   - **Codex:** Sinh tờ concept texture, tileset liền mép, UI Mực + Giấy (Q49), biểu tượng, chân dung, ảnh mẫu 5 hướng bằng `image_gen` (điều khoản đầu ra OpenAI, không gán CC0).
   - **Nguyên tắc:** Tầng 1 **không** commit ảnh RAW nặng vào repo Git; mọi file gốc lưu ngoài Git tại `D:\METAGRIT\Soul_Land_ArtSrc\_inbox\<batch_id>\` (ghi đè bằng biến môi trường `ART_SRC_DIR`).
2. **Claude Code (Tầng 2 — Lắp ráp Sprite/Clip, Animation, VFX, SFX & Đưa vào Game):**
   - Sử dụng trực tiếp bộ **21 Agent Skills** tại `.claude/skills/` (đồng bộ 1-1 từ `.agents/skills/` qua `npm run skills:sync`).
   - Đọc `handoff.json` trong `_inbox/<batch_id>/` rồi chạy dây chuyền tất định (`tools/assets/*`, `tools/ui/*`, `tools/sfx/*`, `tools/external/*`) để tách nền, chuẩn hóa pixel-look 1×, cắt khung/clip, ghép animation, sinh normal map `_n.png`, đăng ký `manifest.json`, ghi `art/CREDITS.md` và chạy `npm run check`.
3. **Chủ dự án (Tầng 3 — QA trực tiếp trong Phòng Tập Dev):**
   - Kiểm tra trực quan mọi asset mới ngay trên nền bản đồ thật ở 60 FPS qua `npm run dev:sandbox` (tab **Kho Asset** & **6 Con Đường**) thay vì chỉ xem ảnh tĩnh rời rạc.

---

## 2. Hợp đồng Bàn giao (`handoff.json`) giữa Tầng 1 ↔ Tầng 2

Mọi lô ảnh/texture từ **Antigravity** hoặc **Codex** khi bàn giao cho **Claude Code** đặt trong một thư mục riêng ngoài Git:

```text
D:\METAGRIT\Soul_Land_ArtSrc\_inbox\<YYYYMMDD>_<loai>_<ten>\
├── handoff.json          # Hợp đồng máy đọc (bắt buộc)
├── concept_master.png    # Ảnh RAW gốc nguyên byte (hoặc các file sheet/texture)
├── refs/                 # (Tùy chọn) Ảnh tham chiếu bảng màu / tỷ lệ đã duyệt
└── NGUON.md              # Hồ sơ nguồn: model, prompt gốc, ngày, điều khoản (không CC0)
```

### Mẫu `handoff.json` chuẩn
```json
{
  "batchId": "20261129_mecha_co_giap_hoang",
  "createdBy": "antigravity | codex",
  "category": "character | mecha | beast | vfx | sfx | map_tile | map_prop | prop_clip | ui",
  "targetKey": "mecha_hoang",
  "recommendedSkills": ["asset-gen", "agent-sprite-forge"],
  "spec": {
    "frameSize": "160x160",
    "directions": ["s", "se", "e", "ne", "n"],
    "mirrorWest": true,
    "outline": "#1a1020",
    "palette": "art/palette.gpl",
    "fps": 10,
    "normalMap": false
  },
  "files": {
    "master": "concept_master.png"
  },
  "license": {
    "source": "AI Generated (Antigravity / Codex)",
    "isCC0": false,
    "creditsSection": "Asset tạo bằng AI"
  },
  "prompt": "<Prompt gốc đã dùng để tạo ảnh>",
  "notes": "Cần giữ khớp chân neo (80, 124), không vẽ bóng đất hoặc vòng sáng vào sprite."
}
```

### Câu lệnh chuyển giao chuẩn sang Claude Code
Khi Tầng 1 xuất xong thư mục `_inbox/<batch_id>`, chỉ cần giao cho **Claude Code**:
> *"Xử lý batch asset `../Soul_Land_ArtSrc/_inbox/<batch_id>` theo `handoff.json`, dùng đúng các Agent Skill tương ứng để tạo sprite/clip/audio, đăng ký manifest + CREDITS, chạy `npm run check` và nạp vào Phòng Tập Dev để kiểm thử."*

---

## 3. Ma trận Định tuyến Sản xuất theo 8 Hạng mục Asset

| Hạng mục | Tầng 1: Antigravity / Codex tạo gì? | Tầng 2: Claude Code dùng Skill & Tool nào? | Đầu ra chuẩn vào repo |
|---|---|---|---|
| **1. Nhân vật Chính Mới (Nam / Nữ — 6 Con Đường, KHÔNG dùng LPC cũ)** | Antigravity / Codex lên **Concept thiết kế nhân vật Nam & Nữ độc quyền mới** (tỷ lệ & phong cách Đấu La riêng theo từng con đường, không phụ thuộc sprite open-source LPC cũ) → xuất **Master Still 5 hướng (`s, se, e, ne, n`)** | `asset-gen` + **`agent-sprite-forge`** (`generate2dsprite` / `video2dsprite` tạo bộ animation mới hoàn chỉnh: `idle`, `walk`, `run`, `attack`, `cast`, `hurt`, `ult`) + `spine-animation-ai` *(tùy chọn rig xương 2D)* | `char_{path}_{m,f}_*` (96×96 hoặc 128×128, 5 hướng + lật, bộ anim mới hoàn toàn; LPC cũ chỉ giữ làm fallback trong giai đoạn chuyển đổi) |
| **2. Cơ Giáp Khổng Lồ, Pháp Tướng & Boss lớn** | Master Still 5 hướng (`s, se, e, ne, n`) hoặc concept rõ cấu trúc khớp | `agent-sprite-forge` (tách nền soft-matte, căn chân, pixel-look 1×, lặp idle/walk/attack) + `spine-animation-ai` *(tùy chọn rig xương 2D phi thương mại)* + `phaptuong-sheet-cut.mjs` | `mecha_{hoang,tu,hac,hong}`, `pt_*` (160×160 – 192×192) |
| **3. Hồn Thú / Enemies & Hồn Linh** | Concept hoặc sheet 5 hướng; mô tả hành vi đánh/gầm/bị đánh | `beast-anim` + `agent-sprite-forge` + `tools/assets/enemies/` (`beast-sheet-*.mjs`, `beast-import.mjs`) | `beast_<loai>_anim` (64–192 px, 5 hướng + lật) |
| **4. VFX (Hồn kỹ, Hồn Đạo Pháo, Tà Khí, Kim Long Trảo)** | Đặc tả bảng màu hệ, cảm giác nhịp, hình khối *(không cần vẽ từng frame bằng AI)* | **Ưu tiên:** `pixelfx` (244 hiệu ứng code sẵn → `tools/assets/vfx/pixelfx-import.mjs`) và **`spritefx`** (viết JSON spec → render lượng tử màu + audit tự động) | `fx_pfx_*`, `fx_sfx_*` (15 fps, cắt sát khung, sạch viền) |
| **5. SFX & Nhạc nền (Audio)** | Bảng đặc tả âm thanh (Audio Cue Sheet: cao độ, chất liệu, độ dài, tình huống) | `assetcat` (tra kho CC0 cục bộ ở `../Soul_Land_ArtSrc`) + `tools/sfx/` & `tools/music/compose.mjs` (chuẩn hóa âm lượng, xuất `.ogg`, chỉ CC0) | `shared/assets/audio/sfx/*.ogg`, `music/*.ogg` |
| **6. Ô nền & Vật thể Map (Tiles / Props / Công trình)** | Texture vuông liền mép (tile) hoặc concept công trình/vật đứng theo `art/palettes/<map>.gpl` | `asset-gen` + `agent-sprite-forge` (`generate2dmap`) + `tools/assets/map/` (`comfy-key.mjs --diamond`, `gemini-import.mjs`, `iso-build.mjs`) + `tools/assets/shared/normal.mjs` | `shared/assets/iso/tiles/*`, `props/*` + normal map `*_n.png` (5-bit) |
| **7. Vật thể có Hoạt ảnh (Prop Clips: lửa, năng lượng, đài phun)** | Ảnh vật thể tĩnh gốc + mô tả vùng hiệu ứng động | `asset-gen` + `agent-sprite-forge` (`video2dsprite` khóa thân tĩnh) hoặc `spritefx` phủ lớp động lên prop tĩnh | `prop_clip_*` (4–8 khung lặp mượt, không rung thân) |
| **8. UI / Icon / Chân dung / Thẻ Con Đường** | Tờ concept theo kit **Mực + Giấy (Q49)** và swatch `art/palette.gpl` | `ui-kit` + `tools/ui/` (`ui-import.mjs`, `menu-icon-import.mjs`, `equip-import.mjs`, `manh-compose.mjs`) | `ui2_*`, `gi_*`, `item_*`, `portrait_*` (2× & 1×) |

---

## 4. Cổng Kiểm Định Bắt Buộc (Local QA Gate)

Trước khi Claude Code báo hoàn thành bất kỳ batch asset nào:

1. **Đăng ký & Kiểm chuẩn kỹ thuật:**
   ```bash
   node tools/assets/shared/validate.mjs --register <key> ...
   node tools/assets/shared/credits.mjs
   ```
2. **Dọn lưu trữ & Bản quyền:**
   - Ảnh RAW gốc nằm ở `../Soul_Land_ArtSrc/` (lập chỉ mục tra cứu bằng `npm run ext:assetcat`).
   - Trong `art/src/<loai>/<ten>/` chỉ lưu hồ sơ nhẹ (`NGUON.md`, `nguon.json`, `*.prompt.txt`), **không** đưa PNG RAW dung lượng lớn vào Git.
   - Ghi rõ nguồn AI (Antigravity / Codex) hoặc giấy phép mở (LPC / CC0 / MIT) vào `art/CREDITS.md` — **không bao giờ gán CC0 cho ảnh AI**.
3. **Kiểm tra tự động toàn dự án:**
   ```bash
   npm run check
   npm run test:assets
   npm run budget
   ```
4. **Nghiệm thu trực quan trên Phòng Tập Dev:**
   - Chạy `npm run dev:sandbox` → mở `http://localhost:5173/choi/?sandbox=1`.
   - Bật tab **Kho Asset** (hoặc **6 Con Đường**) để kiểm tra animation, căn chân, lớp che khuất, VFX/SFX và khung hình thực tế.
   - Sau khi chủ dự án chốt đạt → chuyển trạng thái batch sang `done` (có thể dời `_inbox/<batch_id>` sang `../Soul_Land_ArtSrc/_archive/`).
