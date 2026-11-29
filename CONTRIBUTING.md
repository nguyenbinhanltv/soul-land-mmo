# Quy trình phát triển Local-First

Dự án áp dụng **quy trình Local-First** tối ưu tốc độ: toàn bộ phát triển, kiểm tra, chạy thử và duyệt diễn ra **trực tiếp trên máy cục bộ** — không tạo issue trung gian, không mở PR nháp và không chờ preview CI trên GitHub trước khi gộp.

Đọc trước: `CLAUDE.md` (luật cốt lõi, lệnh, cấu trúc `tools/`), `GAME_DESIGN.md` (mục lục thiết kế), `ROADMAP.md` và `docs/quyet-dinh.md`. Chi tiết chạy máy: `docs/ops/chay-local.md`.

## 1. Vòng làm việc tại máy (Local Loop)

1. **Xác định phạm vi nhỏ, rõ mục tiêu:** đọc đúng tài liệu thiết kế liên quan theo bảng trong `CLAUDE.md`.
2. **Thực thi trực tiếp ở local:** làm trên `main` (hoặc nhánh cục bộ ngắn hạn rồi gộp thẳng vào `main` tại máy). Không cần mở PR GitHub.
3. **Kiểm tra tự động tại máy (bắt buộc trước khi commit):**
   - **Đổi tài liệu / ảnh / âm thanh:**
     ```bash
     npm run check
     ```
     (Nếu sửa `art/CREDITS.md` hoặc `NGUON.md`, chạy `node tools/assets/shared/credits.mjs` trước để cập nhật `shared/assets/credits/credits.json`.)
   - **Đổi code (`server/`, `client/`, `shared/`, `tools/`, `server/sql/`):**
     ```bash
     npm run check
     npm run build
     npm run test:unit
     ```
   - **Đổi logic phòng / DB / SQL:** chạy thêm bot cục bộ cho nhóm liên quan (thêm `--pg` khi đổi `server/` hoặc SQL):
     ```bash
     npm run bot:local -- --only <nhóm> [--pg]
     ```
     (Giới hạn tối đa 2 lượt bot đồng thời trên máy; xem danh sách nhóm bằng `npm run bot:local -- --help`.)
4. **Commit & Push:** commit nhỏ, thông điệp tiếng Việt rõ ràng; không dùng `--no-verify`, không force push `main`. Đẩy lên `origin/main` khi hoàn tất một mốc ổn định.

## 2. Quy tắc giữ nguyên

- **Server-authoritative:** luật chơi chỉ ở `server/src/rooms/`, số cân bằng chỉ ở `shared/data.ts`.
- **Không lưu ảnh/âm thanh thô (RAW) vào Git:** toàn bộ file nguồn PNG/âm thanh thô lưu tại thư mục cục bộ `D:\METAGRIT\Soul_Land_ArtSrc` (quản lý bằng `assetcat`); repo chỉ giữ tài sản runtime tối ưu (`shared/assets/`) và hồ sơ nguồn/giấy phép (`art/CREDITS.md`, `NGUON.md`).
- **Không ghi bí mật:** không commit key, mật khẩu, token hay `.env`.
- **SQL mới:** đặt tên tăng dần `server/sql/00N_<tên>.sql`, chạy lại an toàn, bật RLS, sửa cả `PgStore` lẫn `MemoryStore`.
- **Cơ sở dữ liệu test:** Supabase chỉ làm DB test; **không bao giờ** trỏ bot hay migration vào DB prod.

## 3. Triển khai Production (khi chủ repo quyết định phát hành)

Đẩy lên `main` **không tự deploy**. Khi muốn xuất bản mới lên prod:
1. Chạy thủ công workflow **Release** (`Actions → Release → Run workflow` trên `main`) để dựng, smoke-test và đẩy Docker image lên Artifact Registry.
2. Chạy thủ công workflow **Promote** để cập nhật bản trên prod qua GitOps + ArgoCD.
Chi tiết: `docs/ops/trien-khai.md`.
