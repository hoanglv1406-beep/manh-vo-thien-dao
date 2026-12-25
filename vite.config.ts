import { defineConfig } from "vitest/config";

export default defineConfig({
  // Đường dẫn tương đối để đưa lên thư mục con nào cũng chạy.
  base: "./",
  build: { target: "es2022", chunkSizeWarningLimit: 1100 },
  test: { include: ["tests/**/*.test.ts"], environment: "node" },
});
