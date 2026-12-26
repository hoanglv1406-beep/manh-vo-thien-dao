# Mảnh Vỡ Thiên Đảo

Game 3D phiêu lưu trên trình duyệt. Thiết kế đầy đủ và lộ trình 5 bước nằm trong [game.md](game.md): đọc trước khi thêm tính năng.
Luôn trả lời người dùng bằng tiếng Việt. Chữ trong game và chú thích trong code cũng bằng tiếng Việt có dấu.

## Lệnh

| Lệnh | Việc |
| --- | --- |
| `npm run dev` | Chạy bản phát triển |
| `npm run dev` rồi mở `/?phong-thu` | Phòng thử nghiệm: gọi địch, hình nộm, đặt dấu, gây phản ứng, chỉnh cấp, đo sát thương. Chỉ có ở bản dev, không ghi bản lưu |
| `npm test` | 335 test (thêm 40 mục bảng cân bằng của hai trùm chỉ chạy khi có `BOT=1`): di chuyển, camera, bản đồ, cài đặt, chiến đấu, sáu nhân vật, phản ứng, bình máu, cấp địch theo vùng, lên cấp, lưu game, khám phá, nhiệm vụ, hai trùm, ruộng, nước, bè, bản đồ, tải vùng (Vitest, không cần trình duyệt, 10–60 giây tùy máy bận). Chạy một file: `npm test -- stamina`. Chạy hai nửa cùng lúc: `npm test -- --shard=1/2` và `2/2` |
| `npm run typecheck` | Kiểm kiểu |
| `npm run build`, `npm run preview` | Đóng gói vào `dist/` và chạy thử bản đóng gói |

## Cấu trúc

```
src/main.ts               ghép hệ thống, thứ tự cập nhật
src/data/                 MỌI chỉ số: player, camera, world (bản đồ, màu, ánh sáng), look (viền, mờ dần, cỏ, sỏi), controls, strings,
                          characters (đòn của sáu người), combat (né, khựng, khóa, bảng phản ứng, tường gốm, bình máu), growth (cấp, vũ khí, cây kỹ năng, phần thưởng), regions (tầm tải, gỡ vùng, `ZONES`: cấp từng vùng), enemies (địch, `foeAt`: chỉ số theo cấp, vị trí và cấp trại),
                          adventure (rương, câu đố, đảo nhỏ, phần thưởng), quest (đảo đền, cổng, dân làng, bước nhiệm vụ, lời thoại), boss (chỉ số trùm, từng đòn, sóng chuông, địch gọi ra)
                          terraces (bố cục ruộng: tầng, thửa, hồ, bè, tay quay, trạm), fieldQuest (bước, lời thoại, rương, đàn vịt, trại ở ruộng), bull (trâu, cột đá, bùn, cửa nước), map (khu có tên, khung bản đồ), scenery (cò, chuồn chuồn, bù nhìn cảnh, gợn nước: chỉ là hình)
src/settings/
  settings.ts             MỌI cài đặt của người chơi: kiểu, mặc định, khoảng cho phép, ba mức hình ảnh, kiểm dữ liệu, tự lưu
  keys.ts                 tên phím, gán phím, báo trùng, đổi chỗ
src/save/
  save.ts                 định dạng bản lưu, phiên bản, chuyển đổi, làm sạch, ô lưu trong trình duyệt
  session.ts              chụp hành trình thành bản lưu và áp ngược lại
src/growth/Growth.ts      kinh nghiệm, đồng, vũ khí, ô kỹ năng → một `HeroSpec` mới cho từng người
src/lab/                  phòng thử nghiệm: vùng riêng cách làng 400 m và bảng điều khiển
src/adventure/
  Progress.ts             những việc đã làm: rương, câu đố, cờ nhiệm vụ. Mọi thứ khác suy ra từ đây
  Adventure.ts            ghép luật rương và câu đố, lời nhắc phím E, phần thưởng. Phát sự kiện qua `drain()`
  Pinwheels, Lamps, MistBridge   luật từng câu đố
  Quest.ts                bước hiện tại, đích của dấu chỉ, lời thoại: tất cả suy ra từ Progress
  Gate.ts, folk.ts        cổng đền và cầu đá trồi lên; model hai dân làng
  layout.ts               chỗ đặt dùng chung cho luật, hình và va chạm
  props.ts, AdventureView.ts   phần đứng yên gộp vào khối làng; phần động là một SkinnedMesh, cộng ván cầu sương
  Fields.ts, FieldsView.ts     luật và hình ở ruộng: tay quay, ba câu đố nước, đập, đàn vịt, rương, cầu dây
  wildlife.ts                  cò trắng, chuồn chuồn ở ruộng; xương nằm chung mesh với FieldsView
  Journey.ts                   nhiệm vụ chính nối hai vùng: bước, đích, lời thoại, đều suy ra từ Progress
src/water/                Water: mực nước ba hồ dâng hạ từ từ; Raft: bè tre trên một cung cố định. Không đụng hình
src/audio/mixer.ts        kênh nhạc, hiệu ứng → âm lượng tổng. Chưa có nguồn âm nào nối vào
src/core/                 stage (renderer, vòng lặp), input, held (phím đang giữ), models (GLB → instanced), random, slices (việc nặng chia lát bằng hàm sinh)
src/player/
  PlayerController.ts     trạng thái ground / air / climb / glide, hồi sinh. Không đụng DOM hay hình ảnh
                          Một cửa cho chiến đấu: `drive` (vận tốc và hướng do đòn, né, bị hất áp vào)
  Stamina.ts              thể lực và kiệt sức
  HeroRig.ts              khung xương chung, tóc, da mặt, diều; gộp mảnh thành một SkinnedMesh + một lớp viền
  Lam, Nhien, Moc, Thach, Vy, DaModel.ts   các mảnh và vũ khí của từng người; face.ts: mắt, mặt dùng chung
  flask.ts                bầu nước cầm tay lúc uống bình máu
  HeroAnimator.ts         tư thế theo trạng thái, hòa bằng code, chồng tư thế đòn
  attackPoses.ts          tư thế vung và chạm của từng đòn, từng người
src/combat/
  Combat.ts               ghép luật: đòn, vùng phép, đạn, phản ứng, khựng, gục, trạm. Phát sự kiện qua `drain()`
  Fighter.ts, Party.ts    trạng thái đòn, nhớ phím, thế giữ nút (thủ, ngắm); `roster` là cả sáu người, `members` là ba người trong đội
  Hits, Elements, Targeting.ts   vùng trúng; dấu và bảng phản ứng; khóa mục tiêu và tự xoay
  Target.ts               thứ đánh được: Enemy và Boss cùng theo, Combat và Targeting chỉ biết tới chừng này
  Arrows.ts, ClayWall.ts  tên của người chơi; bức tường của Thạch (khối va chạm thật)
  CombatVfx.ts, vfxPools.ts      hiệu ứng từ các nhóm instanced dựng sẵn (vệt chém, hạt, hình trên đất, gờ sóng chuông)
  reactionVfx, HeroVfx, solidFx.ts   hiệu ứng từng phản ứng; của Thạch, Vy, Dạ; khối gốm và tia sáng instanced
src/enemies/
  Enemy.ts, Camp.ts       một con địch; trại: sinh, lượt đánh, đặt lại, ngủ khi người chơi ở xa
  Boss.ts                 pho tượng: đi, chọn đòn, giáp, choáng, hai giai đoạn
  Duel.ts                 trận trùm: sóng chuông, địch gọi ra, bắt đầu, đặt lại, kết thúc
  Fight.ts                phần chung của mọi trận trùm; `combat.fight` là trận đang diễn ra, `combat.duel` ở làng, `combat.bull` ở đầm
  Bull.ts, BullDuel.ts    trâu: đi, húc, dậm, giai đoạn; trận: cột đá, sóng bùn, bùn ngập, hai cửa nước
  BullModel.ts, BullView.ts, mire.ts   trâu, cột, cửa nước chung một SkinnedMesh; mặt bùn trong đầm
  BossModel.ts, BossView.ts   một SkinnedMesh; vỏ gốm và vết nứt là xương riêng, thu nhỏ để ẩn
  FoeModel.ts, CampView.ts  cả trại là một SkinnedMesh; tư thế và độ rực theo trạng thái
src/camera/FollowCamera.ts  camera sau lưng, tránh vật cản, qua vai khi ngắm, trượt theo khi dịch chuyển
src/world/
  Village.ts              dựng cả làng: hình ảnh + va chạm + điểm xuất phát. Chạy được trong Node
  Collision.ts            mỗi vùng một `CollisionLayer`, mỗi lớp ba loại cây: solid (chặn người), climb (leo được), sight (che camera)
  capsuleHit.ts           viên nang với tam giác theo điểm gần nhất
  Batch.ts                gom khối tĩnh thành vài mesh theo ô, kèm viền và va chạm cùng hình dạng
  toon.ts                 vật liệu tô bóng, patch() để cộng dồn đoạn sửa shader, mờ dần, lay theo gió
  Outline.ts, Fade.ts     viền bằng lớp vỏ lật mặt; độ mờ từng tán cây, từng đèn
  Ground.ts               màu đất, mép đường vẽ trong shader từ trường khoảng cách
  Grass.ts                cỏ theo ô (InstancedMesh, thưa dần theo khoảng cách), hoa, sỏi
  Trees.ts, Vegetation.ts ba dáng cây tán lá; chọn chỗ trồng, tre
  Signs.ts                biển gỗ. Chữ cần canvas nên main.ts gọi riêng, test không dựng
  Temple.ts               đảo đền và khung cổng; cánh cổng, ấn sáng, cầu đá nằm ở AdventureView
  Place.ts, Shadows.ts    chỉ vẽ thứ ở gần (`drawNear`, `drawNearPieces`, `hideFar`); chỉ đổ bóng cây trong vùng bóng (`castNear`)
  Island, Cliff, StiltHouse, Bridge, Lanterns, WindColumn, Kites, Sky, Place
  regions/Regions.ts      tải, gỡ vùng theo khoảng cách; release.ts trả bộ nhớ GPU; village.ts là vùng `lang` và bóng dáng nhìn từ xa
  regions/terraces.ts     vùng `ruong-bac-thang`: hình chi tiết và hình nhìn xa
  terraces/               shape (từ một điểm ra tầng, độ cao, hồ; không có hình), terrain, buildings, rice, water, ropeBridge, waterProps, questProps, strawDoll
                          bank (vách đất vẽ trong shader), bankDecor (đá, rễ, dây leo, cỏ rủ), tones (màu lúa theo tầng), trails (lối mòn trên bờ ruộng), Wakes (gợn sóng khi lội)
  noise.ts                ảnh nhiễu dùng chung cho nước, vách
  areas.ts                điểm này thuộc khu có tên nào, cho bản đồ
src/ui/                   Hud (thanh thể lực, màn mờ, FPS, lời nhắc khóa chuột), BossBar (máu và giáp trùm), QuestHud (mục tiêu, dấu chỉ hướng, lời nhắc Tương tác, hội thoại), marker (chỗ đặt dấu chỉ), CombatHud (máu, chân dung, hồi chiêu, số sát thương, nút cảm ứng), portraits, StartCard (bắt đầu, tạm dừng), SettingsMenu (bảng Cài đặt), TeamMenu (Đội hình, Nâng cấp), WorldMap, mapDrawing (bản đồ phím M), dom (`make`, `cached`), style.css
tests/                    helpers = khu thử bằng khối, villageHelpers = bản đồ thật, combatHelpers = sàn đấu thử, adventureHelpers = bản đồ thật kèm rương và câu đố (`fieldQuest` là ruộng), bot = người chơi máy chung cho mọi trận trùm, run.mjs = cách `npm test` gọi Vitest
```

## Thứ tự mỗi khung hình

1. `onStep`, đúng 1/60 giây, có thể 0 hoặc nhiều lần: `input.update` → `combat.step(dt, input, camera.angle)`: đổi người, khóa → đòn của Fighter → `player.step` → tính trúng → vùng phép, cháy → địch → đạn. Đang khựng hình thì bỏ qua hết, chỉ gọi `settle()`. Sau cùng là `adventure.step`.
2. `onFrame`, một lần: vị trí nhân vật nội suy theo `alpha` → sự kiện chiến đấu cho hiệu ứng và HUD → animator → camera → trại địch, hiệu ứng → `updateViewInfo` (Lam trong khung nhìn, cỡ điểm ảnh) → làng, trời → vùng bóng → HUD.
3. Vẽ.

## Quy ước

- Đơn vị mét, giây, radian. x đông, z nam, y lên. Góc 0 nhìn về +z; model nhìn về +z.
- Luật chơi chỉ nằm trong `onStep`. Hình ảnh đọc `renderPosition(alpha)`, không đọc `position`, nếu không màn hình 144 Hz sẽ giật.
- Chỉ số cân bằng và bố cục bản đồ nằm trong `src/data`. Tỷ lệ trang trí nhỏ (nan cửa, cúc áo) để tại chỗ dựng.
- Cài đặt của người chơi chỉ nằm trong `settings`: đọc `settings.value` mỗi khung, hoặc `settings.watch` khi cần làm gì đó lúc đổi. Không chép ra chỗ khác, không tự gọi localStorage. Thêm mục mới: kiểu + mặc định + `RANGES` trong `settings.ts`, một dòng trong `SettingsMenu.ts`, chữ trong `SETTINGS_TEXT`.
- Bản lưu: đổi cấu trúc thì tăng `SAVE_VERSION`, thêm một hàm vào `MIGRATIONS`, thêm file mẫu mới vào `tests/saves`. Không sửa hàm cũ và file mẫu cũ. Ghi bằng id chữ; id đã phát hành thì không đổi.
- Lưu chỉ gọi từ `main.ts` khi có sự kiện (ghé trạm, mở rương...). Luật chơi không tự ghi localStorage.
- `facing` lúc chơi cộng dồn qua từng vòng xoay (tới hàng chục radian): ghi ra ngoài thì gói lại bằng `angleDelta(0, góc)`. Đặt người chơi vào chỗ đã lưu thì tính độ cao từ mặt đất dò được, không cộng thêm vào số đã lưu.
- Bản lưu chỉ áp vào thế giới khi bấm Chơi tiếp, nên Chơi mới không phải dọn gì.
- Chỉnh trong lúc tạm dừng phải thấy ngay, nên camera và hình ảnh vẫn chạy khi dừng; chỉ `onStep` ngừng. Giá trị cần cho shader đi qua uniform trong `viewInfo`, không ghi cứng vào GLSL.
- Chuyển động chuột và vuốt là quãng đường, không nhân với `dt`. Chỉ cần gạt tay cầm và phần đuổi theo của độ mượt mới nhân.
- Phím đang giữ nhớ theo từng nguồn (`Held`: mã phím, nút chuột, nút màn hình), vì một hành động có hai phím. Nhả một phím không được buông hành động khi phím kia còn giữ.
- Dòng thông báo giữa màn hình: tin cần thấy ngay dùng `say`, tin chờ được (lên cấp) dùng `sayNext`, nếu không nó đè mất dòng vừa hiện.
- Phím đọc qua `settings.value.controls.keys`; `DEFAULT_KEYS` chỉ là mặc định. Thêm hành động mới thì thêm vào `ACTIONS`, `DEFAULT_KEYS`, `SETTINGS_TEXT.actions`.
- Ô nhập nào cũng phải có `id`; `<label for>` chỉ dùng cho dòng có ô nhập, hàng nút chọn dùng `<span>`. Kiểm cả tab Issues của DevTools, không chỉ Console.
- Khối va chạm phải kín, có bề dày, mặt trước quay ra ngoài. Không dùng mặt phẳng mỏng làm sàn.
- Vật mảnh (cột, thân cây, lan can) thêm với `camera: false` để camera không nhảy khi lướt qua.
- Chỉ vách đá có `climbable: true`.
- Khối tĩnh có màu đi qua `Batch`; vật lặp lại dùng `InstancedMesh`. Trần: 100 lệnh vẽ, 450.000 tam giác, 9 ms GPU trên Intel UHD ở 1920×889 (đang ở 95, khoảng 449.000 và 5–8 ms, có lượt gần 10 khi máy nóng. Góc nặng nhất ở làng là đỉnh vách nhìn về làng, ở ruộng là bãi guồng và Đầm Trâu Ngủ lúc giai đoạn 2, có lúc 99 lệnh vẽ và 449.771 tam giác: hết chỗ, thêm gì thì phải bớt chỗ khác). Model nhân vật không quá 16.500 tam giác. Mây và đảo xa chỉ gửi đám trong khung nhìn; sỏi, hoa, rương, dân làng chỉ gửi món ở gần; cây chỉ đổ bóng khi nằm trong vùng bóng; mesh đứng yên có `userData.reach` thì `hideFar` ẩn khi ở xa (vẽ 0 đỉnh vẫn tốn một lệnh vẽ nên phải ẩn). Đo so sánh thì đóng gói hai bản và đo luân phiên trong một trình duyệt, số đo từng lần lệch tới 20% khi máy bận nên cần ít nhất 8 lượt, đảo thứ tự.
- `toonSteps` phải bắt đầu bằng hai số 0, nếu không mặt khuất nắng lộ sọc bóng.
- Sửa shader của vật liệu có sẵn thì dùng `patch()`, không gán thẳng `onBeforeCompile`, nếu không đoạn sửa trước bị mất.
- Vật có thể che Lam phải dùng vật liệu `fadeable`; tán cây, đèn đăng ký thêm vào `Fader`. Mờ bằng lưới chấm nên vật vẫn là vật đục.
- Công thức có cả bản TypeScript và GLSL phải sửa cùng lúc: `edgeWobble` (Ground.ts), mật độ cỏ (Grass.ts, gồm cả hai số `grass` và `view` từ Cài đặt).
- Biển nằm trong `SIGNS`; đinh và trang trí không để gần chữ, dễ nhầm thành dấu tiếng Việt.
- Model ngoài: chỉ CC0, ghi vào `CREDITS.md` và `public/models/models.json`.
- Khối phải bật tắt lúc chơi (cầu sương, cổng) dùng `CollisionWorld.addToggle`; ít tam giác thôi vì xét thẳng, không qua cây.
- Phần thưởng rương tính lại từ `Progress` mỗi lần (`applyRewards`), không cộng dồn vào đâu khác.
- Rương mới: một dòng trong `CHESTS`; độ cao `y` chỉ ghi khi nằm trên sàn, vách. Test canh chỗ đứng trước rương và khoảng cách tới cây.
- Mục tiêu, dấu chỉ và lời thoại suy ra từ `Progress` (`questStep`), không lưu bước nhiệm vụ riêng. Bước mới: thêm vào `StepId`, `STEP_TEXT`, `questStep`, `questTarget`.
- Đang hội thoại thì `combat.step` nhận phím trống, nên người chơi đứng yên mà thế giới vẫn chạy.
- Dấu chỉ không được đè cụm nút cảm ứng: lề tính theo `buttonSize` trong `QuestHud`.
- Không thêm vùng cấm vào `open()` trong `Village.ts`: mọi cây sẽ đổi chỗ. Đặt đồ mới vào chỗ đang trống.
- Nút chuột là mã phím (`Mouse0`, `Mouse1`, `Mouse2`), chỉ tính khi chuột đang khóa. Đánh có phím phụ J để chơi được khi không khóa chuột.
- Luật chiến đấu không gọi thẳng hình ảnh hay HUD: đẩy `CombatEvent`, `main.ts` chia cho `CombatVfx` và `CombatHud`.
- Khi `drive` trống, `PlayerController` phải chạy y như bước 1; `tests/unchanged.test.ts` canh việc này.
- Mọi đòn của địch phải có báo hiệu trên đất và trên thân, chốt hướng trước khi đánh `lockAim` giây.
- Phản ứng mới: thêm một dòng vào bảng trong `data/combat.ts`, không viết nhánh riêng. Đòn mới: chỉ số trong `characters.ts`, tư thế trong `attackPoses.ts`.
- Mỗi mục tiêu giữ tối đa hai dấu không phản ứng với nhau. Lam có để lại dấu.
- Duyệt mọi nhân vật thì dùng `party.roster`; `party.members` chỉ là ba người đang trong đội. Đổi đội qua `combat.setTeam`, bị chặn khi `teamLock` khác null; người gục vẫn gục.
- Cấp, vũ khí, ô kỹ năng không có nhánh riêng trong `Combat`: `Growth` sửa bản sao `HeroSpec`. Cấp 1 phải trùng số gốc. Phần thưởng từ rương, câu đố, trùm suy ra từ `Progress`; bản lưu chỉ ghi phần kiếm từ địch.
- Giữ nút Đánh: người có `guard` thì thủ, có `aim` thì ngắm, còn lại là đòn nặng. `main.ts` đặt `combat.sight` sau khi camera cập nhật, nên mũi tên bay tới đúng chỗ tâm ngắm chỉ.
- Vùng mới: một `RegionSpec` với `raise()` là hàm sinh, `yield` đều tay để mỗi lát dưới vài mili giây. Vật liệu, ảnh dùng chung phải đánh dấu `shared`, nếu không gỡ vùng sẽ bỏ mất. Lượt `settings.watch` phải thôi nghe khi gỡ.
- Mọi thứ của phòng thử nghiệm nằm sau `import.meta.env.DEV`. Đóng gói xong tìm `phong-thu` trong `dist/` phải không thấy.
- Câu đố cần nguyên tố của ai thì ghi vào `PUZZLE_NEEDS`, để lời nhắc đổi đội hiện ra.
- Trùm: `armor` là phần sát thương lọt qua, 0 là lúc này không đánh được. Máu dừng đúng ở nửa để không nhảy cóc giai đoạn 2. `crack` trong bảng phản ứng là số vết nứt: Nổ Hơi, Rạn Vỡ 1, phản ứng khác 0,25; đòn nặng `COMBAT.heavyCrack` 0,25, mỗi cú vung chỉ tính một lần, tên của Vy phải kéo căng hết. Đủ 3 thì choáng `stun` giây, vết cuối do nứt dần thì `worn` giây. Vết nứt trên thân và ô giáp trên thanh đều chia bốn.
- Cấp địch cố định: trại có `CampSpec.level`, nằm trong khoảng của vùng (`ZONES`), chỉ số lấy qua `foeAt(loại, cấp)`. Không cho địch mạnh theo cấp người chơi. Cấp 1 đúng số gốc trong `FOES`. Riêng số của trùm trong `data/boss.ts` đã là số ở đúng cấp của nó (`BOSS.level`), không nhân thêm; trùm đứng ở cấp cao nhất của vùng.
- Kinh nghiệm một vùng: nhiệm vụ chính cộng nửa việc phụ phải đủ cấp đánh trùm, `tests/zones.test.ts` canh. Trùm ở đúng cấp vùng phải mất khoảng 90–130 giây.
- Mọi trùm phải hạ được bằng bất kỳ đội ba người nào. Mốc của người chơi máy: không đội nào thắng dưới 40% ở cấp 1.
- Bình máu: `combat.flasks` là số bình, uống là hành động `drink` của Fighter, chỉ trừ bình khi uống xong. Đang trận trùm thì trạm không cho đầy bình và `main.ts` không lưu lúc uống, nên tải lại giữa trận là về trước trận, số bình như lúc đó. Gục cả đội thì `rest()` cho đầy.
- Sóng chuông gọi `hurt(..., sure = true)`: đang né vẫn trúng, chỉ độ cao bàn chân mới tránh được. Đừng cho đòn khác dùng cờ này.
- Địch trùm gọi ra nằm trong `GUARDS` (`data/boss.ts`), là một `Camp` có `onCall`: nằm im tới khi `summon`, `reset` thì biến mất.
- Trận trùm chỉ đặt lại khi người chơi ra khỏi sân (`DUEL.leave`) và cả khỏi tầm với của trùm (`DUEL.clear`) quá `wait` giây; vừa trúng đòn thì `pushed` giây sau mới tính. Bị đánh văng không phải là bỏ chạy.
- Combat chỉ có trận trùm khi nhận `boss: true`; test cũ không bật nên chạy như trước. Hạ trùm đi qua `onBossDown` → `Adventure.bossDown` → `Progress`, rồi `main.ts` lưu.
- `tests/boss.test.ts` có người chơi máy đo độ khó. Đổi chỉ số trùm thì chạy `BOT=1 npm test -- boss --silent=false` để xem thời gian trận, máu mất, số lần choáng. Bảng 20 đội: `SEEDS=<số trận>`, `TEAMS=<một phần tên>` hoặc đúng thứ tự như `vy+lam+nhien`, `LEVEL`, `WEAPON` (cấp và vũ khí của đội), `BOSS_AT` (đưa trùm lên cấp khác), `PART=1/6` (chia cho sáu tiến trình chạy cùng lúc). Người chơi máy đánh nửa số cú là đòn nặng và biết uống bình. Thứ tự trong đội có ảnh hưởng.
- Vùng có hai mức hình (`DETAIL`): xa thì ẩn hình chi tiết và hiện khối nhìn xa. Món riêng của một vùng mà vẽ ngoài vùng thì hỏi `regions.detailed(id)`. Viền của khối tĩnh tắt khi xa hơn `OUTLINE.reach`.
- Chỗ đặt ở ruộng ghi bằng `angle`, `out` tính từ `SUMMIT`, đổi ra tọa độ bằng `spot()`; độ cao lấy từ `terraceGround`, không ghi tay.
- Nước: mức đã chọn nằm ở `Progress.water` (được lưu), mặt nước đang ở đâu nằm ở `Water.levels`. Mở bản lưu thì gọi `settle()` trước khi đặt người chơi vào chỗ.
- Không được kẹt vì nước: tay quay luôn ở bờ khô, lòng hồ dốc thoải. `tests/water.test.ts` đi thử đủ 8 tổ hợp mực nước; thêm hồ, đồ vật gần hồ thì phải chạy lại.
- Màu lúa chỉ lấy từ `fieldTint` (tones.ts): càng cao càng vàng. Bản đồ phím M dùng chung hàm này.
- `trailDistance`, `dirtEdge` (lối mòn trên bờ ruộng) chỉ để tô đất và chừa cỏ. Luật chơi và chỗ trồng cây vẫn dùng `roadDistance`, đừng thay.
- Vách ruộng tính nắng mượt theo góc (`bank.ts`), không dùng nấc sáng tối của `toon`: vách cong nên nấc tạo thành một mảng tối cắt ngang ngay sau thác.
- Mặt nước là một mesh trong suốt, `kind` chọn loại: 0 ruộng, 1–3 hồ, 4 thác, 5 bọt, 6 hơi nước. Thác, bọt, hơi nước tan khi sát camera hoặc nằm giữa camera và người chơi.
- Hiệu ứng cảnh tốn máy (lấp lánh, hơi nước, chuồn chuồn, bớt hạt nước) tắt theo `graphics.scenery`, shader đọc `viewInfo.scenery`. Mức Thấp để tắt.
- Mọi ô giao diện cách mép bằng `--safe-left/right/top/bottom` trong style.css (20px cộng tai thỏ), không ghi số riêng. Thanh nào cũng vơi từ phải sang trái (`transform-origin: left`).
- Mũi tên chỉ hướng tránh các ô giao diện bằng `clearOf` (marker.ts). Thêm ô cố định mới trên màn hình thì thêm lớp của nó vào `measure` trong `QuestHud.ts`.
- Bè đã cập bệ thì mắc vào đó, không đẩy ra được nữa.
- Vòng ngoài chỉ biết tới `combat.fight` và giao diện `Fight`, không hỏi riêng từng trùm. `player.pace` là phần tốc độ còn lại trong bùn, lấy từ `combat.bull.pace`; né và lao theo đòn không bị chậm.
- Sân trùm có vòng chắn thì khai `fence`: Nét Mực của Dạ dừng trong vòng đó. Thiếu nó, một chiêu bấm lúc trâu ở mép làm mất cả trận.
- Trâu đứng ngoài `BULL_DUEL.roam` mà người chơi ở giữa nó và vòng đá thì phải lùi vào, nếu không thân nó ép người chơi kẹt lơ lửng vào cửa nước.
- Trâu, cột đá, cửa nước che người chơi thì tan bằng lưới chấm (`veiled` trong `BullModel.ts`, `seen` theo từng món), vì chung một mesh nên không dùng `Fader` được.
- Người chưa gặp (`party` khóa Thạch tới khi có cờ `thachJoined`) không xếp vào đội được. Bản lưu trước phiên bản 4 luôn có Thạch.
- Dịch chuyển, chơi tiếp ở vùng chưa tải: màn mờ phải nói đang tới đâu (`hud.heading`), nếu không người chơi thấy màn trắng vài giây.
- Địch mới: thêm vào `FOES`, hàm dựng trong `FoeModel.ts`, tư thế trong `CampView.ts`. Mỗi con không quá 1.200 tam giác, vì viền và bóng nhân lên ba.
- Bản dev có `window.game` (`stage`, `player`, `camera`, `world`, `regions`, `travel`, `settings`, `combat`, `adventure`, `progress`, `growth`, `save`, `vfx`, `cast`, `camps`, `THREE`...) để thử nghiệm; bản build không có.

## Bẫy đã gặp

- `Octree.triangleCapsuleIntersect` của Three.js trả về cạnh đầu tiên chạm phải, không phải gần nhất: gờ 5 cm thành tường. Dùng `capsuleHit.ts`.
- Bám đất phải hạ từng nấc nhỏ; hạ một lần thì lún vào mép bậc rồi bị đẩy ngang.
- Tia dò camera phải song song; chụm về đầu Lam thì góc khung hình cắt vào tường khi đứng sát.
- Hồi sinh phải quay mặt vào trong đảo, nếu không người chơi còn giữ phím sẽ rơi lặp lại.
- Gọi thẳng `npx vitest` khi thư mục mở bằng `c:\` chữ thường thì mọi test hỏng với lỗi `reading 'config'`. Dùng `npm test`.
- Cây trồng theo điểm đất thấp nhất quanh gốc trừ `sink` (`VEGETATION`). Đáy model dừa vát 0,3 m, chôn nông là trông như đặt trên cỏ.
- Khối nhiều cạnh có pháp tuyến tách ở góc nên viền phồng theo pháp tuyến sẽ rách. Dùng hướng `hull` do `addHull` tính.
- Vật liệu hai mặt lật pháp tuyến ở mặt sau, lá và cỏ lốm đốm đen. Dùng `evenLeaves`.
- Viền phải tan trước vật (`lineEarly`), nếu không mặt trong sẫm của nó lọt qua lưới mờ.
- Trên màn hình 144 Hz, so FPS hai bản phải cùng trạng thái (đều đang chạy, đều không tạm dừng) và chờ 5 giây sau khi tải. Thời gian GPU đo bằng `EXT_disjoint_timer_query_webgl2` đáng tin hơn FPS.
- Khi chuột đang khóa, trình duyệt nuốt phím Esc: menu phải mở theo `pointerlockchange`. Ngay sau Esc, Chrome từ chối khóa lại khoảng 1,3 giây nên `lock()` thử lại tới 2 giây, rồi mới hiện lời nhắc.
- Bỏ chuyển động chuột trong 60 ms đầu sau khi khóa, nếu không camera giật khi bấm Tiếp tục.
- Trình duyệt do công cụ mở có cửa sổ thì không khóa được chuột (`WrongDocumentError`); Chrome ngầm (`headless`) thì được. Phím Esc giả lập không làm nhả chuột, phải gọi `document.exitPointerLock()`.
- Đổi cỡ tranh bóng phải `dispose` tranh cũ và đặt `shadow.map = null`, đồng thời tính lại bước làm tròn trong `focus`.
- Cửa sổ trình duyệt tự động bị che hoặc thu nhỏ chỉ chạy 1 khung/giây: số FPS đo lúc đó vô nghĩa. Chrome ngầm với `--use-angle=d3d11 --enable-gpu` đo ổn định.
- Lật khối bằng `scale(-1, 1, 1)` không lật pháp tuyến: viền của lớp trong trùm kín lớp ngoài (nón của Mộc từng đen sì). Làm khối kín thay vì hai lớp.
- Trình duyệt có thể mất rồi phục hồi WebGL giữa chừng. Thứ gì chỉ vẽ một lần (chân dung) phải vẽ lại khi có `webglcontextrestored`.
- Tranh vẽ vào bộ nhớ (tranh bóng) phải `dispose` ngay lúc `webglcontextlost`; để tới sau khi phục hồi mới bỏ thì trình duyệt báo `delete: object does not belong to this context`.
- Vật ẩn không được `compileAsync` biên dịch: phải bật hết lên, vẽ một lần rồi ẩn lại, nếu không cú đánh đầu bị khựng.
- Khựng hình phải gọi `settle()`, nếu không nội suy giật lùi giữa hai vị trí cũ.
- Khối tự dựng theo index (lọn tóc) phải đúng chiều mặt: ngược chiều thì viền trùm kín, nhìn thành màu đen.
- Thẻ (`.card`) ẩn bằng `visibility` có chuyển tiếp thì lúc mở ra chưa nhận được tiêu điểm bàn phím: chỉ làm trễ `visibility` ở chiều đóng.
- Laptop nóng thì CPU tụt còn khoảng 40% xung, FPS cả hai bản giảm 30–40%. Trước khi đo, xem `Get-Counter '\Processor Information(_Total)\% Processor Performance'`, và chỉ so các lượt đo sát nhau.
- Khung hình tự hạ độ phân giải khi máy chậm (`relief` trong `stage.ts`): lúc đo phải ghi cả bề ngang canvas, khác 1920 thì bỏ lượt đo.

- Test hết giờ chờ thường là do máy bận chứ không phải test sai: đóng trang game đang chạy rồi thử lại. Khoảng mười file test dựng cả làng, nên `maxWorkers` để 50%: tổng thời gian như cũ mà từng test nhanh hơn khoảng 40%.
- Hàm chạy cho từng điểm ảnh, từng tam giác lúc dựng làng (`dirtDistance`, `share` trong Collision.ts) không dùng `Math.hypot`: chậm hơn khai căn thường nhiều lần. Sửa chúng thì so lại hình và cây va chạm trước, sau: phải giống hệt.
- Các trận của người chơi máy dùng chung một bản đồ: hết trận phải dọn khối bật tắt (tường gốm), nếu không nó chắn mọi trận sau.
- Đo cân bằng mà có trận thua lạ (trùm còn đầy máu, hoặc hết giờ) thì đừng kết luận là khó: xem số lần đặt lại và chỗ đứng cuối trận. Cả 32 trận thua trâu đều là lỗi luật kiểu này.

## Tiến độ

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

Còn nợ từ bước 1:
- Cảm ứng mới thử bằng giả lập, chưa thử trên điện thoại thật.
- Khóa chuột đã thử trong Chrome ngầm, chưa thử bằng tay với phím Esc thật.
- Kéo Tầm nhìn xa và FOV lên cao nhất có thể vượt trần tam giác; đó là lựa chọn của người chơi, mức Cao vẫn trong trần.
- (Số cũ, trước bước 2) Khung hình trên Intel UHD, 1920×889, màn hình 144 Hz: trung bình 70–78 FPS ở 4 góc đo (bản trước khi nâng hình: 82–87), GPU 6,7–8,3 ms. Còn 11–23% khung chậm hơn 60 FPS (bản trước: 6–11%). Phần tốn nhất: vẽ bóng, cỏ, cây. Để bước 5.

Còn nợ từ bước 2:
- Chưa có âm thanh đòn đánh (bước 5).
- Đo xen kẽ hai bản trong cùng trình duyệt: GPU tăng 0,1–0,3 ms so với bước 1 ở 4 góc cũ (cao nhất 7,3), giữa trại lúc đang đánh 5,4 ms; 88–109 FPS.
- Chưa đánh trên không, khi leo hoặc lượn.
- Trại đặt lại (con đã chết cũng sống lại) khi về trạm, gục cả đội, hoặc bỏ chạy quá 45 m giữa trận. Dọn sạch rồi thì để yên. Bản lưu không ghi trại: mở lại game thì trại sống lại.

Còn nợ từ bước 3:
- Trận trùm ở 1920×889 (Intel UHD), giai đoạn 2 đủ địch, sóng đôi, đang ra đòn: 57–95 lệnh vẽ, 178.000–295.000 tam giác, 5,8–6,6 ms GPU, 85–93 FPS. Góc sát trần nhất là góc tây sân đền nhìn về làng (95 lệnh vẽ).
- Đo luân phiên với bản cuối bước 2 ở 3 góc: GPU 6,4–7,3 ms so với 6,6–7,4, 81–91 FPS so với 78–93, khung chậm hơn 60 FPS 0–4,9% so với 0–5,8%. Không chậm đi.

Còn nợ từ bước 4A:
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

Còn nợ từ bước 4B, Ruộng Bậc Thang:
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

Còn nợ từ đợt chỉnh hình Ruộng Bậc Thang:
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
