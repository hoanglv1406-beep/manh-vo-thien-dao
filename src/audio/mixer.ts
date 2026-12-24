import { settings } from "../settings/settings";

export type Channel = "music" | "effects";

/**
 * Bàn trộn âm thanh: nhạc và hiệu ứng → âm lượng tổng → loa. Game chưa phát âm thanh nào;
 * bước 5 chỉ việc nối nguồn âm vào input("music") hoặc input("effects"), âm lượng và tắt tiếng đã theo Cài đặt.
 */
export function createMixer() {
  let context: AudioContext | undefined, master: GainNode;
  const channels = {} as Record<Channel, GainNode>;

  function open() {
    context = new AudioContext();
    master = context.createGain();
    master.connect(context.destination);
    for (const name of ["music", "effects"] as const) {
      channels[name] = context.createGain();
      channels[name].connect(master);
    }
    settings.watch(({ audio }) => {
      // Trượt trong vài phần trăm giây, vì nhảy thẳng sẽ nghe tiếng lách tách.
      const glide = (node: GainNode, volume: number) => node.gain.setTargetAtTime(volume, context!.currentTime, 0.02);
      glide(master, audio.muted ? 0 : audio.master);
      glide(channels.music, audio.music);
      glide(channels.effects, audio.effects);
    });
  }

  return {
    /** Gọi trong lúc xử lý một cú bấm: trình duyệt chặn âm thanh trước lần bấm đầu tiên. */
    wake() {
      if (typeof AudioContext === "undefined") return;
      if (!context) open();
      if (context!.state === "suspended") context!.resume().catch(() => {});
    },
    /** Nơi nối nguồn âm. Có sau lần wake đầu tiên. */
    input: (name: Channel): GainNode | undefined => channels[name],
    get master(): GainNode | undefined { return master; },
  };
}
