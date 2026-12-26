# Mảnh Vỡ Thiên Đảo

Game 3D phiêu lưu trên trình duyệt. Thiết kế đầy đủ và lộ trình 5 bước nằm trong [game.md](game.md): đọc trước khi thêm tính năng. Số đo cân bằng, FPS và nhật ký từng bước nằm trong [docs/can-bang.md](docs/can-bang.md).
Luôn trả lời người dùng bằng tiếng Việt. Chữ trong game và chú thích trong code cũng bằng tiếng Việt có dấu.

## Lệnh

| Lệnh | Việc |
| --- | --- |
| `npm run dev` | Chạy bản phát triển. Mở `/?phong-thu` là phòng thử nghiệm: gọi địch, hình nộm, đặt dấu, chỉnh cấp, đo sát thương; chỉ có ở bản dev, không ghi bản lưu |
| `npm test` | Vitest, không cần trình duyệt. Một file: `npm test -- stamina`. Hai nửa cùng lúc: `npm test -- --shard=1/2` và `2/2`, mỗi nửa 30–60 giây |
| `BOT=1 npm test -- boss --silent=false` | Người chơi máy đo độ khó trùm (`bull` là trâu): `SEEDS=<số trận>`, `TEAMS=<một phần tên>` hoặc đúng thứ tự `vy+lam+nhien`, `LEVEL`, `WEAPON`, `BOSS_AT` (đưa trùm lên cấp khác), `PART=1/6` (chia cho sáu tiến trình) |
| `npm run typecheck` | Kiểm kiểu |
| `npm run build`, `npm run preview` | Đóng gói vào `dist/` và chạy thử. Tìm `phong-thu` trong `dist/` phải không thấy |

## Cấu trúc

```
src/main.ts          ghép hệ thống, thứ tự cập nhật
src/game/            fightNews, notices: dòng chữ, rung camera, lưu game khi có việc vừa xảy ra
src/data/            MỌI chỉ số và bố cục
  zones/             nội dung từng vùng (`ZoneContent`): rương, câu đố, người, trại, bước nhiệm vụ, trùm, phần thưởng. `CONTENT` là mọi vùng
  adventure, quest   rương, câu đố, đảo đền, lời thoại ở làng; `QUEST_FLAGS`
  terraces, fieldQuest   bố cục ruộng; lời thoại, rương, vịt, trại ở ruộng
  boss, bull         chỉ số hai trùm; kiểu chung `GiantSpec`, `Yard`, `WaveSpec`
  characters, combat, growth, enemies (`foeAt`), regions (`ZONES`), map, look, world, scenery, player, camera, controls, strings
src/settings/        settings: mọi cài đặt, khoảng cho phép, tự lưu; keys: gán phím
src/save/            save: định dạng, phiên bản, chuyển đổi; session: chụp và áp hành trình
src/growth/Growth    kinh nghiệm, đồng, vũ khí, ô kỹ năng → một `HeroSpec` mới cho từng người
src/adventure/
  Progress           những việc đã làm. Mọi thứ khác suy ra từ đây
  Quest              bước, mục tiêu, đích, lời thoại của mọi vùng, đọc từ `CONTENT`
  ZoneRules          luật chung một vùng: rương, người, câu đố, mảnh lõi. VillageRules, Fields kế thừa để thêm cơ chế riêng
  ZoneView           hình động chung một vùng. VillageView, FieldsView kế thừa; zoneViews chọn lớp cho từng vùng
  Adventure          ghép các vùng: phím E, hội thoại, phần thưởng, khu đã đi. Phát sự kiện (events) qua `drain()`
  solids, layout     khối va chạm và chỗ đặt dùng chung cho rương, người
  Pinwheels, Lamps, MistBridge, Gate; Ducks, Splashes, wildlife   món riêng của làng; của ruộng
  props, propRig, folk   phần đứng yên gộp vào khối làng; dựng món động; model dân làng
src/water/           Water: mực nước ba hồ; Raft: bè. Không đụng hình
src/core/            stage (renderer, vòng lặp), input, held, models, random, slices (việc nặng chia lát)
src/player/
  PlayerController   một máy trạng thái ground / air / climb / glide / swim. Một cửa cho chiến đấu: `drive`
  HeroRig, skeleton  khung xương, gộp mảnh thành SkinnedMesh; `jointsInto`, `addPiece` dùng chung cho mọi model có xương
  HeroAnimator, attackPoses, face, flask, *Model   tư thế, mặt, bầu nước, từng người
src/combat/
  Combat             giữ thứ tự mỗi bước, địch đánh, trùm, trạm. Kế thừa HeroMoves (đòn của người chơi) ← Wounds (sát thương, phản ứng, vùng phép, cháy)
  events, Shots      sự kiện và lựa chọn của Combat; đạn của địch
  Fighter, Party, Hits, Elements, Targeting, Target, Arrows, ClayWall
  CombatVfx, HeroVfx, BullVfx, reactionVfx, solidFx, vfxPools, Decals   hiệu ứng từ các nhóm instanced dựng sẵn
src/enemies/
  Giant, Fight       khung trùm: `Giant` (đi, chọn đòn, giáp, choáng, giai đoạn), `Bout` (sóng, bỏ chạy, đặt lại, kết thúc)
  Boss + Duel, Bull + BullDuel   hai trùm; fights: danh sách `FIGHTS`
  Enemy, Camp, FoeModel, CampView, BossModel, BossView, BullModel, BullView, mire
src/camera/FollowCamera
src/world/           Village, Collision, Batch, toon, Outline, Fade, Ground, Grass, Trees, Signs, Temple...
  regions/           Regions: tải, gỡ vùng theo khoảng cách; release: trả bộ nhớ GPU; village, terraces: hai `RegionSpec`
  terraces/          shape (từ một điểm ra tầng, độ cao, hồ; không có hình), địa hình, lúa, nước, cầu dây, vách
src/ui/              Hud, CombatHud, BossBar, QuestHud, SettingsMenu, TeamMenu, WorldMap, StartCard, dom; styles/ mỗi màn hình một file, thứ tự trong style.css có ý nghĩa
src/lab/             phòng thử nghiệm, cách làng 400 m
tests/               *Helpers: khu thử, bản đồ thật, sàn đấu, nhiệm vụ; bot: người chơi máy; framework: vùng chỉ khai báo bằng dữ liệu, gỡ vùng trả hết bộ nhớ
```

## Thêm một vùng

1. `src/data/zones/<vùng>.ts`: một `ZoneContent`, rồi thêm vào `CONTENT`. Rương, câu đố, lời thoại, mục tiêu, dấu chỉ, nhắc thiếu người, mảnh lõi, phần thưởng, số đếm rương chạy ngay, không viết thêm luật. `tests/framework.test.ts` là ví dụ nhỏ nhất.
2. Cờ mới thêm vào cuối `QUEST_FLAGS`. Có cờ hay mục mới trong bản lưu thì tăng `SAVE_VERSION` (xem Bản lưu). Khu có tên thêm vào `AREAS`, cấp vào `ZONES`.
3. Cảnh: một `RegionSpec` với `raise()` là hàm sinh, `yield` đều để mỗi lát dưới vài mili giây; gọi `addChestSolids`, `addFolkSolids`, `hangSigns`. Có hai mức hình thì ghi `detail` và `far`.
4. Trùm: lớp kế thừa `Giant` (chỉ viết đòn riêng) và `Bout`, một dòng trong `FIGHTS`, ghi id vào `boss.fight` của vùng. Lời nhắc trong trận ở `fightNews.ts`.
5. Vẫn phải viết code: cơ chế câu đố riêng (kế thừa `ZoneRules`, gọi `this.solve(id)`, đăng ký trong `Adventure`), hình riêng (kế thừa `ZoneView`), ngoại hình người mới (`folk.ts`), hình và đòn của trùm.

## Thứ tự mỗi khung hình

1. `onStep`, đúng 1/60 giây, có thể 0 hoặc nhiều lần: `input.update` → `combat.step`: đổi người, khóa → đòn của Fighter → `player.step` → tính trúng → vùng phép, cháy → địch → trùm → đạn. Đang khựng hình thì chỉ gọi `settle()`. Sau cùng là `adventure.step`.
2. `onFrame`, một lần: vị trí nội suy theo `alpha` → sự kiện cho hiệu ứng, HUD, lời nhắc → animator → camera → địch, hiệu ứng → `updateViewInfo` → vùng, trời → vùng bóng → HUD.
3. Vẽ.

## Quy ước

**Chung**
- Mét, giây, radian. x đông, z nam, y lên. Góc 0 nhìn về +z; model nhìn về +z.
- Luật chơi chỉ nằm trong `onStep`. Hình ảnh đọc `renderPosition(alpha)`, không đọc `position`, nếu không màn hình 144 Hz sẽ giật.
- Chỉ số cân bằng và bố cục nằm trong `src/data`. Tỷ lệ trang trí nhỏ để tại chỗ dựng.
- Luật không gọi thẳng hình ảnh hay HUD: đẩy sự kiện, `main.ts` chia ra.
- Tạm dừng thì chỉ `onStep` ngừng; camera và hình vẫn chạy để thấy ngay thay đổi trong Cài đặt.
- Bản dev có `window.game` (`stage`, `player`, `camera`, `world`, `regions`, `travel`, `settings`, `combat`, `adventure`, `views`, `progress`, `growth`, `save`, `vfx`, `cast`, `camps`, `THREE`...). Mọi thứ của phòng thử nghiệm nằm sau `import.meta.env.DEV`.

**Cài đặt và phím**
- Chỉ đọc `settings.value` mỗi khung hoặc `settings.watch`; không chép ra chỗ khác, không tự gọi localStorage. Mục mới: kiểu, mặc định, `RANGES` trong `settings.ts`, một dòng trong `SettingsMenu.ts`, chữ trong `SETTINGS_TEXT`.
- Hành động mới: `ACTIONS`, `DEFAULT_KEYS`, `SETTINGS_TEXT.actions`. Đọc phím qua `settings.value.controls.keys`.
- Nút chuột là mã phím (`Mouse0`...), chỉ tính khi chuột đang khóa. Đánh có phím phụ J.
- Phím đang giữ nhớ theo từng nguồn (`Held`): nhả một phím không buông hành động khi phím kia còn giữ.
- Chuyển động chuột và vuốt là quãng đường, không nhân `dt`. Chỉ cần gạt tay cầm và phần đuổi theo của độ mượt mới nhân.

**Bản lưu**
- Đổi cấu trúc thì tăng `SAVE_VERSION`, thêm một hàm vào `MIGRATIONS`, thêm file mẫu vào `tests/saves`. Không sửa hàm cũ và mẫu cũ. Id đã phát hành không đổi.
- Lưu chỉ gọi từ `main.ts` và `notices.ts`. Đang trận trùm thì không lưu lúc uống bình hay thấy khu mới, nên tải lại là về trước trận.
- `facing` cộng dồn qua nhiều vòng: ghi ra ngoài thì gói lại bằng `angleDelta(0, góc)`. Đặt người chơi vào chỗ đã lưu thì tính độ cao từ mặt đất.
- Bản lưu chỉ áp khi bấm Chơi tiếp, nên Chơi mới không phải dọn gì. Lưu ở vùng khác thì tải vùng xong mới đặt người; màn mờ phải nói đang tới đâu (`hud.heading`).

**Va chạm và cảnh**
- Khối va chạm phải kín, có bề dày, mặt trước quay ra ngoài. Vật mảnh dùng `THIN` (`camera: false`). Chỉ vách đá có `climbable`.
- Khối bật tắt lúc chơi dùng `CollisionWorld.addToggle`; ít tam giác thôi vì xét thẳng, không qua cây.
- Khối tĩnh có màu đi qua `Batch`; vật lặp lại dùng `InstancedMesh`.
- Không thêm vùng cấm vào `open()` trong `Village.ts`: mọi cây sẽ đổi chỗ.
- Biển nằm trong `SIGNS`; không để đinh, trang trí gần chữ, dễ nhầm thành dấu tiếng Việt.
- Model ngoài: chỉ CC0, ghi vào `CREDITS.md` và `public/models/models.json`.
- Vật liệu, ảnh dùng chung giữa các vùng phải đánh dấu `userData.shared`, nếu không gỡ vùng sẽ bỏ mất. Lượt `settings.watch` phải thôi nghe khi gỡ.
- Món của một vùng mà vẽ ngoài vùng thì hỏi `regions.detailed(id)`. Viền của khối tĩnh tắt khi xa hơn `OUTLINE.reach`.

**Hiệu năng.** Trần: 100 lệnh vẽ, 450.000 tam giác, 9 ms GPU trên Intel UHD ở 1920×889. Đang sát trần (95–99 lệnh vẽ, khoảng 449.000), thêm gì thì bớt chỗ khác.
- Nhân vật không quá 16.500 tam giác, mỗi con địch không quá 1.200 (viền và bóng nhân lên ba).
- Mây, đảo xa chỉ gửi đám trong khung nhìn; sỏi, hoa, rương, người chỉ gửi món ở gần; cây chỉ đổ bóng trong vùng bóng. Mesh đứng yên có `userData.reach` thì `hideFar` ẩn khi xa (vẽ 0 đỉnh vẫn tốn một lệnh vẽ).
- Hiệu ứng cảnh tốn máy tắt theo `graphics.scenery`, shader đọc `viewInfo.scenery`.

**Shader**
- Sửa vật liệu có sẵn thì dùng `patch()`, không gán thẳng `onBeforeCompile`. Giá trị từ Cài đặt đi qua uniform trong `viewInfo`.
- `toonSteps` bắt đầu bằng hai số 0, nếu không mặt khuất nắng lộ sọc bóng.
- Vật có thể che người chơi phải dùng `fadeable`; tán cây, đèn đăng ký vào `Fader`. Trâu, cột đá, cửa nước chung một mesh nên tan bằng `veiled`.
- Công thức có cả bản TypeScript và GLSL phải sửa cùng lúc: `edgeWobble` (Ground.ts), mật độ cỏ (Grass.ts).
- Vách ruộng tính nắng mượt theo góc (`bank.ts`), không dùng nấc của `toon`.
- Mặt nước là một mesh, `kind` chọn loại: 0 ruộng, 1–3 hồ, 4 thác, 5 bọt, 6 hơi nước. Thác, bọt, hơi nước tan khi sát camera hoặc che người chơi.

**Rương, nhiệm vụ**
- Phần thưởng tính lại từ `Progress` mỗi lần (`applyRewards`), không cộng dồn vào đâu khác. Bước, mục tiêu, lời thoại cũng vậy.
- Rương: `y` chỉ ghi khi nằm trên sàn, vách; `after` là hiện ra sau khi giải câu đố đó.
- Người chưa gặp (`party.absent`) không xếp vào đội được: Thạch khóa tới khi có cờ `thachJoined`. Bản lưu trước phiên bản 4 luôn có Thạch.
- Câu đố cần nguyên tố của ai thì ghi `needs`.
- Đang hội thoại thì `combat.step` nhận phím trống: người chơi đứng yên mà thế giới vẫn chạy.

**Chiến đấu**
- Khi `drive` trống, `PlayerController` phải chạy y như bước 1; `tests/unchanged.test.ts` canh.
- Mọi đòn của địch có báo hiệu trên đất và trên thân, chốt hướng trước khi đánh `lockAim` giây.
- Phản ứng mới: một dòng trong bảng ở `data/combat.ts`. Đòn mới: chỉ số trong `characters.ts`, tư thế trong `attackPoses.ts`. Địch mới: `FOES`, hàm dựng trong `FoeModel.ts`, tư thế trong `CampView.ts`.
- Mỗi mục tiêu giữ tối đa hai dấu không phản ứng với nhau.
- Duyệt mọi nhân vật thì dùng `party.roster`; `party.members` chỉ là ba người trong đội. Đổi đội qua `combat.setTeam`, bị chặn khi `teamLock` khác null.
- Cấp, vũ khí, ô kỹ năng không có nhánh riêng trong `Combat`: `Growth` sửa bản sao `HeroSpec`. Cấp 1 trùng số gốc.
- Giữ nút Đánh: người có `guard` thì thủ, có `aim` thì ngắm, còn lại là đòn nặng. `main.ts` đặt `combat.sight` sau khi camera cập nhật.
- Bình máu: chỉ trừ khi uống xong. Gục cả đội thì `rest()` cho đầy.
- Cấp địch cố định theo trại (`CampSpec.level`), trong khoảng của vùng, chỉ số lấy qua `foeAt`. Không cho địch mạnh theo người chơi.

**Trùm**
- Chỉ số trùm đã là số ở đúng cấp của nó, không nhân thêm; trùm đứng ở cấp cao nhất của vùng. Nhiệm vụ chính cộng nửa việc phụ phải đủ cấp đánh trùm (`tests/zones.test.ts` canh).
- Phải hạ được bằng bất kỳ đội ba người nào: không đội nào dưới 40%, trung bình 90–130 giây ở đúng cấp.
- `armor` là phần sát thương lọt qua, 0 là không đánh được. Máu dừng đúng ở nửa để không nhảy cóc giai đoạn 2.
- `crack` là số vết nứt: Nổ Hơi, Rạn Vỡ 1, phản ứng khác 0,25; đòn nặng 0,25, mỗi cú vung chỉ tính một lần, tên của Vy phải kéo căng. Đủ 3 thì choáng `stun` giây, vết cuối do nứt dần thì `worn` giây.
- Sóng chuông gọi `hurt` với `sure`: đang né vẫn trúng, chỉ độ cao bàn chân mới tránh được. Đừng cho đòn khác dùng.
- Trận chỉ đặt lại khi người chơi ra khỏi sân (`leave`) và khỏi tầm với của trùm (`clear`) quá `wait` giây; vừa trúng đòn thì `pushed` giây sau mới tính. Đang trận thì trạm không hồi, không cấp bình.
- Địch trùm gọi ra là một `Camp` có `onCall`, không tính kinh nghiệm.
- Sân có vòng chắn thì khai `fence` để Nét Mực của Dạ dừng trong đó. Trâu ở ngoài `roam` mà người chơi ở giữa nó và vòng đá thì phải lùi vào.
- `player.pace` là phần tốc độ còn lại trong bùn; né và lao theo đòn không bị chậm.
- Combat chỉ có trận trùm khi nhận `fights: [...]`. Hạ trùm đi qua `onFightWon` → `Adventure.fightWon` → `Progress`.

**Ruộng và nước**
- Chỗ đặt ghi bằng `angle`, `out` tính từ `SUMMIT`, đổi bằng `spot()`; độ cao lấy từ `terraceGround`.
- Mức đã chọn nằm ở `Progress.water` (được lưu), mặt nước đang ở đâu nằm ở `Water.levels`. Mở bản lưu thì `settle()` trước khi đặt người chơi.
- Không được kẹt vì nước: tay quay ở bờ khô, lòng hồ dốc thoải. `tests/water.test.ts` đi thử đủ 8 tổ hợp. Bè đã cập bệ thì mắc luôn.
- Màu lúa chỉ lấy từ `fieldTint`, bản đồ phím M dùng chung. `trailDistance`, `dirtEdge` chỉ để tô đất; luật và chỗ trồng cây dùng `roadDistance`.

**Giao diện**
- Ô nào cũng cách mép bằng `--safe-*` (20px cộng tai thỏ). Thanh nào cũng vơi từ phải sang trái.
- Ô cố định mới thì thêm lớp của nó vào `measure` trong `QuestHud.ts` để mũi tên chỉ hướng tránh; dấu chỉ không được đè cụm nút cảm ứng.
- Dòng giữa màn hình: tin cần thấy ngay dùng `say`, tin chờ được dùng `sayNext`.
- Ô nhập nào cũng có `id`; `<label for>` chỉ cho dòng có ô nhập, hàng nút chọn dùng `<span>`. Kiểm cả tab Issues của DevTools.

## Bẫy đã gặp

**Vật lý, camera**
- `Octree.triangleCapsuleIntersect` của Three.js trả về cạnh đầu tiên chạm phải, không phải gần nhất: dùng `capsuleHit.ts`.
- Bám đất phải hạ từng nấc nhỏ, nếu không lún vào mép bậc rồi bị đẩy ngang.
- Tia dò camera phải song song, chụm về đầu thì góc khung hình cắt vào tường.
- Hồi sinh phải quay mặt vào trong đảo, nếu không người chơi còn giữ phím sẽ rơi lặp lại.
- Khựng hình phải gọi `settle()`, nếu không nội suy giật lùi.

**Hình**
- Cây trồng theo điểm đất thấp nhất quanh gốc trừ `sink`; đáy dừa vát 0,3 m.
- Khối nhiều cạnh có pháp tuyến tách ở góc nên viền sẽ rách: dùng hướng `hull` do `addHull` tính. Viền phải tan trước vật (`lineEarly`).
- Vật liệu hai mặt lật pháp tuyến ở mặt sau, lá lốm đốm đen: dùng `evenLeaves`.
- Lật khối bằng `scale(-1, 1, 1)` không lật pháp tuyến; khối tự dựng theo index phải đúng chiều mặt. Sai thì viền trùm kín, nhìn thành màu đen.
- Vật ẩn không được `compileAsync` biên dịch: phải bật hết lên, vẽ một lần rồi ẩn lại.
- Đổi cỡ tranh bóng phải `dispose`, đặt `shadow.map = null` và tính lại bước làm tròn trong `focus`.
- Mất rồi phục hồi WebGL: thứ chỉ vẽ một lần (chân dung) phải vẽ lại khi `webglcontextrestored`; tranh bóng phải `dispose` ngay lúc `webglcontextlost`.

**Trình duyệt**
- Đang khóa chuột thì trình duyệt nuốt Esc: menu mở theo `pointerlockchange`. Ngay sau Esc, Chrome từ chối khóa lại khoảng 1,3 giây nên `lock()` thử lại tới 2 giây. Bỏ chuyển động chuột trong 60 ms đầu sau khi khóa.
- Trình duyệt do công cụ mở có cửa sổ thì không khóa được chuột, Chrome ngầm thì được. Esc giả lập không nhả chuột: gọi `document.exitPointerLock()`.
- Thẻ (`.card`) ẩn bằng `visibility`: chỉ làm trễ ở chiều đóng, nếu không lúc mở chưa nhận được tiêu điểm bàn phím.

**Test**
- Gọi thẳng `npx vitest` khi thư mục mở bằng `c:\` chữ thường thì mọi test hỏng với lỗi `reading 'config'`. Dùng `npm test`.
- Hết giờ chờ thường là do máy bận: đóng trang game rồi thử lại, hoặc chạy cùng file trên bản cũ để so. `maxWorkers` để 50% vì khoảng mười file dựng cả làng.
- Laptop chạy pin thì Windows đẩy lệnh chạy nền sang nhân tiết kiệm điện, test chậm khoảng 5 lần và hết giờ chờ: cắm sạc, hoặc chạy qua `cmd /c "start /b /wait /affinity FF npm.cmd test"`.
- Hàm chạy cho từng điểm ảnh, từng tam giác lúc dựng (`dirtDistance`, `share`) không dùng `Math.hypot`. Sửa chúng thì hình và cây va chạm phải giống hệt trước.
- Các trận của người chơi máy dùng chung một bản đồ: hết trận phải tắt khối bật tắt.
- Trận thua lạ (trùm còn đầy máu, hết giờ) thường là lỗi luật, không phải khó: xem số lần đặt lại và chỗ đứng cuối trận. Thứ tự người trong đội có ảnh hưởng.

**Đo FPS**
- So hai bản thì đóng gói cả hai, đo luân phiên trong một trình duyệt, ít nhất 8 lượt, đảo thứ tự, chờ 5 giây sau khi tải. Thời gian GPU (`EXT_disjoint_timer_query_webgl2`) đáng tin hơn FPS.
- Cửa sổ bị che chỉ chạy 1 khung/giây. Chrome ngầm với `--use-angle=d3d11 --enable-gpu` đo ổn định.
- Laptop nóng thì CPU tụt còn khoảng 40% xung, FPS giảm 30–40%: xem `Get-Counter '\Processor Information(_Total)\% Processor Performance'` trước khi đo. Khung hình tự hạ độ phân giải khi máy chậm (`relief` trong `stage.ts`): canvas khác 1920 thì bỏ lượt đo.

## Tiến độ

| Bước | Trạng thái |
| --- | --- |
| 1. Làng diều, menu Cài đặt | Xong |
| 2. Chiến đấu, Nhiên, Mộc | Xong |
| 3. Trùm, rương, câu đố, lưu game | Xong |
| 4A. Thạch, Vy, Dạ, đội hình, lên cấp, tải vùng | Xong |
| 4B. Ruộng Bậc Thang | Xong, đã rà soát và gom khung chung (thẻ git `buoc-4b-xong`) |
| 4B, phần còn lại: Rừng Tre Sương, Tàn Tích Tro, cốt truyện Vy và Dạ | Chưa làm |
| 5. Âm thanh, hiệu ứng, cân bằng, tối ưu | Chưa làm |

Còn nợ:
- Chưa thử tay: điện thoại thật, Esc thật khi khóa chuột, độ khó hai trùm, lực đòn.
- Chưa có âm thanh. Chưa đánh trên không, khi leo, khi lượn, khi bơi.
- Bản lưu không ghi trại: mở lại game thì trại sống lại.
- Hai góc ở mép nam làng nhìn sang tây, (24, 48) và (12, 48), vượt trần tam giác: khoảng 465.000.
- Mở trang lần đầu mất khoảng 10 giây; chơi tiếp ở ruộng chờ thêm khoảng 5 giây.
- Bảng cân bằng của Trâu Bùn đo trước khi sửa hai lỗi ở mép đầm, chưa đo lại. Hai đội có Mộc và Thạch lâu nhất, 157 giây.
- Hai vùng nằm gần nhau nên lúc chơi thật không vùng nào bị gỡ, chỉ đổi mức hình. Gỡ thật có test tự động canh.
