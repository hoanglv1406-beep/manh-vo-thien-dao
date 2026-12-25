# MẢNH VỠ THIÊN ĐẢO

Game 3D phiêu lưu hành động thế giới mở, góc nhìn thứ ba, chạy trên trình duyệt.

## Nguyên tắc
- Game gốc: không dùng tên, nhân vật, trang phục, biểu tượng, bản đồ, giao diện hay nhạc của game có sẵn.
- Không quay thưởng, không nạp tiền.
- Giao diện tiếng Việt có dấu.

## Kỹ thuật
- Three.js + Vite + TypeScript.
- Chia thư mục: player, camera, combat, enemies, world, ui, audio, data.
- Mọi chỉ số nằm trong data, không viết cứng trong code.
- Model ngoài chỉ dùng loại CC0, ghi nguồn vào CREDITS.md.
- Mục tiêu 60 FPS trên máy tính, 30 FPS trên điện thoại.

## Cốt truyện
Quần đảo bay đang rơi dần vì Lõi Gió vỡ thành 5 mảnh. Lam, cô thợ sửa diều, cùng bạn bè tìm lại các mảnh trước Vua Tro.

## Thế giới
- 4 vùng: làng diều, ruộng bậc thang, rừng tre sương, tàn tích tro.
- Cảm hứng: nhà sàn, đèn lồng, làng nghề Việt Nam.
- Chạy, nhảy, bơi, leo vách, lượn bằng diều gỗ, có thanh thể lực.
- Ngày đêm, mưa, gió. Trạm đèn lồng để lưu và dịch chuyển.
- Rương ẩn, câu đố, trại địch, nhiệm vụ của dân làng.

### Độ khó theo vùng
| Vùng | Cấp địch |
| --- | --- |
| Làng Diều | 1-5 |
| Ruộng Bậc Thang | 5-10 |
| Rừng Tre Sương | 10-15 |
| Tàn Tích Tro | 15-20 |

- Địch có cấp cố định theo vùng, không tự tăng theo người chơi.
- Đi hết nhiệm vụ chính và một phần nhiệm vụ phụ là đủ cấp, không phải cày.
- Trùm đánh ở đúng cấp vùng thì mất khoảng 90-130 giây.
- Thanh máu của địch hiện cấp của nó. Bản đồ hiện cấp đề nghị của từng vùng.

### Ruộng Bậc Thang
- Đảo lớn phía nam làng, bảy tầng ruộng, nối với Làng Diều bằng cầu dây. Cầu thả xuống sau khi có Mảnh Lõi thứ nhất.
- Ba hồ có cửa nước, mỗi cửa hai mức. Nước cao thì bơi hoặc đẩy bè, nước cạn thì lộ lối đi. Bơi không tốn thể lực, không chết đuối, không bao giờ kẹt đường.
- Nhiệm vụ chính: giải ba câu đố nước lấy đá kè, gỗ lim, đất sét, giúp Thạch sửa đập. Thạch vào đội, đường lên Đầm Trâu Ngủ thông. Nhiệm vụ phụ: tìm ba đàn vịt.
- Địch: Cua Giáp Bùn đỡ phía trước, phải đánh sau lưng hoặc phá mai. Bù Nhìn Rơm giả làm cảnh vật: không có sẻ đậu, đầu khẽ xoay theo người.
- Trùm Trâu Bùn Ngàn Năm, cấp 10: húc thẳng và dậm sóng bùn. Dụ húc vào cột đá thì choáng 5 giây. Từ nửa máu, bùn ngập sân làm chậm; mở hai cửa nước để rút bớt. Hạ xong trâu được thanh tẩy và trao Mảnh Lõi thứ hai.

### Bản đồ
Phím M. Hiện khu đã đi, vị trí, mục tiêu, cấp đề nghị từng vùng. Bấm trạm đèn lồng đã ghé để dịch chuyển, trừ lúc đang đánh.

## Nhân vật (đội 3 người, đổi tức thì)
Ván mới có sẵn năm người. Thạch vào đội sau khi sửa đập ở Ruộng Bậc Thang.

1. Lam - Âm Thanh, song kiếm: combo nhanh
2. Thạch - Đất Nung, búa: đỡ đòn, dựng tường
3. Vy - Ánh Sáng, cung: bắn xa, đánh dấu điểm yếu
4. Nhiên - Than Hồng, quạt sắt: đốt diện rộng
5. Dạ - Mực, dao găm: dịch chuyển, làm mù
6. Mộc - Sương, trượng: hồi máu, làm chậm

## Phản ứng nguyên tố
- Than Hồng + Sương = Nổ Hơi: hất văng diện rộng
- Âm Thanh + Đất Nung = Rạn Vỡ: phá giáp
- Ánh Sáng + Mực = Nhật Thực: choáng 2 giây
- Sương + Ánh Sáng = Cầu Vồng: hồi máu cả đội
- Mực + Than Hồng = Cháy Loang: lửa lan
- Âm Thanh + Sương = Cộng Hưởng: kéo địch lại gần

## Chiến đấu
Combo 4 đòn, đòn nặng, né có khung bất tử, kỹ năng, chiêu cuối, khóa mục tiêu. Địch luôn báo hiệu trước khi đánh.

Mọi trùm đều phải hạ được bằng bất kỳ đội 3 người nào. Đội phối hợp tốt chỉ nhanh và an toàn hơn.

- Giáp trùm: Nổ Hơi, Rạn Vỡ làm nứt trọn 1 vết; đòn nặng và mọi phản ứng khác nứt 1/4 vết. Đủ 3 vết thì trùm choáng; nếu lần nứt cuối là 1/4 vết thì choáng ngắn hơn (2,5 giây).
- Bình máu: mang 1 bình, uống mất 0,8 giây, hồi 25% máu cho cả đội còn đứng. Né hoặc trúng đòn giữa chừng thì hủy, không mất bình. Ghé trạm đèn lồng là đầy, trừ lúc đang đánh trùm. Thua trùm rồi đánh lại thì đầy bình.

## Điều khiển
- Máy tính: WASD đi, chuột xoay camera, Space nhảy (giữ trên không để lượn), Shift né, chuột trái đánh (giữ để ra đòn nặng), Q kỹ năng, R chiêu cuối, F uống bình máu, E tương tác, Tab khóa mục tiêu, 1-2-3 đổi nhân vật, M bản đồ.
- Điện thoại: cần ảo trái, nút phải, vuốt để xoay camera.

## Hình ảnh và âm thanh
Cel-shading, viền mảnh, màu tươi, cỏ lay theo gió, mây trôi. Nhạc gốc bằng Web Audio, gợi tiếng đàn tranh và sáo trúc.

## Lộ trình
1. Làng diều nhỏ: Lam chạy, nhảy, leo, lượn, camera
2. Chiến đấu: thêm Nhiên và Mộc, đổi nhân vật, Nổ Hơi, 2 loại địch
3. 1 trùm, rương, câu đố, lưu game
4. Các nhân vật, phản ứng, vùng còn lại (đã xong Ruộng Bậc Thang)
5. Âm thanh, hiệu ứng, cân bằng, tối ưu