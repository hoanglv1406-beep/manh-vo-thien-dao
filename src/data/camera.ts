export const CAMERA = {
  fov: 55,
  /** Lượn thì mở góc nhìn thêm chừng này độ để thấy tốc độ. */
  glideWiden: 8,
  fovRate: 3,
  near: 0.1,
  far: 700,

  distance: 6.2,
  /** Cuộn chuột hoặc chỉnh khoảng cách thì camera lướt tới chỗ mới. */
  zoomRate: 12,
  /** Độ mượt 100% nghĩa là camera trễ sau chuột chừng này giây. */
  smoothTime: 0.2,
  /** Khóa mục tiêu: camera xoay theo nhanh chừng này. */
  lockRate: 5,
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
  /** Ngắm cung: camera lên sát vai phải, thu góc nhìn, xoay chậm lại. */
  aim: { side: 0.6, up: 0.18, distance: 2.6, narrow: -10, rate: 11, look: 0.6, tilt: 0.08 },
  /** Dịch chuyển: camera lướt theo nhanh chừng này thay vì nhảy tới. */
  catchRate: 11,

  /** Làm mềm chiều cao khi bước bậc, lên gờ. */
  heightRate: 14,
  maxHeightLag: 0.7,

  /** Rung: góc lệch lớn nhất (radian), tắt dần theo decay. Tiếp đất nhanh hơn landFrom m/s mới rung, tới landFull thì rung hết cỡ. */
  shake: { angle: 0.022, speed: 34, decay: 2.4, landFrom: 10, landFull: 24 },

  /** Lam mờ dần trong khoảng này. */
  fadeStart: 1.7,
  fadeEnd: 0.75,
} as const;
