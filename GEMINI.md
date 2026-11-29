# Hướng dẫn cho Antigravity / Gemini CLI

Đọc `AGENTS.md` và `CLAUDE.md` để nắm đầy đủ luật cốt lõi, quy trình **Local-First**, cấu trúc `tools/` và bảng "sửa hệ thống X thì đọc file Y" (`GAME_DESIGN.md`, `docs/quyet-dinh.md`, `CONTRIBUTING.md`).

- **Agent Skills dùng chung (21 skill):** nằm tại `.agents/skills/` (chuẩn mở Agent Skills, đồng bộ tự động 1-1 sang `.claude/skills/` qua `npm run skills:sync` và kiểm định trong `npm run check`).
- **Luật bắt buộc trước khi xong việc:** chạy `npm run check`, `npm run build`, và bài kiểm thử/bot cục bộ liên quan (`npm run test:unit`, `npm run bot:local -- --only <nhóm> [--pg]`). Không dùng `--no-verify`.
- **Ngôn ngữ:** giao diện, chú thích, commit viết bằng tiếng Việt, dùng đúng tên gốc Đấu La Đại Lục.
