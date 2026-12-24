# Mảnh Vỡ Thiên Đảo

Game 3D phiêu lưu trên trình duyệt. Thiết kế đầy đủ và lộ trình 5 bước nằm trong [game.md](game.md): đọc trước khi thêm tính năng.
Luôn trả lời người dùng bằng tiếng Việt. Chữ trong game và chú thích trong code cũng bằng tiếng Việt có dấu.

## Lệnh

| Lệnh | Việc |
| --- | --- |
| `npm run dev` | Chạy bản phát triển |
| `npm test` | Test di chuyển, camera, bản đồ (Vitest, không cần trình duyệt, khoảng 7 giây). Chạy một file: `npm test -- stamina` |
| `npm run typecheck` | Kiểm kiểu |
| `npm run build`, `npm run preview` | Đóng gói vào `dist/` và chạy thử bản đóng gói |

## Cấu trúc

```
src/main.ts               ghép hệ thống, thứ tự cập nhật
src/data/                 MỌI chỉ số: player, camera, world (bản đồ, màu, ánh sáng), controls, strings
src/core/                 stage (renderer, vòng lặp), input, models (GLB → instanced), random
src/player/
  PlayerController.ts     trạng thái ground / air / climb / glide, hồi sinh. Không đụng DOM hay hình ảnh
  Stamina.ts              thể lực và kiệt sức
  LamModel.ts             dựng Lam: các mảnh gộp thành một SkinnedMesh + một lớp viền
  LamAnimator.ts          tư thế theo trạng thái, hòa bằng code
src/camera/FollowCamera.ts  camera sau lưng, tránh vật cản
src/world/
  Village.ts              dựng cả làng: hình ảnh + va chạm + điểm xuất phát. Chạy được trong Node
  Collision.ts            ba Octree: solid (chặn người), climb (leo được), sight (che camera)
  capsuleHit.ts           viên nang với tam giác theo điểm gần nhất
  Batch.ts                gom khối tĩnh thành một mesh, kèm va chạm cùng hình dạng
  Island, Cliff, StiltHouse, Bridge, Lanterns, WindColumn, Kites, Vegetation, Sky, toon
src/ui/                   Hud (thanh thể lực, màn mờ), StartCard, style.css
tests/                    helpers = khu thử bằng khối, villageHelpers = bản đồ thật, run.mjs = cách `npm test` gọi Vitest
```

`combat`, `enemies`, `audio` sẽ tạo khi tới bước cần chúng.

## Thứ tự mỗi khung hình

1. `onStep`, đúng 1/60 giây, có thể 0 hoặc nhiều lần: `input.update` → `player.step(dt, input, camera.angle)`.
2. `onFrame`, một lần: vị trí Lam nội suy theo `alpha` → animator → camera → độ mờ của Lam → làng, trời → vùng bóng → HUD.
3. Vẽ.

## Quy ước

- Đơn vị mét, giây, radian. x đông, z nam, y lên. Góc 0 nhìn về +z; model nhìn về +z.
- Luật chơi chỉ nằm trong `onStep`. Hình ảnh đọc `renderPosition(alpha)`, không đọc `position`, nếu không màn hình 144 Hz sẽ giật.
- Chỉ số cân bằng và bố cục bản đồ nằm trong `src/data`. Tỷ lệ trang trí nhỏ (nan cửa, cúc áo) để tại chỗ dựng.
- Khối va chạm phải kín, có bề dày, mặt trước quay ra ngoài. Không dùng mặt phẳng mỏng làm sàn.
- Vật mảnh (cột, thân cây, lan can) thêm với `camera: false` để camera không nhảy khi lướt qua.
- Chỉ vách đá có `climbable: true`.
- Khối tĩnh có màu đi qua `Batch`; vật lặp lại dùng `InstancedMesh`. Trần: 150 lệnh vẽ, 300.000 tam giác.
- `toonSteps` phải bắt đầu bằng hai số 0, nếu không mặt khuất nắng lộ sọc bóng.
- Model ngoài: chỉ CC0, ghi vào `CREDITS.md` và `public/models/models.json`.
- Phím dành cho bước sau (Shift, Q, R, E, Tab, 1-2-3, M) đang để trống, không gán việc khác.
- Bản dev có `window.game` (`stage`, `player`, `camera`, `village`, `THREE`) để thử nghiệm; bản build không có.

## Bẫy đã gặp

- `Octree.triangleCapsuleIntersect` của Three.js trả về cạnh đầu tiên chạm phải, không phải gần nhất: gờ 5 cm thành tường. Dùng `capsuleHit.ts`.
- Bám đất phải hạ từng nấc nhỏ; hạ một lần thì lún vào mép bậc rồi bị đẩy ngang.
- Tia dò camera phải song song; chụm về đầu Lam thì góc khung hình cắt vào tường khi đứng sát.
- Hồi sinh phải quay mặt vào trong đảo, nếu không người chơi còn giữ phím sẽ rơi lặp lại.
- Gọi thẳng `npx vitest` khi thư mục mở bằng `c:\` chữ thường thì mọi test hỏng với lỗi `reading 'config'`. Dùng `npm test`.
- Cây trồng theo điểm đất thấp nhất quanh gốc trừ `sink` (`VEGETATION`). Đáy model dừa vát 0,3 m, chôn nông là trông như đặt trên cỏ.
- Cửa sổ trình duyệt tự động bị che hoặc thu nhỏ chỉ chạy 1 khung/giây: số FPS đo lúc đó vô nghĩa.

## Tiến độ

| Bước | Trạng thái |
| --- | --- |
| 1. Làng diều: chạy, nhảy, leo, lượn, thể lực, camera | Xong (2026-12-24): test tự động đạt, đã thử hết tiêu chí trong Chrome thật bằng phím giả lập. Chờ người dùng cảm nhận độ mượt |
| 2. Chiến đấu, Nhiên và Mộc, đổi nhân vật, Nổ Hơi, 2 loại địch | Chưa làm |
| 3. Trùm, rương, câu đố, lưu game | Chưa làm |
| 4. Nhân vật, phản ứng, vùng còn lại | Chưa làm |
| 5. Âm thanh, hiệu ứng, cân bằng, tối ưu | Chưa làm |

Còn nợ từ bước 1:
- Bơi (game.md mục Thế giới) chưa có vì làng chưa có nước.
- Viền mảnh mới có ở Lam, chưa có ở nhà và cây.
- Cảm ứng mới thử bằng giả lập, chưa thử trên điện thoại thật.
- Khóa con trỏ chưa xác nhận được trong Chrome do công cụ điều khiển (bị từ chối `WrongDocumentError`, khi đó kéo chuột vẫn xoay được). Cần thử bằng chuột thật.
- Khung hình trên Intel UHD, 1920×945: trung bình 64–70 FPS, nhưng 5% khung chậm nhất chỉ khoảng 48 FPS. Tắt riêng bóng, cỏ, hoa, tre hay giảm nửa độ nét đều không đổi mức 5% đó. Để bước 5.
