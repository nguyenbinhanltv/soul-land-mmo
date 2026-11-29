# Quy Cách Nhân Vật Chính Mới v2 (`CustomRigV2` — Ngừng Dùng LPC Cũ)

> Tài liệu chuẩn hóa mỹ thuật & kỹ thuật cho **Nhân Vật Chính Nam / Nữ (6 Con Đường Tu Luyện)** ở bản v2. Thay thế hoàn toàn sprite open-source LPC 64×64 cũ bằng **Concept độc quyền + bộ Animation mới** sản xuất theo quy trình Đa Agent (`docs/art/quy-trinh-san-xuat-assets.md`).
> Quy cách tổng thể isometric: `docs/art/quy-cach-isometric.md`.

---

## 1. Mục Tiêu & Phong Cách Khóa Chuẩn (Art Bible v2)

- **Phong cách:** **HD Pixel Art Tiên Hiệp / Đấu La Hiện Đại (Phương án B — Dáng cao thanh tú)** — cụm pixel sắc nét (crisp pixel clusters), đổ bóng 3–4 nấc rõ khối, không nhòe bán trong suốt (alpha nhị phân 0/255 cho thân nhân vật), viền ngoài `#1a1020` (tím đen sâu, không đen tuyền `#000000`).
- **Tỷ lệ cơ thể (ĐÃ CHỐT PHƯƠNG ÁN B):** **Dáng cao thanh tú `1 : 5.5 – 1 : 6`** (đầu gọn thanh thoát, thân dài cân đối phong cách tiên hiệp cao cấp, làm nổi bật tà áo, giáp Đấu Khải và phân biệt rõ **Nam** vs **Nữ**).
- **Góc chiếu:** Isometric 2:1 (góc nhìn 3/4 từ trên cao xuống ~30°), khớp 100% với 11 bản đồ hiện có và 67 Hồn Thú.
- **Tách biệt giới tính (`male` / `female`):**
  - **Nam (`_m`):** Dáng cao tuấn tú đồng bộ tỷ lệ `1 : 5.5 – 1 : 6` với bản Nữ, vai rộng cân đối, trường bào/chiến phục gọn sắc cạnh, tóc búi cao hoặc thả gọn.
  - **Nữ (`_f`):** Dáng cao thanh tú chuẩn mẫu `concept_hon_su_f_slender_master.jpg`, vai thon, eo nhấn dải lụa/giáp nhẹ, tà váy xẻ tà bay động, tóc dài cài trâm.
- **Không vẽ vào sprite:** Bóng đất elip, vòng Hồn Hoàn, hào quang buff/Lĩnh Vực (client vẽ bằng code ở lớp riêng).

---

## 2. Quy Cách Khung Hình, Hướng & 7 Bộ Hoạt Ảnh Mới

| Hạng mục | Cỡ khung | Gốc chân (Anchor) | Hướng vẽ gốc | Hoạt ảnh bắt buộc |
|---|---|---|---|---|
| **Nhân vật cơ bản (6 Đạo × Nam/Nữ — Phương án B)** | **`128×128` px** | `(64, 114)` | 5 hướng: `s, se, e, ne, n` *(lật ngang cho `sw, w, nw`)* | `idle` (4f), `walk` (6f), `run` (6f), `attack` (6f), `cast` (6f), `hurt` (3f), `ult` (8f) |
| **Biến hình Toàn Thân Đấu Khải (`dk_*`)** | **`128×128` px** | `(64, 114)` | 5 hướng + lật | `idle` (4f), `fly` (6f), `attack` (6f), `ult` (8f) |
| **Cơ Giáp Khổng Lồ (`mecha_*`)** | **`160×160` px** *(Hồng: `192×192`)* | `(80, 144)` | 5 hướng + lật | `idle` (4f), `walk` (6f), `attack` (6f), `ult` (8f), `eject` (5f) |

### Quy ước đặt tên khóa (Manifest Key)
- Nhân vật cơ bản: `char_<path>_<m|f>_<anim>`
  - Ví dụ: `char_hon_su_m_idle`, `char_hon_su_f_walk`, `char_hon_dao_m_attack`, `char_ta_hon_f_ult`.
- Biến hình Đấu Khải: `dk_<tier>_<m|f>_<anim>` (`tier` = `1..4`).
- Cơ Giáp Khổng Lồ: `mecha_<hoang|tu|hac|hong>_<anim>`.
- Thư mục đầu ra sau khi chạy dây chuyền `node tools/assets/characters/char-v2-import.mjs`: `shared/assets/sprites/chars_v2/<path>/`.

---

## 3. Bảng Định Dạng Thị Giác Cho 6 Con Đường (Visual Identity)

| Con đường (`path`) | Chủ đề trang phục Nam & Nữ | Bảng màu chủ đạo | Điểm nhận diện tức thì trên bản đồ |
|---|---|---|---|
| **1. Hồn Sư Truyền Thống (`hon_su`)** | Trường bào tu tiên cổ điển Sử Lai Khắc / Đường Môn, đai ngọc, tay áo rộng | Xanh lam ngọc `#5ec8ff` · Trắng giấy `#efe8d8` · Viền vàng kim `#d8b25a` | Vòng Hồn Hoàn xoay dưới chân + Hồn Linh bay cạnh |
| **2. Hồn Đạo Sư (`hon_dao`)** | Áo khoác kỹ sư cơ khí phương Đông, kính bảo hộ, ống năng lượng lưng | Cam hổ phách `#ff9b42` · Xám thép `#4b5568` · Đồng cổ `#c68a46` | Hồn Đạo Khí đeo tay/lưng phát sáng cam khi Quá Áp |
| **3. Đấu Khải Sư (`dau_khai`)** | Chiến phục bó gọn có rãnh mạch trận pháp ánh kim sẵn sàng ghép giáp | Tím tinh thể `#a882ff` · Vàng thần kim `#ffd859` · Đen xanh `#20273b` | Các khớp vai/tay sáng rực khi kích Bán Khải / Đôi cánh khi Toàn Thân |
| **4. Cơ Giáp Sư (`co_giap`)** | Bộ đồ Phi Công bó sát có lõi năng lượng ngực + tai nghe chỉ huy | Đỏ hồng `#ff5c7c` · Trắng bạc `#dce4f2` · Than chì `#273142` | Gọi khung Cơ Giáp khổng lồ Hoàng → Hồng |
| **5. Tà Hồn Sư (`ta_hon`)** | Hắc bào rách tà u ám Thánh Linh Giáo, hoa văn huyết văn, khăn che nửa mặt | Đỏ huyết `#e83b5a` · Tím đen `#1e1326` · Tro bạc `#8b7e96` | Vòng sương huyết sát & tinh hồn đỏ xoay quanh |
| **6. Thể Tu / Huyết Mạch (`the_tu`)** | Võ phục ngắn tay lộ cơ bắp / băng quấn tay chân, đai rồng vàng kim | Vàng Kim Long `#ffd147` · Nâu đồng `#6b442a` · Đỏ thẫm `#b5382a` | Vảy Kim Long phát sáng tay/vai & hào quang vàng khi Phản Chấn |

---

## 4. Chuyển Đổi An Toàn Trên Client (`CharRenderer`)

Để **không chặn tiến độ code gameplay** trong lúc sản xuất cuốn chiếu 12 bộ nhân vật mới:
1. Client dùng lớp trừu tượng `CharRenderer` (`client/src/charRenderer.ts`):
   - Kiểm tra xem `manifest.json` đã đăng ký bộ khóa `char_<path>_<m|f>_*` hay chưa.
   - **Đã có:** Render trực tiếp bằng **`CustomRigV2`** (`128×128` Phương án B, 5 hướng + lật, 7 hoạt ảnh mượt) và ẩn hoàn toàn thân LPC cũ.
   - **Chưa có:** Tự động fallback sang dáng tạm trong giai đoạn chuyển đổi (chỉ dùng nội bộ dev, đánh dấu rõ trên Phòng Tập Dev).
2. Khi đủ 12 bộ `CustomRigV2` được chủ dự án duyệt trực tiếp trong **Phòng Tập Dev (`npm run dev:sandbox`)**, toàn bộ lớp LPC open-source cũ (`lpcRig.ts`, `lpcparts`) sẽ được gỡ khỏi nhân vật người chơi chính.
