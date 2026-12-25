import type * as THREE from "three";
import type { Target } from "../combat/Target";

/** Con trùm, phần mà HUD cần biết. */
export interface Chief extends Target {
  readonly spec: { name: string; hp: number; radius: number; height: number; cracks: number; second: { at: number } };
  readonly state: string;
  readonly time: number;
  readonly stunTime: number;
  readonly cracks: number;
  readonly active: boolean;
  /** Đứng chắn đường: người chơi phải nhường chỗ. */
  readonly solid: boolean;
}

export interface FightView<News> {
  player: THREE.Vector3;
  open: boolean;
  /** Trả về true nếu người chơi thật sự mất máu. sure: né không tránh được. from: đòn lan tới từ đâu, nếu không phải từ chỗ trùm đang đứng. */
  hurt(damage: number, x: number, z: number, sure: boolean, from?: THREE.Vector3): boolean;
  news(what: News): void;
}

/** Một trận trùm. Luật trạm, khóa mục tiêu, HUD và phần lưu chỉ biết tới chừng này. */
export interface Fight {
  readonly boss: Chief;
  /** Trạm hồi sinh nếu thua. */
  readonly station: string;
  readonly active: boolean;
  /** Vòng chắn quanh sân, nếu có: chiêu dịch chuyển không đưa người chơi ra ngoài vòng này giữa trận. */
  readonly fence?: { x: number; z: number; radius: number };
  /** Trùm về chỗ cũ, đầy máu. Đã hạ rồi thì không đánh lại. */
  reset(): void;
  /** Nạp bản lưu mà trùm đã bị hạ. */
  finish(): void;
  settle(): void;
}
