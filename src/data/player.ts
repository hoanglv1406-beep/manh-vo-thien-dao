/** Chỉ số di chuyển, chung cho cả ba nhân vật. Đơn vị: mét, giây, radian. */
export const PLAYER = {
  body: { height: 1.6, radius: 0.35 },

  move: {
    runSpeed: 6,
    /** Tốc độ bám theo hướng bấm: càng lớn càng dừng và quay nhanh. */
    groundGrip: 14,
    airGrip: 4,
    turnRate: 12,
    /** Quay về hướng đánh, hướng né. */
    driveTurnRate: 30,
    /** Mặt có pháp tuyến y lớn hơn số này là sàn, nhỏ hơn là tường (khoảng 50 độ). */
    walkableNormalY: 0.64,
    /** Khoảng dò xuống để bám đất khi đi xuống dốc, cầu thang. */
    snapDown: 0.35,
  },

  jump: {
    height: 1.6,
    gravity: 20,
    /** Nhả phím sớm thì trọng lực nhân lên, cú nhảy thấp hơn. */
    shortHopGravity: 2,
    coyoteTime: 0.1,
    bufferTime: 0.1,
    maxFallSpeed: 30,
  },

  climb: {
    speed: 2.2,
    /** Vách có |pháp tuyến y| nhỏ hơn số này mới bám được. */
    maxNormalY: 0.5,
    /** Bấm lệch khỏi vách quá mức này thì không bám. */
    minFacing: 0.5,
    reach: 0.3,
    chestHeight: 0.85,
    headHeight: 1.4,
    wallGap: 0.06,
    boostSpeed: 6,
    boostTime: 0.28,
    /** Thời gian không bám lại sau khi buông tay. */
    releaseCooldown: 0.45,
    releasePush: 2.2,
    mantleTime: 0.42,
    mantleForward: 0.55,
  },

  glide: {
    speed: 8,
    /** Không bấm hướng thì diều vẫn trôi nhẹ về phía trước. */
    driftSpeed: 2.5,
    sinkSpeed: 2,
    /** Trong cột gió mà không bấm hướng thì diều được hút nhẹ về tâm cột (1/giây). */
    windCentering: 1.6,
    grip: 2.2,
    liftGrip: 3.5,
    turnRate: 5,
    /** Giữ Space liên tục từ lúc nhảy: rơi quá chừng này mới mở diều. */
    holdDelay: 0.22,
    /** Khoảng trống tối thiểu dưới chân khi giữ liên tục, và khi bấm lại trên không. */
    holdClearance: 2.2,
    pressClearance: 0.9,
  },

  /** Bơi: không tốn thể lực, không chìm. */
  swim: {
    /** Nước ngập quá chừng này thì chân hổng khỏi đáy. */
    deep: 1.1,
    /** Lúc nổi, bàn chân ở dưới mặt nước chừng này: đầu và vai nhô lên. */
    float: 1.05,
    speed: 3.4,
    grip: 5,
    turnRate: 8,
    /** Nổi lên, chìm xuống tới mức cân bằng nhanh chừng nào. */
    lift: 6,
    liftMost: 2.6,
    liftGrip: 7,
  },

  stamina: {
    max: 100,
    regen: 25,
    regenDelay: 0.6,
    climbMove: 9,
    climbHang: 3,
    climbJump: 15,
    glide: 6,
    /** Cạn sạch thì phải hồi tới mức này mới leo, lượn lại được. */
    recoverAt: 20,
    /** Dưới tỷ lệ này thanh thể lực đổi màu. */
    lowRatio: 0.3,
  },

  respawn: {
    /** Chỗ đứng an toàn phải còn đất ở mọi phía trong khoảng này. */
    edgeDistance: 1.5,
    checkEvery: 0.25,
    /** Đứng yên một nhịp sau khi hồi sinh, để tay còn giữ phím không lao ra mép lần nữa. */
    holdTime: 0.45,
  },
} as const;
