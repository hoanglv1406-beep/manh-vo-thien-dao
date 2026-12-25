import type * as THREE from "three";
import type { Element } from "../data/combat";
import type { Marks } from "./Elements";

export interface HitOptions { lift?: number; stagger?: boolean; stun?: number; /** Trùm không choáng, chỉ ngừng ra đòn mới chừng này giây. */ daze?: number; quiet?: boolean }

/** spread, hops: lửa còn lan được, xem ReactionSpec.burn. */
export interface Burn { left: number; damage: number; next: number; time: number; spread: number; hops: number }
/** Đang nhận thêm chừng này phần sát thương. */
export interface Weak { left: number; more: number; /** Ai đánh dấu, để vẽ cho đúng: vết nứt hay quầng đèn. */ by: Element }

/** Thứ đánh được: địch thường và trùm. Combat, khóa mục tiêu và HUD chỉ biết tới chừng này. */
export interface Target {
  readonly spec: { name: string; hp: number; radius: number; height: number };
  /** Cấp cố định, hiện trên thanh máu. */
  readonly level: number;
  /** Bàn chân. */
  readonly position: THREE.Vector3;
  readonly marks: Marks;
  readonly burn: Burn;
  readonly weak: Weak;
  hp: number;
  slow: number;
  /** Còn mù chừng này giây: không ra đòn mới, đòn đang vung không đuổi theo. */
  blind: number;
  readonly alive: boolean;
  /** Đang bị hất trên không. */
  readonly airborne: boolean;
  /** Phần sát thương lọt qua giáp. 0 là lúc này không đánh được. Không có thì coi như 1. */
  readonly armor?: number;
  /** Phần sát thương lọt qua khi đòn đẩy về hướng (x, z), ngoài giáp ở trên. (0, 0) là không có hướng. Không có thì coi như 1. */
  through?(x: number, z: number): number;
  /** Đang giả làm cảnh vật: không khóa, không tự nhắm vào được. */
  readonly hidden?: boolean;
  /** Đứng yên như tượng: người chơi phải nhường chỗ chứ không đẩy nó đi. */
  readonly heavy?: boolean;
  /** Trúng đòn. (x, z) là hướng đẩy, dài 1. Trả về true nếu vừa chết. */
  hit(damage: number, x: number, z: number, push: number, options?: HitOptions): boolean;
  /** Giáp nứt thêm chừng này vết: phản ứng nổ sát người, hoặc trúng đòn nặng. */
  crack?(count: number): boolean | void;
  nudge(x: number, z: number): void;
  renderPosition(alpha: number, target: THREE.Vector3): THREE.Vector3;
}
