# Hướng dẫn cho agent AI (mọi công cụ)

Dự án chạy theo **quy trình Local-First** (làm trực tiếp trên máy cục bộ, không tạo PR/preview CI trên GitHub). Trước khi làm gì:

1. Đọc `CLAUDE.md` (luật cốt lõi, lệnh kiểm thử cục bộ, cấu trúc `tools/`, bảng "sửa hệ thống X thì đọc file Y") và `GAME_DESIGN.md` (mục lục số mục → file trong `docs/`). Quyết định chủ repo: `docs/quyet-dinh.md`.
2. Đọc `CONTRIBUTING.md` (quy trình Local-First).
3. **Agent Skills đa harness (21 skill):** nguồn chuẩn tại `.agents/skills/` (tự nhận trên Antigravity, Codex, Gemini CLI, Cursor, OpenCode, Copilot) và đồng bộ 1-1 sang `.claude/skills/` (Claude Code). Sửa hoặc thêm skill luôn sửa trong `.agents/skills/` rồi chạy `npm run skills:sync`.
4. Làm từng việc gọn, rõ phạm vi; không sửa lan sang phần không liên quan.
5. Trước khi chốt xong: chạy `npm run check`, `npm run build`, và bài test/bot cục bộ liên quan (`npm run test:unit`, `npm run bot:local -- --only <nhóm> [--pg]`). Không dùng `--no-verify`.
6. Giao diện, chú thích, commit viết bằng tiếng Việt, dùng đúng tên gốc Đấu La.
