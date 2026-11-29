# Kiểm tra cục bộ (thay thế CI PR trên GitHub)

Dự án đã chuyển sang quy trình **Local-First**: bỏ toàn bộ CI preview/PR trên GitHub (`check.yml`, `playwright-cache.yml`, `beast-status.yml`) để tiết kiệm thời gian chờ đợi. Mọi kiểm tra chạy trực tiếp trên máy cục bộ trước khi commit.

## Lệnh kiểm tra cục bộ

| Lệnh | Nội dung kiểm tra | Khi nào chạy |
|---|---|---|
| `npm run check` | 18 bước tự động: TypeScript server/client, `validate`, `quality`, `normal-quant`, `lpc-parts`, `iso-atlas`, `music/validate`, `map:build --check`, `quet-chan`, `landing-gen --check`, `validate-sfx`, `check-private-assets`, `check-beast-src`, `check-css-class-owner`, `check-css-tokens`, `check-global-maps`, `credits --check`, `docs-check` | **Bắt buộc** sau mọi thay đổi |
| `npm run build && npm run budget` | Build bản production client + kiểm ngân sách dung lượng JS/CSS/ảnh | Khi sửa `client/` hoặc `shared/` |
| `npm run test:unit` | Toàn bộ unit test cho assets, bản đồ, server và client | Khi sửa code / tools |
| `npm run test:audio` | Kiểm tra SFX, nhạc nền ngũ cung và danh mục âm thanh | Khi sửa âm thanh / `tools/sfx` / `tools/music` |
| `npm run bot:local -- --only <nhóm> [--pg]` | Chạy bot giả lập cục bộ (tự bật server nhẹ, tối đa 2 lượt, hỗ trợ PostgreSQL dùng chung với `--pg`) | Khi sửa logic game, `MapRoom`, DB hoặc SQL |

## GitHub Actions còn giữ (chỉ cho phát hành Prod)
- `.github/workflows/release.yml`: chạy tay (`workflow_dispatch`) trên `main` để dựng Docker image, chạy smoke test container với PostgreSQL, quét Trivy CRITICAL và đẩy lên Artifact Registry (fail-closed nếu có `ASSETS_DEPLOY_KEY` nhưng lỗi clone kho asset riêng).
- `.github/workflows/promote.yml`: chạy tay để mở PR cập nhật tag ảnh trên repo GitOps cho ArgoCD đồng bộ lên prod (`docs/ops/trien-khai.md`).
