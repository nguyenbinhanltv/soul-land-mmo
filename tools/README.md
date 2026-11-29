# Kiến trúc thư mục `tools/`

Toàn bộ công cụ phát triển, kiểm thử và sản xuất tài sản được tổ chức theo miền chức năng:

| Thư mục | Vai trò | Lệnh `npm` chính |
|---|---|---|
| `tools/core/` | Typecheck (`check.mjs`), chạy bot cục bộ (`bot-local.mjs`), kiểm tài liệu (`docs-check.mjs`), ngân sách bundle (`bundle-budget.mjs`), sinh trang landing (`landing-gen.mjs`) | `npm run check`, `npm run bot:local`, `npm run budget` |
| `tools/checks/` | Cổng kiểm chất lượng cục bộ: CSS tokens/owner, global Maps, kho asset riêng, dung lượng nguồn hồn thú, bot image | chạy tự động trong `npm run check` |
| `tools/ui/` | UI Kit Mực + Giấy (check/cut/prompt/import/preview), biểu tượng menu/thành tựu/lịch/danh hiệu/trang bị, con trỏ chuột, kiểm kê CSS | `npm run ui:check`, `ui:cut`, `ui:import`, `ui:preview`, `ui:inventory` |
| `tools/sfx/` | Xử lý, cân âm lượng, xác thực và xem trước hiệu ứng âm thanh (SFX G2 CC0) và âm nền vòng lặp (`bed.mjs`) | `npm run audio:sfx`, `npm run test:audio` |
| `tools/music/` | Sáng tác nhạc nền ngũ cung bằng code (`compose.mjs`, `songs/`, `lib/`) và kiểm tra độ dài vòng lặp 1024 mẫu | `node tools/music/validate.mjs` |
| `tools/assets/characters/` | Hồn sư LPC (`lpc-parts`, `lpc-compose`, `lpc-mannequin`), NPC reply, Võ Hồn (`vohon-*`, `manh-*`), Phụ thể/Vũ khí (`phuthe-*`), Pháp tướng (`phaptuong*`) | `npm run phuthe:check`, `phuthe:status`, `vohon:check` |
| `tools/assets/enemies/` | Hoạt ảnh hồn thú (`beast-sheet-*`, `beast-import`, `beast-status`, `beast-nguon`) | `npm run beast:check`, `beast:status`, `beast:import`, `beast:nguon` |
| `tools/assets/map/` | Dựng bản đồ Tiled (`build.mjs`, `layouts/`), đo luồng di chuyển (`do-luong.mjs`), quét ô chặn (`quet-chan.mjs`), ô & vật isometric (`iso-*`, `prop-clip`, `sen-*`) | `npm run map:build`, `map:preview`, `map:luong`, `test:luong` |
| `tools/assets/vfx/` | Hiệu ứng kỹ năng (`skill-vfx/`) và hiệu ứng pixel (`pixelfx/`, `pixelfx-import`) | `node tools/assets/vfx/pixelfx-import.mjs` |
| `tools/assets/shared/` | Thư viện lõi PNG/bảng màu/normal map/đóng gói/kiểm định (`lib.mjs`, `validate.mjs`, `quality.mjs`, `normal-quant.mjs`, `credits.mjs`, `import-pack.mjs`) | `npm run test:assets` |
| `tools/external/` | 5 bộ công cụ & AI skills mã nguồn mở cài cục bộ (Node + Python/`uv`): **PixelFX**, **AssetCat**, **SpriteFX**, **Agent Sprite Forge**, **Spine Animation AI** | `npm run ext:pixelfx`, `ext:assetcat`, `ext:spritefx`, `ext:forge`, `ext:spine` (`tools/external/README.md`) |
