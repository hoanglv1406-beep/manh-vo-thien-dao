/**
 * Việc nặng chia thành nhiều lát: hàm sinh dừng ở mỗi yield, nên làm được vài mili giây mỗi khung hình.
 * Làm liền một mạch hay chia lát đều ra đúng một kết quả.
 */
export type Slices<T> = Generator<void, T>;

/** Làm liền một mạch tới xong. */
export function finish<T>(slices: Slices<T>): T {
  for (;;) { const { done, value } = slices.next(); if (done) return value; }
}
