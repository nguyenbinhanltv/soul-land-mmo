---
name: assetcat
description: Tìm kiếm, kiểm tra bản quyền/nguồn gốc AI và kéo tài nguyên game (sprite, tileset, âm thanh, nhạc, phông chữ) từ kho ảnh nguồn cục bộ đã lập chỉ mục bằng `assetcat` (`npm run ext:assetcat`). Dùng khi cần tra xem trong kho `../Soul_Land_ArtSrc` đang có ảnh RAW nào, xem contact sheet, kiểm giấy phép hoặc trích xuất ảnh có ghi nguồn vào dự án.
license: MIT
---

# Kho tài nguyên cục bộ (`assetcat`)

> **Tích hợp Soul Land:** Công cụ cài sẵn tại `tools/external/assetcat/` (môi trường Python `.venv` do `uv` dựng, giấy phép MIT). Chạy mọi lệnh qua `npm run ext:assetcat -- <lệnh>`. Kho ảnh RAW dung lượng lớn (~2,1 GB) nằm ngoài Git tại `D:\METAGRIT\Soul_Land_ArtSrc` (biến môi trường `ART_SRC_DIR`).

## Lệnh tìm kiếm & kiểm tra (`--json` khi agent đọc kết quả)

```powershell
npm run ext:assetcat -- stats --json
npm run ext:assetcat -- packs --json
npm run ext:assetcat -- search --packs beast
npm run ext:assetcat -- search phong_lang --json
npm run ext:assetcat -- search --type sprite,sheet --json
npm run ext:assetcat -- show <pack-hoac-file> --json
npm run ext:assetcat -- sheet <pack> [thu-muc]     # dựng contact sheet PNG để xem bằng mắt
npm run ext:assetcat -- serve                      # mở giao diện web duyệt kho ảnh cục bộ
```

## Khởi tạo / cập nhật chỉ mục (khi thêm nhiều ảnh RAW mới vào `../Soul_Land_ArtSrc`)
```powershell
npm run ext:assetcat -- init D:\METAGRIT\Soul_Land_ArtSrc
npm run ext:assetcat -- index
```

## Nguyên tắc sử dụng
1. **Xem trước khi chọn:** luôn mở contact sheet (`assetcat sheet`) hoặc ảnh thật bằng đường dẫn tuyệt đối trước khi đề xuất asset, không chỉ đoán qua tên file.
2. **Kiểm tra giấy phép & AI provenance:** đọc `license`, `license_info` và `ai_generated` từ `show <pack> --json`. Nếu `license` là `unknown`, báo chủ repo xác minh trước khi đưa vào `shared/assets/`.
3. **Kéo file có truy vết:** dùng `pull` kèm `--manifest` thay vì copy tay để luôn giữ nguyên file giấy phép và bản ghi nguồn gốc:
   ```powershell
   npm run ext:assetcat -- pull <pack|folder|file> --to <thu-muc-tam> --manifest <thu-muc-tam>/sources.toml --dry-run
   ```
4. **Sau khi kéo về Soul Land:** đưa ảnh qua dây chuyền `tools/assets/` (normalize/pack/normal/validate), cập nhật `art/CREDITS.md` và chạy `npm run check`.

Chi tiết đầy đủ upstream: `tools/external/assetcat/skills/assetcat/SKILL.md`.
