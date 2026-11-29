# Hướng dẫn cho AI (mọi công cụ)

Đọc `GAME_DESIGN.md` (mục lục: số mục như "mục 5.3" nằm ở file nào + luật chung), rồi **chỉ** file của hệ thống mình sửa (bảng cuối). Quyết định chủ repo: `docs/quyet-dinh.md` (không viết ngược). Quy trình Local-First: `CONTRIBUTING.md`.

## Luật cốt lõi
- Giao diện, chú thích, commit bằng tiếng Việt; dùng đúng tên gốc Đấu La.
- **Server-authoritative:** logic game chỉ ở `server/src/rooms/` (`MapRoom`; hai lớp con `ArenaRoom`, `BiCanhRoom`); client (`client/src`) chỉ hiển thị và gửi ý định.
- **Số cân bằng** chỉ ở `shared/data.ts`; tài liệu trỏ tên hằng, không chép số.
- **Trường đồng bộ mới:** khai ở `rooms/schema.ts`, đọc ở `GameScene.ts`; dữ liệu riêng gửi tin riêng; thực thể ở xa không có trong state (`interest.ts`, `beastsNear`).
- **SQL mới:** `server/sql/00N_<tên>.sql` (N kế tiếp), chạy lại an toàn, bật RLS; sửa cả `PgStore` lẫn `MemoryStore`; ghi DB một người chơi qua `this.chain(d, fn)`.
- **Ảnh / âm thanh:** nguồn, giấy phép ở `docs/art/nguon-giay-phep.md` và `art/CREDITS.md` (chạy `node tools/assets/shared/credits.mjs` sau khi sửa); ảnh thô/RAW lưu ngoài Git tại `D:\METAGRIT\Soul_Land_ArtSrc` (không commit PNG gốc vào `art/src/`); âm thanh chỉ CC0. Không ghi key / bí mật vào repo, log.
- Luật chơi đổi thì sửa đúng file thiết kế; xong việc thì cập nhật `ROADMAP.md`.
- **Quy trình Local-First (`CONTRIBUTING.md`):** làm việc trực tiếp ở local (không mở PR hay chờ preview CI trên GitHub). Luôn chạy `npm run check` (và `npm run build` + `npm run test:unit` / `bot:local` khi sửa code) ngay tại máy trước khi commit. Không `--no-verify`, không force push `main`.

## Lệnh cục bộ
- Cài đặt: `npm run install:all` · `npm run hooks` (một lần)
- Kiểm tra bắt buộc: `npm run check` (18 bước: typecheck TS, asset, map, audio, CSS tokens, global maps, credits, docs-check)
- Build & ngân sách: `npm run build` · `npm run budget`
- Test đơn vị & bot cục bộ: `npm run test:unit` · `npm run test:audio` · `npm run bot:local -- --only <nhóm> [--pg]` (tối đa 2 lượt cùng lúc)
- Chạy dev: `npm run dev:server` · `npm run dev:client` (`http://localhost:5173/choi/`)
- Cấu trúc công cụ (`tools/README.md`): `tools/core/`, `tools/checks/`, `tools/ui/`, `tools/sfx/`, `tools/music/`, `tools/assets/{characters,enemies,map,vfx,shared}/`, `tools/external/`.
- Chi tiết PostgreSQL cục bộ, tài khoản test, lệnh GM: `docs/ops/chay-local.md`. Supabase là DB test; prod không bao giờ trỏ.

## Sửa hệ thống X thì đọc Y (`docs/`)
| Hệ thống | Đọc |
|---|---|
| Võ hồn, đội hình, buff | `design/vo-hon-doi-hinh`, `trang-thai-buff` |
| Hồn hoàn / cốt / hạch, trang bị | `design/hon-hoan`, `hon-cot`, `hon-hach`, `trang-bi`, `tech/trang-bi-cai-dat` |
| Bản đồ, hồn thú, boss | `design/the-gioi-ban-do`, `hon-thu-boss`, `tech/phong-ban-do` |
| Túi, tiền, giao diện, radar | `design/kinh-te-tui-do`, `giao-dien`, `ban-do-khu-vuc`, `art/ui-kit` |
| Kinh tế, giá, cân bằng tiền | `trang-bi-kinh-te.md`, `trang-bi-kinh-te-ban-hon-hoan.md` (cạnh `design/kinh-te-tui-do`) |
| Chống gian lận | `tech/chong-gian-lan-khac-may-man-tong-mon`, `soat-gian-lan-*` + skill `anti-cheat-audit` |
| NPC, nhiệm vụ | `design/npc-dia-diem`, `nhiem-vu` |
| Tổ đội, PvP, đấu trường | `design/to-doi-pvp-dau-truong`, `tech/kenh-arena` |
| Cộng minh, tông môn, tự săn | `design/cong-minh`, `tong-mon`, `tu-san-uy-thac` |
| Cảm giác đánh, pháp tướng | `design/ky-nang-combat-phap-tuong`, `art/phap-tuong` |
| Mạng, state, phiên, Redis | `tech/giao-thuc-server`, `dong-bo-state`, `luu-tru-cong-phien`, `presence-redis` |
| DB / SQL | `tech/du-lieu-db` |
| Client, isometric, dự đoán | `tech/client-iso-du-doan`, `art/quy-cach-isometric` |
| Hiệu năng | `tech/hieu-nang-hieu-ung`, `hieu-nang-soak`, `tai-asset-vao-ban-do` |
| Ảnh, âm thanh | `art/quy-trinh-san-xuat-assets`, `art/nguon-giay-phep`, `nhan-vat-hon-thu`, `hon-thu-hoat-anh`, `hon-su-lpc`, `am-thanh` |
| Chạy local, deploy | `ops/` |

## Skill đa harness (`.agents/skills/` ↔ `.claude/skills/`)
- **Chuẩn dùng chung:** nguồn gốc tại `.agents/skills/` (Antigravity, Codex, Gemini CLI, Cursor, OpenCode, Copilot) và đồng bộ 1-1 sang `.claude/skills/` (Claude Code) qua `npm run skills:sync` (được kiểm trong `npm run check`). Luôn sửa trong `.agents/skills/` rồi đồng bộ.
- Lõi dự án (16): `roadmap-step`, `server-feature`, `client-ui`, `landing-page`, `frontend-design`, `webapp-testing`, `db-migration`, `balance-data`, `asset-gen`, `beast-anim`, `ui-kit`, `balance-review`, `anti-cheat-audit`, `soak-perf`, `bot-flakiness`, `playtest-triage`.
- Công cụ sản xuất AI ngoài (5, tại `tools/external/`): `pixelfx` (244 hiệu ứng VFX pixel viết bằng code), `spritefx` (sinh VFX pixel theo JSON spec + audit), `assetcat` (quản lý thư viện & bản quyền `D:\METAGRIT\Soul_Land_ArtSrc`), `agent-sprite-forge` (sinh sprite sheet & hoạt ảnh từ ảnh gốc), `spine-animation-ai` (rig/animation Spine 2D, phi thương mại).
- Hook `PostToolUse` tự chạy `tools/core/check.mjs --hook` sau mỗi lần Edit/Write: báo lỗi TypeScript thì sửa ngay.
