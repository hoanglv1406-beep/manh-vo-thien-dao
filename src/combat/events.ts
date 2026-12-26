import type * as THREE from "three";
import type { Shape, Zone } from "../data/characters";
import type { Element, ReactionSpec } from "../data/combat";
import type { CombatAction } from "../data/controls";
import type { CampSpec } from "../data/enemies";
import type { Enemy } from "../enemies/Enemy";
import type { FightEvent, FightId } from "../enemies/fights";
import type { PlayerController, PlayerInput, WaterSource } from "../player/PlayerController";
import type { CollisionWorld } from "../world/Collision";
import type { ActionName } from "./Fighter";
import type { Target } from "./Target";

/** Mọi thứ Combat nhận vào và báo ra ngoài. */

export interface CombatInput extends PlayerInput {
  held(action: CombatAction): boolean;
  /** true đúng một lần cho mỗi lần bấm. */
  takePress(action: CombatAction): boolean;
}

export interface LiveZone { spec: Zone; at: THREE.Vector3; left: number; next: number; blinded: Set<Target> }

/** Việc vừa xảy ra, để hình ảnh và HUD đọc mỗi khung hình. */
export type CombatEvent =
  | { type: "action"; name: ActionName }
  | { type: "beat"; name: ActionName; beat: number; facing: number }
  /** dull: đòn vướng mai, chỉ lọt một phần. */
  | { type: "hit"; foe: Target; at: THREE.Vector3; damage: number; element: Element; heavy: boolean; quiet: boolean; dull?: boolean }
  /** Mai cua vừa vỡ. */
  | { type: "shell"; foe: Target; at: THREE.Vector3 }
  | { type: "reaction"; spec: ReactionSpec; at: THREE.Vector3 }
  /** Cháy Loang vừa lan từ con này sang con kia. */
  | { type: "spread"; from: THREE.Vector3; to: THREE.Vector3 }
  /** Tên rời dây cung; tên dừng lại; tên nổ sáng. */
  | { type: "loose"; at: THREE.Vector3; way: THREE.Vector3; power: number }
  | { type: "thud"; at: THREE.Vector3 }
  | { type: "flare"; at: THREE.Vector3; radius: number }
  /** Một nhát của Đêm Loang lên một con. */
  | { type: "cut"; at: THREE.Vector3; facing: number; beat: number }
  | { type: "blink"; from: THREE.Vector3; to: THREE.Vector3 }
  | { type: "blind"; foe: Target; at: THREE.Vector3 }
  /** Đỡ được một phần, hoặc đỡ đúng lúc nên không mất gì. */
  | { type: "blocked"; at: THREE.Vector3; facing: number; perfect: boolean }
  | { type: "wall"; what: "rise" | "sink" | "break" }
  | { type: "ward"; time: number }
  | { type: "slain"; foe: Target; at: THREE.Vector3 }
  | { type: "strike"; foe: Enemy }
  | { type: "burst"; at: THREE.Vector3 }
  | { type: "hurt"; at: THREE.Vector3; damage: number }
  | { type: "dodged"; at: THREE.Vector3 }
  | { type: "zone"; zone: LiveZone }
  | { type: "heal"; at: THREE.Vector3; amount: number }
  /** Bình máu: vừa uống xong, vừa được cấp đầy, hết bình, hoặc cả đội còn đầy máu nên không uống. */
  | { type: "flask"; what: "drunk" | "filled" | "empty" | "full" }
  | { type: "swap" }
  | { type: "down"; name: string }
  | { type: "wipe" }
  /** Vừa bước vào vùng của một trạm. */
  | { type: "station"; station: Station }
  /** Tin của trận trùm, loại sự kiện là id của trận. */
  | FightEvent
  | { type: "shake"; power: number };

/** Trạm đèn lồng: đứng gần thì hồi máu, gục thì về đây. */
export interface Station { id?: string; point: THREE.Vector3; facing: number }

export interface Blow { element: Element; shape: Shape; from: THREE.Vector3; facing: number }

export interface CombatOptions {
  world: CollisionWorld;
  player: PlayerController;
  ground: (x: number, z: number) => number;
  station: Station;
  /** Mọi trạm trên bản đồ. Trống thì chỉ có station. */
  stations?: readonly Station[];
  camps?: readonly CampSpec[];
  /** Mỗi nhịp đòn chạm tới, dù có trúng địch hay không. Dùng cho đồ vật phản ứng với đòn đánh. */
  onBlow?: (blow: Blow) => void;
  /** Hồ sâu, để địch không bước xuống. */
  water?: WaterSource;
  /** Có những trận trùm nào. */
  fights?: readonly FightId[];
  /** Vừa hạ một con địch thường. */
  onSlain?: (foe: Enemy) => void;
  /** Vừa thắng một trận trùm. */
  onFightWon?: (id: FightId) => void;
  /** Gục cả đội rồi hồi sinh xong ở trạm. */
  onRevive?: () => void;
}
