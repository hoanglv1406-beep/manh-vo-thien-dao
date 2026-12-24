// Windows: khi thư mục mở bằng "c:" chữ thường, Vitest bị nạp hai lần và mọi test hỏng.
// Đưa đường dẫn về đúng chữ trên đĩa rồi mới gọi Vitest.
import { spawnSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { join } from "node:path";

const root = realpathSync.native(process.cwd());
const { status } = spawnSync(process.execPath, [join(root, "node_modules/vitest/vitest.mjs"), "run", ...process.argv.slice(2)], { cwd: root, stdio: "inherit" });
process.exit(status ?? 1);
