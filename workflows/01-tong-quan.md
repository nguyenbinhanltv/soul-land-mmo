# 01. Tổng quan quy trình Local-First

## Nguyên tắc
1. **Làm việc trực tiếp ở máy cục bộ:** không tốn thời gian đẩy PR nháp, chờ GitHub Actions preview hay phê duyệt chéo trên GitHub.
2. **Chất lượng được khóa ngay tại máy trước khi commit:** mọi thay đổi đều đi qua hook `PostToolUse` (`.claude/settings.json` → `tools/core/check.mjs --hook`), git `pre-commit` (`.githooks/pre-commit`) và bộ kiểm tra đầy đủ `npm run check` (18 bước).
3. **Nguồn sự thật duy nhất:** luật cốt lõi ở `CLAUDE.md`, số liệu cân bằng ở `shared/data.ts`, quyết định ở `docs/quyet-dinh.md`, thiết kế ở `docs/design/` (mục lục `GAME_DESIGN.md`).
4. **Kho Git nhẹ và sạch:** toàn bộ ảnh/âm thanh thô (RAW) lưu tại `D:\METAGRIT\Soul_Land_ArtSrc` (chỉ mục hóa bằng `assetcat`), không đưa vào Git.

## Nhịp phát triển chuẩn
```text
Đọc tài liệu miền (CLAUDE.md -> docs/*)
  └─ Sửa code / tài sản trực tiếp trên máy (Hook tự typecheck sau mỗi Edit/Write)
       └─ Chạy cổng kiểm cục bộ:
            • Tài liệu / ảnh: npm run check
            • Code / tools:   npm run check && npm run build && npm run test:unit
            • Server / SQL:   npm run bot:local -- --only <nhóm> [--pg]
            └─ Commit thẳng vào main (không --no-verify)
                 └─ Khi muốn ra bản prod: chạy tay workflow Release -> Promote
```
