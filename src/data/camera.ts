export const CAMERA = {
  fov: 55,
  /** Lượn thì mở góc nhìn để thấy tốc độ. */
  glideFov: 63,
  fovRate: 3,
  near: 0.1,
  far: 700,

  distance: 6.2,
  /** Màn hình dọc hẹp nên camera đứng xa hơn. */
  portraitScale: 1.4,
  eyeHeight: 1.3,
  startTilt: 0.28,
  minTilt: -0.55,
  maxTilt: 1.25,

  /** Khoảng đệm giữa camera và tường. */
  wallMargin: 0.25,
  /** Các tia dò ở góc nằm ngoài khung nhìn thêm chừng này. */
  cornerMargin: 0.06,
  minDistance: 0.2,
  /** Nới ra từ từ sau khi hết bị chắn. Thu vào thì ngay lập tức. */
  releaseRate: 3.5,
  /** Làm mềm chiều cao khi bước bậc, lên gờ. */
  heightRate: 14,
  maxHeightLag: 0.7,

  /** Lam mờ dần trong khoảng này. */
  fadeStart: 1.7,
  fadeEnd: 0.75,
} as const;
