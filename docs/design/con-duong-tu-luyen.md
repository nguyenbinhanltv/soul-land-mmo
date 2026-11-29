# Con Đường Tu Luyện & Đa Nhân Vật v2

> Tài liệu thiết kế chính thức cho kiến trúc **v2 ("Đấu La: Kỷ Nguyên Vạn Đạo")**: chọn Giới tính Nam/Nữ, tối đa 3 ô nhân vật mỗi tài khoản, 6 Con Đường Tu Luyện xuyên thời đại Đấu La 1 → 4, Tổ đội Vạn Đạo Cộng Hưởng, Tự Săn an toàn và Chính–Tà Opt-in.
> Dữ liệu và hàm thuần nằm ở `shared/v2.ts` và `shared/sandboxPaths.ts`; logic server nằm ở `server/src/rooms/paths/index.ts`; quy cách nhân vật mới (không dùng LPC cũ) ở `docs/art/nhan-vat-v2.md`.

## 5.26 Con đường tu luyện và Đa nhân vật v2

### Đa nhân vật (3 ô / tài khoản) & Điện Khởi Đạo
- Mỗi tài khoản tạo tối đa `MAX_CHAR_SLOTS` (3) ô nhân vật độc lập (`player_chars`, `044_player_chars.sql`), đăng nhập chọn ô nhân vật qua `POST /api/chars`, `/api/chars/create`, `/api/chars/select`, `/api/chars/delete`, `/api/chars/repath` (`client/src/charSelectV2.ts`).
- Mỗi nhân vật chọn **Giới tính (`male` / `female`)** và **1 trong 6 Con Đường Tu Luyện**.
- **Trùng Tu Chuyển Đạo:** mỗi nhân vật được phép đổi Con Đường **1 lần miễn phí** khi cấp ≤ `REPATH_MAX_LEVEL` (30).
- Tài khoản v1 cũ có sẵn võ hồn được tự động bọc thành Nhân vật Ô #1 (`hon_su`), giữ nguyên toàn bộ vật phẩm và tiến độ.
- **Ranh giới chia sẻ:** quỹ giờ Tự Săn (12h/ngày) và Sổ Điểm Danh 21 ngày dùng chung tài khoản; nhân vật, con đường, cấp độ và tiến hóa tách riêng theo ô.

### 6 Con Đường Tu Luyện Bất Đối Xứng (`CULTIVATION_PATHS`)

| Con đường | Thời đại | Tài nguyên riêng | Cơ chế đặc trưng (`Alt+1..3` & `R`) |
|---|---|---|---|
| **Hồn Sư Truyền Thống** (`hon_su`) | Đấu La 1–2 (Chính thống) | Linh Lực Cộng Hưởng | 1 Nhân vật chính + 1 Võ Hồn chủ đạo + **Hồn Linh đồng hành (Lv.30+)** + **Song Sinh Võ Hồn (Lv.50+)** + **Võ Hồn Chân Thân (Pháp Tướng) & Lĩnh Vực (`R`)** |
| **Hồn Đạo Sư** (`hon_dao`) | Đấu La 2 (*Tuyệt Thế Đường Môn*) | Nhiệt Năng (0–100%) | Xoay 4 bộ Hồn Đạo Khí, giữ **Vùng Quá Áp Vàng (70–90%)** tăng sát thương, tránh **Quá Tải 100%**, **Vô Địch Hộ Tráo**, **Định Trang Hồn Đạo Pháo (`R`)** |
| **Đấu Khải Sư** (`dau_khai`) | Đấu La 3 (*Long Vương Truyền Thuyết*) | Cộng Hưởng Đấu Khải | Đột phá **Nhất → Tứ Tự Đấu Khải** (11 mảnh, tự đặt tên riêng), Bán Khải cục bộ, **Toàn Thân Đấu Khải có cánh bay (`R`)** |
| **Cơ Giáp Sư** (`co_giap`) | Đấu La 3–4 | Năng Lượng Lõi & Độ Bền Hull | Dạng Phi Công tích Lõi → **Triệu Hồi Cơ Giáp Khổng Lồ (Hoàng → Tử → Hắc → Hồng)** với 3 khung tùy chọn; vỡ Hull tự **Thoát Hiểm (Eject)** nổ lõi AOE |
| **Tà Hồn Sư** (`ta_hon`) | Tà Đạo (*Thánh Linh Giáo*) | Tà Khí & Tầng Oán Niệm | **Thôn Phệ** tăng cấp nhanh & hút máu; chạm ≥80% kích **Tâm Ma Bạo Tẩu** (rút máu theo giây & phát **Lệnh Truy Nã**); có **Ẩn Tà Khí** và **Trấn Tâm** |
| **Thể Tu / Huyết Mạch** (`the_tu`) | Đấu La 3 (*Kim Long Vương / Bản Thể*) | Khí Huyết & 18 Tầng Phong Ấn | Canh **Kim Cang Phản Chấn (Parry)** giảm 80% sát thương & choáng ngược phản kích; phá **18 Tầng Phong Ấn**; **Long Thần Biến (`R`)** |

### Tổ đội Vạn Đạo Cộng Hưởng & Tiến hóa bền vững
- **Vạn Đạo Cộng Hưởng (`partySynergyBonus`):** thành viên trong tổ đội đứng gần nhau đi các Con Đường khác nhau nhận buff sát thương chung: 2 đạo `+10%`, 3 đạo `+15%`, 4 đạo khác nhau `+20%`.
- **Đột phá bậc & Xả Hồn Tệ (`pathUpgradeReq`):** Đấu Khải (2→4 Tự), Cơ Giáp (Tử→Hồng), Hồn Đạo (Cấp 2→9), Thể Tu (Phong Ấn 2→18) kiểm cấp tối thiểu, trừ Hồn Tệ và ghi `player_chars.path_data` qua chuỗi lưu `this.chain`.
- **Nguyên liệu 6 Đạo (`PATH_MATERIALS`, `MAP_PATH_DROPS`):** 6 nguyên liệu gộp chồng (`stack: 999`) phân bổ trên 11 bản đồ săn và Bí Cảnh hiện có.
- **Tự Săn An Toàn (`decidePathAutoAction`):** khi bật Tự Săn (`Auto 1`), server tự kích chính sách an toàn theo nhánh (đặc biệt Tà Hồn Sư tự Trấn Tâm ở 72% Tà Khí và Hồn Đạo Sư tự bật Hộ Tráo ở 85% Nhiệt Năng).
