# Nguồn tài nguyên

## Model 3D (CC0 1.0, miền công cộng)

| File trong `public/models/` | Tên gốc | Tác giả | Nguồn |
| --- | --- | --- | --- |
| `low-poly-game-oak-tree.glb` | Low-Poly Game Oak Tree | Kenney | https://mint.gg/free-3d-models/low-poly-game-oak-tree |
| `low-poly-curved-palm-tree.glb` | Low-Poly Curved Palm Tree | Kenney | https://mint.gg/free-3d-models/low-poly-curved-palm-tree |
| `low-poly-tall-palm-tree.glb` | Low-Poly Tall Palm Tree | Kenney | https://mint.gg/free-3d-models/low-poly-tall-palm-tree |
| `wooden-signpost.glb` | Wooden Directional Signpost | Kenney | https://mint.gg/free-3d-models/wooden-signpost |

Màu lá và vỏ cây được đổi trong code (`src/data/world.ts`). Giấy phép: https://creativecommons.org/publicdomain/zero/1.0/

## Tự làm trong dự án

Lam, diều, nhà sàn, cầu, vách đá, đảo, đèn lồng, tre, cỏ, mây, cột gió: dựng bằng code, không lấy từ nguồn ngoài.

## Thư viện (MIT)

- Three.js: https://threejs.org
- Chỉ dùng khi phát triển: Vite, Vitest. TypeScript theo Apache-2.0.

`src/core/stage.ts`, `src/core/input.ts` và khung của `PlayerController.ts` phát triển từ bộ khởi đầu của skill `threejs-game` (mint-threejs).
