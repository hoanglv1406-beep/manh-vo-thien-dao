# Số đo cân bằng và hiệu năng

Các bảng đo cũ, chuyển nguyên văn từ CLAUDE.md. Mỗi số là số tại lúc đo: đổi chỉ số, đổi hình thì phải đo lại, đừng lấy số ở đây làm mốc cho bản hiện tại.
Cách đo nằm trong [CLAUDE.md](../CLAUDE.md): người chơi máy (`BOT=1`), đo FPS luân phiên hai bản.

Đọc nhanh:
- Mốc của mọi trùm: không đội nào thắng dưới 40%, thời gian ở đúng cấp vùng khoảng 90–130 giây.
- Hộ Vệ Chuông Vỡ, cấp 5: đội nào cũng thắng 12/12, trung bình 97 giây.
- Trâu Bùn Ngàn Năm, cấp 10: trung bình 122 giây, đo trước khi sửa hai lỗi luật ở mép đầm.
- Trần hiệu năng: 100 lệnh vẽ, 450.000 tam giác, 9 ms GPU.

## Rà soát sau bước 4B (26/12/2026)

Đo trên Chrome ngầm, 1920×889, Intel UHD, laptop chạy pin (CPU còn khoảng 60% xung). FPS ở đây chỉ để so hai bản với nhau, không so được với các bảng đo lúc cắm sạc.

**Đi qua lại hai vùng 20 lần** bằng dịch chuyển giữa hai trạm, bản sau khi gom khung:

| Lượt | Bộ nhớ JS | Khối hình | Ảnh | Bộ đệm GPU | Lượt nghe | FPS làng / ruộng |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | 191,1 MB | 201 | 28 | 861 (71,8 MB) | 308 | |
| 1 | 191,4 MB | 201 | 28 | 861 (71,8 MB) | 308 | 74 / 76 |
| 5 | 191,5 MB | 201 | 28 | 861 (71,8 MB) | 308 | 66 / 67 |
| 10 | 191,6 MB | 201 | 28 | 861 (71,8 MB) | 308 | 70 / 69 |
| 15 | 191,5 MB | 201 | 28 | 861 (71,8 MB) | 308 | 58 / 61 |
| 20 | 191,5 MB | 201 | 28 | 861 (71,8 MB) | 308 | 57 / 76 |

- Bản trước khi gom khung cũng phẳng: 191,1 → 191,8 MB, FPS làng 68–80, ruộng 80–89.
- FPS mỗi lượt chỉ lấy trong nửa giây nên dao động nhiều; so hai bản thì xem bảng đo luân phiên dưới đây.
- Hai vùng gần nhau nên đi lại thật không gỡ vùng nào. Vì vậy có thêm phép đo dưới.

**Ép gỡ cả hai vùng rồi dựng lại 6 lần** (960×444): khối hình 96–97, ảnh 25, bộ đệm GPU 491–498 (59,1 MB) từ lần 1 tới lần 6, không tăng dần. Bộ nhớ JS 191,2 → 192,1 MB, khoảng 0,2 MB mỗi lần. Đếm mọi vật thể đi tới được từ `window.game` trước và sau 4 lần: 3.412.500 và 3.412.500, không danh sách nào dài thêm. Không tìm thấy chỗ rò. Phép đếm không thấy được thứ chỉ nằm trong closure.

**Bản cũ và bản mới, đo luân phiên 8 lượt mỗi góc:**

| Góc | GPU cũ → mới | FPS cũ → mới |
| --- | --- | --- |
| Chân ruộng | 10,82 → 10,88 ms | 66,1 → 65,6 |
| Mép nam làng, nhìn về làng | 6,70 → 5,87 ms | 79,8 → 86,8 |
| Vách tầng 1, nhìn dọc bờ ruộng | 17,98 → 17,68 ms | 43,0 → 43,7 |

Hai bản như nhau. Góc vách tầng 1 dưới 60 FPS khi chạy pin ở cả hai bản: cần đo lại lúc cắm sạc, để dành cho bước 5.

## Từ bước 1
- Cảm ứng mới thử bằng giả lập, chưa thử trên điện thoại thật.
- Khóa chuột đã thử trong Chrome ngầm, chưa thử bằng tay với phím Esc thật.
- Kéo Tầm nhìn xa và FOV lên cao nhất có thể vượt trần tam giác; đó là lựa chọn của người chơi, mức Cao vẫn trong trần.
- (Số cũ, trước bước 2) Khung hình trên Intel UHD, 1920×889, màn hình 144 Hz: trung bình 70–78 FPS ở 4 góc đo (bản trước khi nâng hình: 82–87), GPU 6,7–8,3 ms. Còn 11–23% khung chậm hơn 60 FPS (bản trước: 6–11%). Phần tốn nhất: vẽ bóng, cỏ, cây. Để bước 5.

## Từ bước 2
- Chưa có âm thanh đòn đánh (bước 5).
- Đo xen kẽ hai bản trong cùng trình duyệt: GPU tăng 0,1–0,3 ms so với bước 1 ở 4 góc cũ (cao nhất 7,3), giữa trại lúc đang đánh 5,4 ms; 88–109 FPS.
- Chưa đánh trên không, khi leo hoặc lượn.
- Trại đặt lại (con đã chết cũng sống lại) khi về trạm, gục cả đội, hoặc bỏ chạy quá 45 m giữa trận. Dọn sạch rồi thì để yên. Bản lưu không ghi trại: mở lại game thì trại sống lại.

## Từ bước 3
- Trận trùm ở 1920×889 (Intel UHD), giai đoạn 2 đủ địch, sóng đôi, đang ra đòn: 57–95 lệnh vẽ, 178.000–295.000 tam giác, 5,8–6,6 ms GPU, 85–93 FPS. Góc sát trần nhất là góc tây sân đền nhìn về làng (95 lệnh vẽ).
- Đo luân phiên với bản cuối bước 2 ở 3 góc: GPU 6,4–7,3 ms so với 6,6–7,4, 81–91 FPS so với 78–93, khung chậm hơn 60 FPS 0–4,9% so với 0–5,8%. Không chậm đi.

## Từ bước 4A
- Ruộng nằm gần nên làng không bao giờ bị gỡ, chỉ đổi sang hình nhìn xa. Gỡ vùng thật vẫn mới chỉ thử với phòng thử nghiệm: 8 và 20 lượt đi về, số geometry, texture, program không tăng.
- Tải làng ở nền: khung chậm nhất 38 ms trên bản dev, mục tiêu là 33. Khi có vùng thật thì chia nhỏ thêm.
- FPS của 4A trong Chrome thật (Intel UHD, 1920×889, bản đóng gói, màn hình 144 Hz):

  | Chỗ đứng | Lệnh vẽ | Tam giác | GPU, máy mát | FPS, máy mát | FPS, máy nóng |
  | --- | --- | --- | --- | --- | --- |
  | Trạm làng nhìn vào vách | 87 | 440.680 | 7,0 ms | 77 | 47–65 |
  | Sân làng | 85 | 434.677 | 6,8 ms | 68 | 48–57 |
  | Đỉnh vách nhìn về làng | 94 | 448.998 | 5,8 ms | 88 | 47–51 |
  | Đảo Diều, đang có địch | 61 | 224.292 | 4,7 ms | 86–90 | 39–52 |
  | Trạm đền | 51 | 153.723 | 4,5–5,1 ms | 89–99 | 60–71 |

  Cột máy mát đo trước khi bớt đảo xa, lúc đó nhiều hơn khoảng 9.000 tam giác. Khi máy nóng, độ phân giải tự hạ còn 1728×800.
- So với bản cuối bước 3, đảo từng lượt trong cùng một trang: trạm đền 91 so với 92 FPS, trạm làng 59 so với 59; GPU 5,0 so với 5,0 và 8,0 so với 8,2 ms. Không chậm đi.
- Hai góc ở bước 3 thật ra đã quá trần tam giác (đỉnh vách 461.069, trạm làng 451.656). Giờ dưới 450.000 ở cả 88 góc đã quét, nhờ cỏ thưa sớm hơn 1 m và chỉ gửi đảo xa trong khung nhìn.
- Mở trang lần đầu trong Chrome mất khoảng 10 giây, bằng bản bước 3; phần lớn là dựng làng bằng CPU. Để bước 5.
- Khóa chuột chưa thử được trong Chrome do công cụ điều khiển; cần thử bằng tay.
- Sát thương mỗi giây, đo trong phòng thử bằng máy bấm phím, hình nộm ghim tại chỗ, lấy kiểu đánh tốt nhất, có Q và R. Ba số là 1 con / cụm 3 con / hàng 5 con. Mức vai trò (đơn / nhóm) tự đặt theo game.md; lệch là so với trung vị sáu người sau khi chia cho mức đó, nhóm gộp cụm 3 và hàng 5:

  | Người | Mức vai trò | Cấp 1, vũ khí gốc | Cấp 20, vũ khí bậc 5, đủ cây | Lệch đơn, cấp 1 / 20 | Lệch nhóm, cấp 1 / 20 |
  | --- | --- | --- | --- | --- | --- |
  | Lam | 1,00 / 1,00 | 251 / 752 / 560 | 710 / 2130 / 1739 | −12% / −6% | −1% / −3% |
  | Nhiên | 0,90 / 1,25 | 257 / 771 / 796 | 768 / 2300 / 2788 | 0 / +13% | −4% / +2% |
  | Mộc | 0,65 / 0,70 | 185 / 547 / 528 | 500 / 1497 / 1611 | 0 / +2% | +17% / +11% |
  | Thạch | 0,75 / 0,85 | 213 / 634 / 682 | 552 / 1659 / 1774 | 0 / −2% | +18% / +1% |
  | Vy | 0,95 / 0,90 | 272 / 462 / 606 | 819 / 1473 / 2127 | +1% / +15% | −10% / −1% |
  | Dạ | 1,05 / 0,80 | 294 / 680 / 408 | 761 / 1790 / 1005 | −2% / −4% | +1% / −16% |

  Mức đánh đơn của Vy là 0,95 (trước là 0,85), người dùng đã chốt; giữ kéo cung 0,55 giây và Rọi Kỹ 35%. Lý do: Vy ít máu (760), muốn đủ sát thương phải kéo căng cung, lúc đó đi chậm và dễ trúng đòn, còn đánh nhóm thì kém Lam và Nhiên. Bù lại, mức đánh đơn đặt gần bằng Lam.
- Người chơi máy đánh trùm, cả 20 đội, vũ khí gốc ở cấp 1 (24 trận mỗi đội) và vũ khí bậc 1 ở cấp 5 (12 trận). Cấp 5 là đúng cấp trùm. Thời gian tính bằng giây, chỉ trận thắng:

  | Đội | Cấp 1, thắng | Cấp 1, thời gian | Cấp 5, thắng | Cấp 5, thời gian |
  | --- | --- | --- | --- | --- |
  | Lam, Nhiên, Vy | 18/24 | 130 (123–142) | 12/12 | 106 (97–116) |
  | Nhiên, Thạch, Vy | 19/24 | 142 (128–162) | 12/12 | 109 (98–125) |
  | Lam, Vy, Dạ | 22/24 | 112 (103–124) | 12/12 | 91 (83–103) |
  | Lam, Nhiên, Dạ | 23/24 | 114 (105–137) | 12/12 | 93 (89–98) |
  | Mộc, Thạch, Dạ | 24/24 | 158 (147–172) | 12/12 | 128 (123–137) |
  | Lam, Mộc, Dạ | 24/24 | 144 (133–151) | 12/12 | 117 (112–121) |
  | Lam, Mộc, Thạch | 24/24 | 132 (116–147) | 12/12 | 112 (100–119) |
  | Mộc, Thạch, Vy | 24/24 | 131 (120–148) | 12/12 | 107 (101–113) |
  | Lam, Thạch, Vy | 24/24 | 128 (113–150) | 12/12 | 98 (90–104) |
  | Lam, Thạch, Dạ | 24/24 | 122 (113–142) | 12/12 | 95 (82–108) |
  | Lam, Mộc, Vy | 24/24 | 116 (107–128) | 12/12 | 96 (89–106) |
  | Lam, Nhiên, Thạch | 24/24 | 115 (108–137) | 12/12 | 95 (88–105) |
  | Nhiên, Mộc, Thạch | 24/24 | 115 (104–124) | 12/12 | 94 (88–100) |
  | Thạch, Vy, Dạ | 24/24 | 113 (100–137) | 12/12 | 91 (81–101) |
  | Lam, Nhiên, Mộc | 24/24 | 111 (104–122) | 12/12 | 94 (87–101) |
  | Nhiên, Thạch, Dạ | 24/24 | 110 (103–119) | 12/12 | 93 (86–102) |
  | Mộc, Vy, Dạ | 24/24 | 109 (95–123) | 12/12 | 89 (82–99) |
  | Nhiên, Mộc, Dạ | 24/24 | 97 (88–107) | 12/12 | 85 (80–92) |
  | Nhiên, Vy, Dạ | 24/24 | 93 (83–104) | 12/12 | 79 (67–89) |
  | Nhiên, Mộc, Vy | 24/24 | 93 (87–103) | 12/12 | 78 (69–86) |

  Trung bình 119 giây ở cấp 1, 97 giây ở cấp 5. Không đội nào dưới 40%. Bốn đội mạnh nhất ở cấp 5 nhanh hơn mốc 90 giây (78–89).
- Đội yếu nhất là Lam, Nhiên, Vy vì không có phản ứng nào và không ai hồi máu. Thử cả sáu thứ tự, 40 trận mỗi thứ tự ở cấp 1: 55–80%, gộp lại 160/240. Trước đợt này là 0/24 với máy chỉ bấm đòn thường, 23/48 với máy có đòn nặng.
- Để đạt 90–130 giây ở cấp 5 mà đội yếu vẫn sống ở cấp 1: máu trùm 18.000 → 22.000, sát thương nện 230 → 175, quét 190 → 145, sóng chuông 160 → 120.
- `FOE_LEVEL` thử cho vùng sau bằng cách đưa trùm này lên cấp (6 đội, 6 trận mỗi đội): trung bình 111 giây ở cấp 10, 97 ở cấp 15, 95 ở cấp 20, thắng hết. Trùm mới của từng vùng vẫn phải đo lại.
- (Số cũ, lúc trùm còn 18.000 máu) Trùm ở cấp 20, vũ khí bậc 5, đủ cây, cả 20 đội có thể xếp, 24 trận mỗi đội: đội nào cũng thắng 24/24. Trung bình đội có Vy 36,9 giây, không có Vy 42,5 (máy dùng đòn nặng); 38,1 và 44,7 (máy chỉ bấm đòn thường). Có Vy nhanh hơn 13–15%.

## Từ bước 4B, Ruộng Bậc Thang
- Đo cân bằng Trâu Bùn đúng một đợt, 480 trận, mỗi đội 12 trận ở cấp 10 vũ khí bậc 3 và 12 trận ở cấp 8 vũ khí bậc 2. Thời gian tính bằng giây, chỉ trận thắng:

  | Đội | Cấp 10, thắng | Cấp 10, thời gian | Cấp 8, thắng | Cấp 8, thời gian |
  | --- | --- | --- | --- | --- |
  | Nhiên, Mộc, Dạ | 12/12 | 98 (85–113) | 11/12 | 107 (86–121) |
  | Nhiên, Mộc, Vy | 12/12 | 99 (85–121) | 12/12 | 119 (95–147) |
  | Nhiên, Vy, Dạ | 10/12 | 100 (85–125) | 12/12 | 108 (94–129) |
  | Mộc, Vy, Dạ | 6/12 | 108 (94–118) | 11/12 | 119 (99–133) |
  | Thạch, Vy, Dạ | 9/12 | 112 (94–143) | 11/12 | 123 (108–151) |
  | Nhiên, Thạch, Dạ | 11/12 | 115 (102–136) | 11/12 | 126 (105–147) |
  | Lam, Nhiên, Dạ | 9/12 | 115 (96–128) | 11/12 | 115 (107–131) |
  | Lam, Nhiên, Mộc | 12/12 | 115 (97–136) | 12/12 | 130 (113–156) |
  | Nhiên, Mộc, Thạch | 12/12 | 119 (97–135) | 12/12 | 122 (98–141) |
  | Lam, Nhiên, Thạch | 12/12 | 119 (98–145) | 12/12 | 126 (109–158) |
  | Lam, Vy, Dạ | 11/12 | 119 (84–175) | 10/12 | 130 (99–178) |
  | Lam, Thạch, Dạ | 10/12 | 120 (105–144) | 12/12 | 121 (105–133) |
  | Lam, Thạch, Vy | 12/12 | 122 (101–144) | 12/12 | 144 (125–155) |
  | Lam, Mộc, Thạch | 12/12 | 129 (108–169) | 12/12 | 140 (123–154) |
  | Lam, Nhiên, Vy | 12/12 | 131 (112–160) | 12/12 | 155 (119–189) |
  | Lam, Mộc, Dạ | 11/12 | 132 (113–158) | 11/12 | 145 (129–162) |
  | Lam, Mộc, Vy | 12/12 | 133 (114–166) | 12/12 | 137 (107–160) |
  | Nhiên, Thạch, Vy | 12/12 | 143 (118–192) | 11/12 | 159 (131–192) |
  | Mộc, Thạch, Dạ | 11/12 | 157 (132–224) | 9/12 | 168 (141–199) |
  | Mộc, Thạch, Vy | 12/12 | 157 (136–188) | 12/12 | 165 (127–221) |

  Trung bình 122 giây ở cấp 10, 133 giây ở cấp 8. Không đội nào dưới 50%, nên đạt mốc đã chốt và không đổi số nào.
- Bảng trên đo TRƯỚC khi sửa hai lỗi luật ở mép đầm (`fence` và trâu tự lùi). Cả 32 trận thua đều do hai lỗi đó. Chạy lại đúng 37 trận từng bị đặt lại trên bản đã sửa thì thắng cả 37. Chưa đo lại cả bảng, nên số thắng thật cao hơn bảng, thời gian có thể lệch chút ít.
- Sáu đội vượt 130 giây ở cấp 10, lâu nhất là hai đội có Mộc và Thạch (157). Trung bình các đội vẫn trong 90–130.
- Ngoài bảng số của kế hoạch: Cua Giáp Bùn quay 1,7 (nháp đầu 2,1) để vòng ra sau lưng được.
- Làm hết mọi thứ thì lên cấp 12, kế hoạch tính tay là 11; tới lúc đánh trâu là 10–11.
- FPS bản đóng gói, Intel UHD, 1920×889: các góc ở ruộng 82–126 FPS, GPU 4,5–7,4 ms. Trận trâu giai đoạn 2 trong 25 giây: 82 FPS, GPU 7,1 ms, 5% số khung trên 9,7 ms, 7,6% khung chậm hơn 60 FPS. Luân phiên 8 lượt với bản trước đợt này: đỉnh vách bản cũ 106, bản mới 105 FPS; trạm làng bản cũ 88, bản mới 91, trong khi bản cũ tự hạ còn 1728 còn bản mới giữ 1920.
- Chơi tiếp ngay khi vừa mở trang ở bản lưu nằm trong ruộng phải chờ khoảng 5 giây sau màn mờ. Để bước 5.
- Trong lượt chơi trọn chưa đánh trại sau đầm; trại này mới chỉ có test tự động.
- Bơi, bản đồ, nút cửa nước trên điện thoại mới thử bằng khung giả lập.

## Từ đợt chỉnh hình Ruộng Bậc Thang
- FPS bản đóng gói, Intel UHD, 1920×889, 8 lượt luân phiên với bản trước đợt này (mức Thấp 6 lượt, ngang 1344):

  | Góc | GPU cũ / mới | FPS cũ / mới | Tam giác cũ / mới |
  | --- | --- | --- | --- |
  | Guồng tầng 3 | 6,4 / 7,3 ms | 83 / 83 | 392.137 / 395.576 |
  | Nặng nhất ở ruộng (30, 35, nhìn 140) | 7,0 / 7,2 ms | 77 / 81 | 439.126 / 445.512 |
  | Mép nam làng nhìn sang tây | 5,2 / 5,0 ms | 80 / 86 | 443.318 / 444.882 |
  | Guồng tầng 3, mức Thấp | 3,3 / 3,3 ms | 132 / 142 | 189.848 / 193.114 |

- Trận trâu giai đoạn 2: 82 FPS, GPU 6,9 ms, 5,7% khung chậm hơn 60 FPS, độ phân giải tự hạ còn 1728.
- Quét 678 góc ở ruộng: không góc nào vượt trần, nặng nhất khoảng 446.000 tam giác, 94 lệnh vẽ.
- Quét 448 góc ở làng thấy 2 góc ở mép nam vượt trần tam giác: (24, 48) và (12, 48) nhìn sang tây, 465.784 và 465.608. Bản trước cũng đã vượt (464.772 và 461.653), lúc vừa chuyển mức hình. Chưa sửa.
- Địch lội nước mới xem bằng cách thả địch xuống ruộng, chưa gặp trong một trận chơi thật.

## Nhật ký nghiệm thu từng bước

| Bước | Trạng thái |
| --- | --- |
| 1. Làng diều: chạy, nhảy, leo, lượn, thể lực, camera | Xong (2026-12-24): test tự động đạt, đã thử hết tiêu chí trong Chrome thật bằng phím giả lập. Đã nâng hình ảnh, ảnh trước và sau ở [docs](docs/so-sanh-hinh-anh-buoc-1.jpg). Chờ người dùng cảm nhận độ mượt |
| Menu Cài đặt (ngoài lộ trình) | Xong (2026-12-24): Điều khiển, Hình ảnh, Âm thanh; tự lưu; đã thử từng mục, tải lại trang, khung điện thoại đứng và ngang |
| 2. Chiến đấu, Nhiên và Mộc, đổi nhân vật, Nổ Hơi, 2 loại địch | Xong (2026-12-25): test đạt, đã thử hết tiêu chí trong Chrome bằng phím, chuột và cảm ứng giả lập, cả bản đóng gói. Chờ người dùng thử lực đòn, độ khó, độ dễ đọc của báo hiệu |
| 3. Trùm, rương, câu đố, lưu game | Xong cả 4 phần (2026-12-25): 3.1 lưu game, 3.2 rương và ba câu đố, 3.3 dân làng, nhiệm vụ, đảo đền, 3.4 trùm. Test đạt, đã chơi trọn chuỗi bằng phím giả lập trên bản đóng gói, tải lại ở từng mốc lưu; đã chơi trọn một mạch từ Chơi mới trong Chrome thật (đi bộ hết đường, tải lại 4 lần, thua rồi đánh lại, hạ trùm); đã đi lại bước 1, 2, Cài đặt, khung điện thoại. Chờ người dùng thử độ khó trùm, độ dễ hiểu của gợi ý, điện thoại thật |
| 4A. Thạch, Vy, Dạ, Đội hình, đủ phản ứng, lên cấp, tải vùng, phòng thử nghiệm | Xong (2026-12-25): 219 test đạt; đã chơi trọn một mạch từ Chơi mới trong Chrome thật (8 rương, 3 câu đố, 2 trại, cổng, hạ trùm bằng đội Dạ, Vy, Thạch trong 107 giây), tải lại trang ở 6 mốc, kể cả lúc bảng Nâng cấp đang mở; cả bản đóng gói; bản lưu bước 3 mở được. Chờ người dùng thử lực đòn của ba người mới, ngắm bằng Vy, điện thoại thật |
| Cân bằng 4A: nứt giáp dần, bình máu, cấp địch theo vùng | Xong (2026-12-25): 244 test đạt; đã thử trong Chromium phím F, hủy khi né, tải lại trang, bản lưu cũ, vết nứt, cấp địch, ba khung điện thoại. Chờ người dùng đánh thử trùm |
| 4B, Ruộng Bậc Thang: cầu dây, bản đồ phím M, bơi, nước và ba câu đố, Thạch vào đội, hai địch mới, Trâu Bùn Ngàn Năm | Xong (2026-12-26): 324 test đạt; đã chơi trọn từ Chơi mới tới Mảnh Lõi thứ hai trên bản đóng gói bằng phím giả lập, tải lại ở từng mốc kể cả lúc nước đang dâng và bè ở giữa hồ; mở được bản lưu v1 tới v4; khung điện thoại đứng và ngang. Ảnh ở [docs/ruong-bac-thang](docs/ruong-bac-thang). Chờ người dùng đánh thử trâu, thử điện thoại thật |
| Chỉnh hình ảnh và giao diện Ruộng Bậc Thang (không đổi lối chơi, chỉ số) | Xong (2026-12-26): 335 test đạt; bản đóng gói mở được bản lưu v1, v3, v4, console không lỗi; khung điện thoại đứng và ngang có tai thỏ giả. Ảnh trước và sau: `docs/ruong-bac-thang/6-*.jpg`. Chờ người dùng xem lại |
| 4B, phần còn lại: Rừng Tre Sương, Tàn Tích Tro, cốt truyện Vy và Dạ | Chưa làm |
| 5. Âm thanh, hiệu ứng, cân bằng, tối ưu | Chưa làm |
