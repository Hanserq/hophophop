import { NetworkSimulator } from '../engine/simulator.ts';

export type PlaybackSpeed = 0.1 | 0.25 | 0.5 | 1 | 2;

export const PLAYBACK_SPEEDS: PlaybackSpeed[] = [0.1, 0.25, 0.5, 1, 2];

/**
 * Decoupled wall-clock-to-virtual-time driver.
 * The simulator never reads wall clock time; this class simply feeds it
 * scaled virtual delta ticks. Slowing playback never changes packet bytes,
 * drops, RTT, or ordering over simulated time.
 */
export class PlaybackController {
  private paused = false;
  private speed: PlaybackSpeed = 1;
  private sim: NetworkSimulator;
  /**
   * Scales 1 real second at 1x speed to virtual milliseconds.
   * 150 ms/s at 1x makes ARP/ICMP/serialization visible (~40-150 ms RTT ~0.5-1.0 s),
   * while 0.1x / 0.25x slows individual frames smoothly hop-by-hop.
   */
  public static readonly VIRTUAL_MS_PER_REAL_SEC_AT_1X = 160;

  constructor(sim: NetworkSimulator) {
    this.sim = sim;
  }

  isPaused(): boolean {
    return this.paused;
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
  }

  togglePause(): boolean {
    this.paused = !this.paused;
    return this.paused;
  }

  getSpeed(): PlaybackSpeed {
    return this.speed;
  }

  setSpeed(speed: PlaybackSpeed): void {
    this.speed = speed;
  }

  tick(realDeltaSec: number): void {
    if (this.paused) return;
    const clampedSec = Math.min(0.05, Math.max(0, realDeltaSec));
    const virtualDeltaMs = clampedSec * PlaybackController.VIRTUAL_MS_PER_REAL_SEC_AT_1X * this.speed;
    if (virtualDeltaMs <= 0) return;
    this.sim.advanceTo(this.sim.getVirtualTimeMs() + virtualDeltaMs);
  }

  stepNextEvent(): ReturnType<NetworkSimulator['stepNextEvent']> {
    this.paused = true;
    return this.sim.stepNextEvent();
  }
}
