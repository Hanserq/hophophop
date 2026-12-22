export interface ScheduledEvent<T> {
  timeMs: number;
  seq: number;
  payload: T;
}

/**
 * Deterministic binary min-heap ordered by (timeMs, seq).
 * Equal-timestamp events always dequeue in insertion sequence order.
 */
export class DeterministicEventQueue<T> {
  private heap: ScheduledEvent<T>[] = [];
  private nextSeq = 0;

  get size(): number {
    return this.heap.length;
  }

  clear(): void {
    this.heap = [];
    this.nextSeq = 0;
  }

  peek(): ScheduledEvent<T> | undefined {
    return this.heap[0];
  }

  push(timeMs: number, payload: T): number {
    const seq = this.nextSeq++;
    const item: ScheduledEvent<T> = { timeMs, seq, payload };
    this.heap.push(item);
    this.siftUp(this.heap.length - 1);
    return seq;
  }

  pop(): ScheduledEvent<T> | undefined {
    if (this.heap.length === 0) return undefined;
    const top = this.heap[0];
    const last = this.heap.pop()!;
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this.siftDown(0);
    }
    return top;
  }

  private isLess(a: ScheduledEvent<T>, b: ScheduledEvent<T>): boolean {
    if (a.timeMs !== b.timeMs) return a.timeMs < b.timeMs;
    return a.seq < b.seq;
  }

  private siftUp(index: number): void {
    let i = index;
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.isLess(this.heap[i], this.heap[parent])) {
        const tmp = this.heap[i];
        this.heap[i] = this.heap[parent];
        this.heap[parent] = tmp;
        i = parent;
      } else {
        break;
      }
    }
  }

  private siftDown(index: number): void {
    let i = index;
    const n = this.heap.length;
    while (true) {
      const left = (i << 1) + 1;
      const right = left + 1;
      let smallest = i;
      if (left < n && this.isLess(this.heap[left], this.heap[smallest])) {
        smallest = left;
      }
      if (right < n && this.isLess(this.heap[right], this.heap[smallest])) {
        smallest = right;
      }
      if (smallest === i) break;
      const tmp = this.heap[i];
      this.heap[i] = this.heap[smallest];
      this.heap[smallest] = tmp;
      i = smallest;
    }
  }
}
