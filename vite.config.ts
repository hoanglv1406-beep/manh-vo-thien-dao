import { defineConfig } from "vitest/config";

export default defineConfig({
  // Đường dẫn tương đối để đưa lên thư mục con nào cũng chạy.
  base: "./",
  build: { target: "es2022", chunkSizeWarningLimit: 1100 },
  // Khoảng mười file test dựng cả làng. Mặc định Vitest chạy gần đủ số luồng CPU: tổng thời gian không ngắn hơn mà từng test chậm gấp đôi, dễ quá giờ chờ khi máy bận.
  test: { include: ["tests/**/*.test.ts"], environment: "node", maxWorkers: "50%" },
});
