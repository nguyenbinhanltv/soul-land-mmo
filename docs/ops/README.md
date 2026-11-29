# Vận hành (docs/ops)

Chạy game ở máy, CI / CD, deploy lên prod. Thiết kế game ở `docs/design`, kiến trúc ở `docs/tech`, ảnh / âm thanh ở `docs/art`.

| Việc | Trang |
|---|---|
| Lệnh dev, bot, PostgreSQL / Supabase test, tài khoản test, lệnh GM, nhiều phiên song song | [chay-local.md](chay-local.md) |
| CI của PR: job, mức bot, cách đọc kết quả | [ci.md](ci.md) |
| Release → Promote → ArgoCD, quay lui, thông số image / pod, thiết lập GCP một lần | [trien-khai.md](trien-khai.md) (cùng `deploy/gcp/README.md`) |
| Repo GitOps `soul-land-gitops` (chỉ liên kết, không bí mật) | [gitops.md](gitops.md) |
| DB, migration, Redis, sao lưu | [db-redis-sao-luu.md](db-redis-sao-luu.md) |
| Đăng nhập Google (`GOOGLE_CLIENT_ID` ConfigMap, `GOOGLE_TICKET_SECRET` Secret `soul-land-env`) | [sso-google.md](sso-google.md) |
| Cache tài sản tĩnh, Cloudflare | [cache-cloudflare.md](cache-cloudflare.md) |
| Kho asset riêng (gói giấy phép hạn chế) | [../asset-rieng.md](../asset-rieng.md) |
| Tài khoản test cho chủ repo | [../test-accounts.md](../test-accounts.md) |
| Sự cố hay gặp | [su-co.md](su-co.md) |

## Route hiện hành
Trang giới thiệu nằm ở `/` và game nằm ở `/choi/`. Khi đổi hạ tầng cần giữ đúng: Authorized JavaScript origins của Google, rule bypass Cloudflare (`/api/*`, `/matchmake/*`, `/health`, `/live`), và các liên kết trong `docs/ops/`.

## Luật chung cho vận hành
- Prod là một bản, không staging; merge `main` không tự deploy (Q31 ở `docs/quyet-dinh.md`).
- Supabase là DB **test**; prod không bao giờ trỏ từ máy dev, bot, đo tải, `seed:test` (Q39 ở `docs/quyet-dinh.md`).
- Không ghi key / mật khẩu / giá trị Secret vào repo, issue, PR, log.
- Worker / agent không chạy lệnh vào GCP, cụm hay repo GitOps thật.
