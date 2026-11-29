---
name: spritefx
description: Tạo hiệu ứng hình ảnh VFX pixel art (nổ, tia đánh trúng, vệt chém, khói bụi, vòng lửa, sét đánh, vòng trận phép thuật, hào quang, cổng không gian, sóng xung kích, băng tinh) bằng cách viết file JSON spec theo khung thời gian (tick, layer, particle, noise, trail, bolt, palette ramp) để script render, lượng tử bảng màu và audit tự động thành sprite sheet sạch. Dùng khi cần thiết kế hiệu ứng hồn kỹ VFX mới cho Soul Land hoặc tạo sprite sheet hiệu ứng khóa bảng màu. Agent viết JSON spec, không vẽ tay từng pixel.
license: MIT
---

# SpriteFX — Tạo hiệu ứng VFX pixel art từ JSON Spec

> **Tích hợp Soul Land:** Cài sẵn tại `tools/external/spritefx/` (`.venv` Python do `uv` dựng, giấy phép MIT). Chạy mọi lệnh qua `npm run ext:spritefx -- <lệnh>`. Tài liệu quy tắc chi tiết nằm trong `tools/external/spritefx/references/` (`spec.md`, `craft.md`, `verify.md`) và 25+ mẫu sẵn trong `tools/external/spritefx/examples/`.

## Nguyên tắc cốt lõi
**Spec chính là hiệu ứng.** Mọi khung hình đều được dựng tất định từ file `<ten>.json`. Không chỉnh sửa tay PNG đầu ra; mọi lỗi chất lượng (pixel mồ côi, nhấp nháy, đuôi khói ngắn, độ tương phản kém) đều sửa trong JSON spec rồi `build` lại.

## Lệnh sử dụng (`npm run ext:spritefx -- ...`)
```powershell
npm run ext:spritefx -- doctor --out <thu-muc-tam-ngoai-repo>
npm run ext:spritefx -- validate <duong-dan-spec.json>
npm run ext:spritefx -- render <spec.json> --out <thu-muc-tam>
npm run ext:spritefx -- audit <spec.json> --out <thu-muc-tam>
npm run ext:spritefx -- build <spec.json> --out <thu-muc-tam>    # validate + render + audit + xuất sheet (thoát 1 nếu có lỗi)
npm run ext:spritefx -- gif <spec.json> --out <thu-muc-tam>      # xuất GIF xem trước đúng nhịp
npm run ext:spritefx -- palette-check <palette.json>
```

## Quy trình tạo một VFX hồn kỹ cho Soul Land
1. **Chọn kích thước & thời lượng:**
   - Đánh trúng / tia lửa (`hit`, `spark`): 16–32 px, 100–400 ms.
   - Nổ / vệt chém / khói / cột lửa (`explosion`, `slash`, `smoke`): 32–64 px, 0,4–1,5 s.
   - Vòng trận / hào quang / khiên lớn (`summon`, `portal`, `barrier`): 96–192 px (hỗ trợ `sections`: `start`/`loop`/`end`).
2. **Mở mẫu gần nhất** trong `tools/external/spritefx/examples/`:
   - Đánh trúng: `hit_spark.json` · Chém vũ khí: `slash.json` · Nổ: `explosion.json`, `demon_burst.json`
   - Băng: `frost_nova.json` · Sét: `lightning_strike.json` · Lửa: `campfire.json`, `fire_tornado.json`, `meteor_strike.json`
   - Hồi phục / buff: `heal_potion.json` · Triệu hồi / vòng trận: `summon.json`, `portal.json` · Khiên: `hex_barrier_hit.json`
   - Độc / thực vật: `slime_splat.json`, `petal_gust.json` · Hồn hỏa / ám khí: `will_o_wisp.json`, `black_hole.json`
3. **Viết spec JSON** (đọc `tools/external/spritefx/references/spec.md` & `craft.md`):
   - **Tăng nhanh, tắt chậm:** đỉnh ở 1/3 đầu, pha tắt dài ≥ 1,5× pha lên, khói kéo dài hơn lửa.
   - **Lõi nóng, viền nguội:** trắng/vàng trong lõi, cam/đỏ/tím ở rìa; không để đốm trắng bệt.
   - **Xói mòn thay vì alpha mờ:** chỉ alpha `0` hoặc `255` (khớp luật pixel art Soul Land!).
   - **Đọc rõ trên mọi nền:** dùng `outline: dark` hoặc bước rìa tối để nổi trên cả nền sáng/tối.
4. **Build & kiểm tra trực quan:** chạy `build` ra thư mục tạm ngoài repo, mở kiểm `review/curve.png`, `review/color.png`, `review/bg.png` (trên 3 nền tối/trung/sáng), `review/closeup.png`, và `review/<ten>.gif`.
5. **Đưa vào Soul Land:** lấy dải khung `<out>/<ten>/sheets/<ten>.png` (1 hàng đều khung, alpha nhị phân), đăng ký dạng `fx_<ten>` qua `tools/assets/shared/validate.mjs --register` (hoặc dây chuyền `tools/assets/vfx/`), ghi công `SpriteFX (MIT)` vào `art/CREDITS.md` và chạy `npm run check`.

Tài liệu upstream đầy đủ: `tools/external/spritefx/SKILL.md`.
