import type { ZoneContent } from "./spec";
import { TERRACE_ZONE } from "./terraces";
import { VILLAGE_ZONE } from "./village";

export type * from "./spec";
export { TERRACE_ZONE, VILLAGE_ZONE };

/** Nội dung mọi vùng, theo thứ tự nhiệm vụ chính. Vùng mới: viết một file như village.ts rồi thêm vào đây. */
export const CONTENT: readonly ZoneContent[] = [VILLAGE_ZONE, TERRACE_ZONE];
export const contentOf = (id: string) => CONTENT.find(content => content.id === id);
