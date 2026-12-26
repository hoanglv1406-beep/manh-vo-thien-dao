import * as THREE from "three";
import type { Target } from "../combat/Target";
import type { Offer } from "../adventure/events";
import type { WaveSpec, Yard } from "../data/boss";
import type { Camp } from "./Camp";
import type { Giant } from "./Giant";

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

/** Một trận trùm. Combat, luật trạm, khóa mục tiêu, HUD và phần lưu chỉ biết tới chừng này. */
export interface Fight<News extends string = string> {
  readonly id: string;
  readonly boss: Chief;
  /** Trạm hồi sinh nếu thua. */
  readonly station: string;
  readonly active: boolean;
  /** Đã hạ xong, trùm nằm yên: lúc này mảnh lõi mới hiện ra. */
  readonly over: boolean;
  /** Vòng chắn quanh sân, nếu có: chiêu dịch chuyển không đưa người chơi ra ngoài vòng này giữa trận. */
  readonly fence?: { x: number; z: number; radius: number };
  /** Địch trùm gọi ra. Hạ chúng không được tính kinh nghiệm. */
  readonly guards?: Camp;
  /** Phần tốc độ chạy người chơi còn giữ được, dưới 1 khi lội bùn. */
  readonly pace?: number;
  /** Những tin làm rung màn hình. */
  readonly jolts: readonly News[];
  /** Đòn tay đang ra có trúng chỗ này không. Có hàm này thì tường gốm đỡ thay người đứng sau, rồi vỡ. */
  strikes?(spot: THREE.Vector3, radius: number): boolean;
  /** Đồ vật trong sân mà người chơi bấm phím Tương tác được lúc này. */
  offer?(offer: Offer): void;
  step(dt: number, view: FightView<News>): void;
  /** Trùm về chỗ cũ, đầy máu. Đã hạ rồi thì không đánh lại. */
  reset(): void;
  /** Nạp bản lưu mà trùm đã bị hạ. */
  finish(): void;
  settle(): void;
}

/** Một vòng sóng. wait: còn chừng này giây mới chạy. */
export interface Wave { live: boolean; at: THREE.Vector3; radius: number; before: number; wait: number; spent: boolean }

/**
 * Phần chung của mọi trận trùm: sóng, bỏ chạy thì đặt lại, hạ rồi thì thôi.
 * News là mọi tin của trận: tin của trùm cộng tin riêng.
 * Trận mới viết hear (nghe tin của trùm) và during (việc riêng mỗi bước).
 */
export abstract class Bout<Boss extends Giant<string, string, string>, News extends string> implements Fight<News> {
  abstract readonly id: string;
  abstract readonly station: string;
  abstract readonly jolts: readonly News[];
  readonly waves: Wave[] = Array.from({ length: 4 }, () => ({ live: false, at: new THREE.Vector3(), radius: 0, before: 0, wait: 0, spent: false }));
  beaten = false;
  /** Đã bỏ chạy bao lâu. */
  private away = 0;
  /** Còn chừng này giây được coi là vừa bị đánh văng. */
  private struck = 0;

  constructor(readonly boss: Boss, private readonly yard: Yard, private readonly wave: WaveSpec) {}

  get active() { return this.boss.active; }
  get over() { return this.beaten; }

  reset() {
    if (this.beaten) this.boss.finish(); else this.boss.reset();
    this.clear();
  }
  finish() { this.beaten = true; this.reset(); }

  settle() {
    this.boss.settle();
    for (const wave of this.waves) wave.before = wave.radius;
  }

  step(dt: number, outer: FightView<News>) {
    const { boss, yard } = this, { player } = outer;
    const view: FightView<News> = {
      ...outer,
      hurt: (...blow) => {
        const landed = outer.hurt(...blow);
        if (landed) this.struck = yard.pushed;
        return landed;
      },
    };
    this.struck = Math.max(0, this.struck - dt);
    const wasActive = boss.active;
    boss.step(dt, {
      player, open: view.open,
      news: what => {
        view.news(what as News);
        if (what === "break" || what === "down") this.stopWaves();
        if (what === "down") this.beaten = true;
        this.hear(what as News, view);
      },
    });
    this.always(dt, view);
    if (!wasActive) this.away = 0;
    if (!boss.active) return;

    this.during(dt, view);
    const far = (spot: { x: number; z: number }) => Math.hypot(player.x - spot.x, player.z - spot.z);
    const fled = (far(yard.center) > yard.leave && far(boss.position) > yard.clear) || player.y < yard.floor - 3;
    this.away = !fled ? 0 : this.struck > 0 ? this.away : this.away + dt;
    if (this.away > yard.wait && view.open) { this.reset(); view.news("reset" as News); }
  }

  /** Trùm vừa báo tin, sau khi tin đã tới HUD và hiệu ứng. */
  protected abstract hear(what: News, view: FightView<News>): void;
  /** Việc chạy cả khi trùm đang ngủ hoặc đã hạ. */
  protected always(_dt: number, _view: FightView<News>) {}
  /** Mỗi bước trong trận. */
  protected during(dt: number, view: FightView<News>) { this.stepWaves(dt, view); }

  /** Dậm hay rung chuông: giai đoạn 2 có hai vòng. */
  protected launch() {
    for (let i = 0; i <= this.boss.phase; i += 1) {
      const wave = this.waves.find(each => !each.live), { from, second } = this.wave;
      if (wave) Object.assign(wave, { live: true, radius: from, before: from, wait: i * second, spent: false }).at.copy(this.boss.position);
    }
  }

  private stepWaves(dt: number, view: FightView<News>) {
    const { player } = view, { boss: { position, spec }, wave: { speed, to, thick, clear, sure, follows } } = this, { damage } = spec.moves[spec.wave.move];
    for (const wave of this.waves) {
      if (!wave.live) continue;
      wave.before = wave.radius;
      if (wave.wait > 0) { wave.wait -= dt; if (follows) wave.at.copy(position); continue; }
      wave.radius += speed * dt;
      if (wave.radius > to) { wave.live = false; continue; }
      const dx = player.x - wave.at.x, dz = player.z - wave.at.z, far = Math.hypot(dx, dz) || 1, pad = thick / 2 + 0.1;
      // Mỗi vòng chỉ trúng một lần. Bàn chân đủ cao thì vòng chạy qua bên dưới.
      if (wave.spent || !view.open || far < wave.before - pad || far > wave.radius + pad || player.y - wave.at.y > clear) continue;
      wave.spent = view.hurt(damage, dx / far, dz / far, sure, wave.at);
    }
  }

  private stopWaves() { for (const wave of this.waves) wave.live = false; }
  /** Dọn sân về như lúc chưa đánh. */
  protected clear() {
    this.stopWaves();
    this.away = this.struck = 0;
  }
}
