export type ArqProtocol =
  | 'simplest'
  | 'stop-and-wait'
  | 'stop-and-wait-arq'
  | 'go-back-n'
  | 'selective-repeat';

export interface ArqProtocolMeta {
  id: ArqProtocol;
  name: string;
  shortName: string;
  osiLayer: string;
  summary: string;
  realLife: string;
  supportsFaults: boolean;
  supportsWindow: boolean;
  formula: string;
}

export const ARQ_PROTOCOLS: ArqProtocolMeta[] = [
  {
    id: 'simplest',
    name: 'Simplest Protocol',
    shortName: 'Simplest',
    osiLayer: 'L2 Data Link (Ideal)',
    summary: 'Sends frames back-to-back with no waiting, no sequence numbers, and no error recovery.',
    realLife: 'Sending rapid texts without checking delivery ticks — if one vanishes, Gungun gets a broken sentence.',
    supportsFaults: true,
    supportsWindow: false,
    formula: 'Ideal channel only (0% loss)',
  },
  {
    id: 'stop-and-wait',
    name: 'Stop-and-Wait',
    shortName: 'Stop & Wait',
    osiLayer: 'L2 Flow Control',
    summary: 'Waits for Gungun to reply "Ready / ACK" before sending the next chunk (prevents overwhelming receiver, no retry on loss).',
    realLife: 'Waiting for your friend to say "got it!" after each voice note before recording the next.',
    supportsFaults: true,
    supportsWindow: false,
    formula: 'η = 1 / (1 + 2a)  (noiseless)',
  },
  {
    id: 'stop-and-wait-arq',
    name: 'Stop-and-Wait ARQ',
    shortName: 'S&W ARQ',
    osiLayer: 'L2 Error + Flow Control',
    summary: 'Adds 1-bit sequence numbers (0/1), ACKs, and a retransmission timer so lost frames or lost ACKs recover safely.',
    realLife: 'WhatsApp single/double tick + auto-resend if your signal drops mid-message, discarding duplicates.',
    supportsFaults: true,
    supportsWindow: false,
    formula: 'η = (1 − p) / (1 + 2a)',
  },
  {
    id: 'go-back-n',
    name: 'Go-Back-N ARQ',
    shortName: 'Go-Back-N',
    osiLayer: 'L2 Sliding Window',
    summary: 'Sends up to N frames in flight. If frame k drops, receiver discards k+1, k+2… and sender replays the whole window from k.',
    realLife: 'Reading a story aloud over bad cell service: miss line 2, so Rakhib starts over from line 2 through line 5.',
    supportsFaults: true,
    supportsWindow: true,
    formula: 'η ≈ N(1−p) / (1 + 2a + pN)',
  },
  {
    id: 'selective-repeat',
    name: 'Selective Repeat ARQ',
    shortName: 'Selective Repeat',
    osiLayer: 'L2 Efficient Window',
    summary: 'Receiver buffers valid out-of-order frames and sends NAK / individual ACKs. Sender resends ONLY the missing frame.',
    realLife: 'Texting numbered screenshots: if #2 fails, Gungun saves #3–#5 and asks Rakhib only for #2!',
    supportsFaults: true,
    supportsWindow: true,
    formula: 'η ≈ (1 − p) · min(1, N / (1+2a))',
  },
];

export type ArqEventKind =
  | 'SEND'
  | 'RETRANSMIT'
  | 'DELIVER'
  | 'DROP_FRAME'
  | 'CORRUPT_CRC'
  | 'BUFFER_OOO'
  | 'DISCARD_OOO'
  | 'DUPLICATE_DISCARD'
  | 'ACK_SEND'
  | 'ACK_DROP'
  | 'ACK_RECV'
  | 'NAK_SEND'
  | 'TIMEOUT'
  | 'HANG_NOTE'
  | 'COMPLETE';

export interface ArqFrameChunk {
  index: number;
  seqLabel: string;
  text: string;
}

export interface ArqEvent {
  step: number;
  timeTick: number;
  kind: ArqEventKind;
  frameIndex?: number;
  seqLabel?: string;
  text?: string;
  senderWindow?: [number, number];
  receiverBuffered?: number[];
  acceptedIndices: number[];
  explanation: string;
}

export interface ArqFaults {
  /** Frame index (first transmission) to drop in transit. */
  dropFrameIndices: number[];
  /** Frame index (first transmission) to corrupt CRC checksum. */
  corruptFrameIndices: number[];
  /** Frame index whose first ACK gets lost in transit. */
  dropAckIndices: number[];
}

export interface ArqSimulationResult {
  protocol: ArqProtocol;
  message: string;
  chunks: ArqFrameChunk[];
  windowSize: number;
  events: ArqEvent[];
  totalTransmissions: number;
  retransmissions: number;
  droppedFrames: number;
  corruptedFrames: number;
  droppedAcks: number;
  discardedOutOfOrder: number;
  duplicatesDiscarded: number;
  deliveredCount: number;
  deliveredMessage: string;
  complete: boolean;
  /** Useful delivered chunks / total frame transmissions (0..100%). */
  efficiencyPct: number;
}

/**
 * Splits a human text message into 4–8 compact frame chunks for visual ARQ study.
 */
export function chunkTextMessage(raw: string, maxChunks = 6): ArqFrameChunk[] {
  const clean = raw.trim() || 'Meet at Quad 7pm!';
  const words = clean.split(/\s+/);
  let pieces: string[];
  if (words.length >= 3 && words.length <= maxChunks) {
    pieces = words;
  } else {
    const targetLen = Math.max(2, Math.ceil(clean.length / maxChunks));
    pieces = [];
    for (let i = 0; i < clean.length; i += targetLen) {
      pieces.push(clean.slice(i, i + targetLen));
    }
  }
  pieces = pieces.slice(0, maxChunks);
  return pieces.map((text, index) => ({
    index,
    seqLabel: `F${index}`,
    text,
  }));
}

export function simulateArqProtocol(params: {
  protocol: ArqProtocol;
  message: string;
  windowSize?: number;
  faults?: Partial<ArqFaults>;
}): ArqSimulationResult {
  const { protocol, message } = params;
  const chunks = chunkTextMessage(message);
  const total = chunks.length;
  const windowSize = Math.max(2, Math.min(total, params.windowSize ?? 4));
  const dropFrames = new Set(params.faults?.dropFrameIndices ?? []);
  const corruptFrames = new Set(params.faults?.corruptFrameIndices ?? []);
  const dropAcks = new Set(params.faults?.dropAckIndices ?? []);

  // Track single-shot fault injection (first attempt only) so recovery terminates deterministically!
  const firedDropFrame = new Set<number>();
  const firedCorruptFrame = new Set<number>();
  const firedDropAck = new Set<number>();

  const events: ArqEvent[] = [];
  let tick = 0;
  let totalTransmissions = 0;
  let retransmissions = 0;
  let droppedFrames = 0;
  let corruptedFrames = 0;
  let droppedAcks = 0;
  let discardedOutOfOrder = 0;
  let duplicatesDiscarded = 0;
  const accepted = new Set<number>();
  const acceptedOrder: number[] = [];

  const push = (
    kind: ArqEventKind,
    explanation: string,
    extra?: Partial<Omit<ArqEvent, 'step' | 'timeTick' | 'kind' | 'acceptedIndices' | 'explanation'>>,
  ) => {
    events.push({
      step: events.length + 1,
      timeTick: tick++,
      kind,
      acceptedIndices: [...acceptedOrder],
      explanation,
      ...extra,
    });
  };

  const acceptFrame = (idx: number) => {
    if (!accepted.has(idx)) {
      accepted.add(idx);
      acceptedOrder.push(idx);
    }
  };

  const shouldDropFrame = (idx: number): boolean => {
    if (dropFrames.has(idx) && !firedDropFrame.has(idx)) {
      firedDropFrame.add(idx);
      return true;
    }
    return false;
  };
  const shouldCorruptFrame = (idx: number): boolean => {
    if (corruptFrames.has(idx) && !firedCorruptFrame.has(idx)) {
      firedCorruptFrame.add(idx);
      return true;
    }
    return false;
  };
  const shouldDropAck = (idx: number): boolean => {
    if (dropAcks.has(idx) && !firedDropAck.has(idx)) {
      firedDropAck.add(idx);
      return true;
    }
    return false;
  };

  if (protocol === 'simplest') {
    for (let i = 0; i < total; i++) {
      const c = chunks[i];
      totalTransmissions += 1;
      push('SEND', `Rakhib sent ${c.seqLabel} ("${c.text}") immediately without waiting.`, {
        frameIndex: i,
        seqLabel: c.seqLabel,
        text: c.text,
      });
      if (shouldDropFrame(i)) {
        droppedFrames += 1;
        push('DROP_FRAME', `${c.seqLabel} ("${c.text}") vanished! Simplest has NO retry — permanently lost.`, {
          frameIndex: i,
          seqLabel: c.seqLabel,
          text: c.text,
        });
        continue;
      }
      if (shouldCorruptFrame(i)) {
        corruptedFrames += 1;
        push('CORRUPT_CRC', `${c.seqLabel} arrived garbled (no error check in Simplest — bad text enters message!).`, {
          frameIndex: i,
          seqLabel: c.seqLabel,
          text: c.text,
        });
        continue;
      }
      acceptFrame(i);
      push('DELIVER', `Gungun received ${c.seqLabel} ("${c.text}").`, {
        frameIndex: i,
        seqLabel: c.seqLabel,
        text: c.text,
      });
    }
    const missing = total - acceptedOrder.length;
    push(
      'COMPLETE',
      missing === 0
        ? `All ${total} frames delivered cleanly (ideal channel assumption held).`
        : `Finished with ${missing} missing/damaged frame(s) — Simplest protocol cannot recover!`,
    );
  } else if (protocol === 'stop-and-wait') {
    for (let i = 0; i < total; i++) {
      const c = chunks[i];
      totalTransmissions += 1;
      push('SEND', `Rakhib sent ${c.seqLabel} ("${c.text}") and paused waiting for Gungun's ACK.`, {
        frameIndex: i,
        seqLabel: c.seqLabel,
        text: c.text,
        senderWindow: [i, i],
      });
      if (shouldDropFrame(i)) {
        droppedFrames += 1;
        push('DROP_FRAME', `${c.seqLabel} dropped! No timer in basic Stop-and-Wait — sender deadlocks.`, {
          frameIndex: i,
          seqLabel: c.seqLabel,
          text: c.text,
        });
        push('HANG_NOTE', 'Channel stalled: Stop-and-Wait lacks ARQ timeouts & retransmission. Switch to Stop-and-Wait ARQ to recover!');
        break;
      }
      if (shouldCorruptFrame(i)) {
        corruptedFrames += 1;
        push('CORRUPT_CRC', `${c.seqLabel} CRC corrupted! Receiver ignores it and sender waits forever (no ARQ timer).`, {
          frameIndex: i,
          seqLabel: c.seqLabel,
          text: c.text,
        });
        push('HANG_NOTE', 'Channel stalled: add ARQ timeouts (Stop-and-Wait ARQ) to retry corrupted frames.');
        break;
      }
      acceptFrame(i);
      push('DELIVER', `Gungun received ${c.seqLabel} ("${c.text}") safely.`, {
        frameIndex: i,
        seqLabel: c.seqLabel,
        text: c.text,
      });
      if (shouldDropAck(i)) {
        droppedAcks += 1;
        push('ACK_DROP', `ACK for ${c.seqLabel} was lost! Without a timeout, Rakhib waits forever.`, {
          frameIndex: i,
          seqLabel: `ACK ${i + 1}`,
        });
        push('HANG_NOTE', 'Deadlock! ARQ solves lost ACKs using timers + 1-bit sequence numbers.');
        break;
      }
      push('ACK_RECV', `Rakhib received ACK for ${c.seqLabel} and advances to the next frame.`, {
        frameIndex: i,
        seqLabel: `ACK ${i + 1}`,
      });
    }
    if (acceptedOrder.length === total) {
      push('COMPLETE', `All ${total} frames delivered in order with flow control (1 frame in flight at a time).`);
    }
  } else if (protocol === 'stop-and-wait-arq') {
    for (let i = 0; i < total; i++) {
      const c = chunks[i];
      const bit = i % 2;
      let done = false;
      let attempt = 0;
      while (!done && attempt < 4) {
        attempt += 1;
        totalTransmissions += 1;
        if (attempt > 1) retransmissions += 1;
        push(
          attempt === 1 ? 'SEND' : 'RETRANSMIT',
          `${attempt === 1 ? 'Rakhib sent' : 'Rakhib retransmitted'} ${c.seqLabel} [seq=${bit}] ("${c.text}").`,
          { frameIndex: i, seqLabel: `${c.seqLabel}[${bit}]`, text: c.text, senderWindow: [i, i] },
        );
        if (shouldDropFrame(i)) {
          droppedFrames += 1;
          push('DROP_FRAME', `${c.seqLabel}[${bit}] lost on the wire.`, {
            frameIndex: i,
            seqLabel: `${c.seqLabel}[${bit}]`,
          });
          push('TIMEOUT', `Timer expired at Rakhib for ${c.seqLabel}[${bit}] — resending!`, {
            frameIndex: i,
            seqLabel: `${c.seqLabel}[${bit}]`,
          });
          continue;
        }
        if (shouldCorruptFrame(i)) {
          corruptedFrames += 1;
          push('CORRUPT_CRC', `Gungun detected bad CRC checksum on ${c.seqLabel}[${bit}] and silently dropped it.`, {
            frameIndex: i,
            seqLabel: `${c.seqLabel}[${bit}]`,
          });
          push('TIMEOUT', `Timer expired at Rakhib — retransmitting ${c.seqLabel}[${bit}]!`, {
            frameIndex: i,
            seqLabel: `${c.seqLabel}[${bit}]`,
          });
          continue;
        }
        if (accepted.has(i)) {
          duplicatesDiscarded += 1;
          push(
            'DUPLICATE_DISCARD',
            `Gungun already accepted seq=${bit} (${c.seqLabel})! Discards duplicate and re-sends ACK ${(bit + 1) % 2}.`,
            { frameIndex: i, seqLabel: `${c.seqLabel}[${bit}]` },
          );
        } else {
          acceptFrame(i);
          push('DELIVER', `Gungun accepted ${c.seqLabel}[${bit}] ("${c.text}") and expects seq=${(bit + 1) % 2} next.`, {
            frameIndex: i,
            seqLabel: `${c.seqLabel}[${bit}]`,
            text: c.text,
          });
        }
        if (shouldDropAck(i)) {
          droppedAcks += 1;
          push('ACK_DROP', `ACK ${(bit + 1) % 2} for ${c.seqLabel} dropped on return path!`, {
            frameIndex: i,
            seqLabel: `ACK ${(bit + 1) % 2}`,
          });
          push('TIMEOUT', `Rakhib never saw ACK ${(bit + 1) % 2} — retransmitting ${c.seqLabel}[${bit}]!`, {
            frameIndex: i,
            seqLabel: `${c.seqLabel}[${bit}]`,
          });
          continue;
        }
        push('ACK_RECV', `Rakhib got ACK ${(bit + 1) % 2} — sliding to next frame.`, {
          frameIndex: i,
          seqLabel: `ACK ${(bit + 1) % 2}`,
        });
        done = true;
      }
    }
    push('COMPLETE', `Stop-and-Wait ARQ delivered all ${total}/${total} frames reliably (${retransmissions} retransmissions).`);
  } else if (protocol === 'go-back-n') {
    let base = 0;
    let firstRound = true;
    while (base < total) {
      const winEnd = Math.min(total - 1, base + windowSize - 1);
      const sentInBatch: number[] = [];
      for (let i = base; i <= winEnd; i++) {
        const c = chunks[i];
        totalTransmissions += 1;
        const isRetx = !firstRound;
        if (isRetx) retransmissions += 1;
        sentInBatch.push(i);
        push(
          isRetx ? 'RETRANSMIT' : 'SEND',
          `Window [${base}..${winEnd}]: ${isRetx ? 'Re-sending' : 'Sending'} ${c.seqLabel} ("${c.text}").`,
          { frameIndex: i, seqLabel: c.seqLabel, text: c.text, senderWindow: [base, winEnd] },
        );
      }
      firstRound = false;

      let failedAt: number | null = null;
      let expected = base;
      for (const i of sentInBatch) {
        const c = chunks[i];
        if (shouldDropFrame(i)) {
          droppedFrames += 1;
          push('DROP_FRAME', `${c.seqLabel} dropped! Gungun still expects F${expected}.`, {
            frameIndex: i,
            seqLabel: c.seqLabel,
            senderWindow: [base, winEnd],
          });
          if (failedAt === null) failedAt = i;
          continue;
        }
        if (shouldCorruptFrame(i)) {
          corruptedFrames += 1;
          push('CORRUPT_CRC', `${c.seqLabel} failed CRC check and was dropped. Gungun still expects F${expected}.`, {
            frameIndex: i,
            seqLabel: c.seqLabel,
            senderWindow: [base, winEnd],
          });
          if (failedAt === null) failedAt = i;
          continue;
        }
        if (i !== expected) {
          discardedOutOfOrder += 1;
          push(
            'DISCARD_OOO',
            `Out-of-order ${c.seqLabel} discarded by Gungun! Go-Back-N expects F${expected} and does NOT buffer ahead.`,
            { frameIndex: i, seqLabel: c.seqLabel, senderWindow: [base, winEnd] },
          );
          continue;
        }
        acceptFrame(i);
        expected += 1;
        push('DELIVER', `Gungun accepted in-order ${c.seqLabel} ("${c.text}").`, {
          frameIndex: i,
          seqLabel: c.seqLabel,
          text: c.text,
          senderWindow: [base, winEnd],
        });
      }

      if (failedAt !== null) {
        push('TIMEOUT', `Timeout on F${failedAt}! Go-Back-N slides back and replays F${failedAt}..F${winEnd}.`, {
          frameIndex: failedAt,
          seqLabel: `F${failedAt}`,
          senderWindow: [failedAt, winEnd],
        });
        base = failedAt;
        // Next iteration replays from failedAt cleanly.
        continue;
      }

      // Check cumulative ACK drop on the last frame in the batch
      const last = winEnd;
      if (shouldDropAck(last)) {
        droppedAcks += 1;
        push('ACK_DROP', `Cumulative ACK ${last + 1} dropped! Rakhib waits for timeout, then replays from F${base}.`, {
          frameIndex: last,
          seqLabel: `ACK ${last + 1}`,
        });
        push('TIMEOUT', `Timeout waiting for ACK ${last + 1} — replaying F${base}..F${winEnd}.`, {
          frameIndex: base,
          seqLabel: `F${base}`,
        });
        // Re-mark frames as duplicate discard on replay since Gungun already accepted them!
        for (const i of sentInBatch) {
          totalTransmissions += 1;
          retransmissions += 1;
          duplicatesDiscarded += 1;
          push('RETRANSMIT', `Replaying ${chunks[i].seqLabel} (lost cumulative ACK).`, {
            frameIndex: i,
            seqLabel: chunks[i].seqLabel,
            senderWindow: [base, winEnd],
          });
          push('DUPLICATE_DISCARD', `Gungun already has ${chunks[i].seqLabel} — discards duplicate and re-ACKs.`, {
            frameIndex: i,
            seqLabel: chunks[i].seqLabel,
          });
        }
      }

      push('ACK_RECV', `Rakhib received cumulative ACK ${winEnd + 1} (everything through F${winEnd} confirmed!).`, {
        frameIndex: winEnd,
        seqLabel: `ACK ${winEnd + 1}`,
      });
      base = winEnd + 1;
      firstRound = true;
    }
    push(
      'COMPLETE',
      `Go-Back-N delivered ${total}/${total} frames (${totalTransmissions} sent, ${discardedOutOfOrder} discarded out-of-order, ${retransmissions} retransmitted).`,
    );
  } else {
    // Selective Repeat ARQ
    const recvBuffer = new Set<number>();
    let base = 0;
    while (base < total) {
      const startBase = base;
      const winEnd = Math.min(total - 1, base + windowSize - 1);
      const pending: number[] = [];
      for (let i = base; i <= winEnd; i++) {
        if (!accepted.has(i) && !recvBuffer.has(i)) pending.push(i);
      }

      for (const i of pending) {
        const c = chunks[i];
        totalTransmissions += 1;
        push('SEND', `SR Window [${base}..${winEnd}]: Sending ${c.seqLabel} ("${c.text}").`, {
          frameIndex: i,
          seqLabel: c.seqLabel,
          text: c.text,
          senderWindow: [base, winEnd],
          receiverBuffered: [...recvBuffer].sort((a, b) => a - b),
        });
      }

      const missing: number[] = [];
      for (const i of pending) {
        const c = chunks[i];
        if (shouldDropFrame(i)) {
          droppedFrames += 1;
          missing.push(i);
          push('DROP_FRAME', `${c.seqLabel} dropped! Gungun will buffer later frames and ask ONLY for ${c.seqLabel}.`, {
            frameIndex: i,
            seqLabel: c.seqLabel,
            senderWindow: [base, winEnd],
            receiverBuffered: [...recvBuffer].sort((a, b) => a - b),
          });
          continue;
        }
        if (shouldCorruptFrame(i)) {
          corruptedFrames += 1;
          missing.push(i);
          push('CORRUPT_CRC', `${c.seqLabel} CRC failed! Gungun sends NAK ${i} for ONLY this frame.`, {
            frameIndex: i,
            seqLabel: c.seqLabel,
            senderWindow: [base, winEnd],
            receiverBuffered: [...recvBuffer].sort((a, b) => a - b),
          });
          continue;
        }
        if (i === base && missing.length === 0) {
          acceptFrame(i);
          push('DELIVER', `Gungun accepted in-order ${c.seqLabel} ("${c.text}") and ACKed ${c.seqLabel}.`, {
            frameIndex: i,
            seqLabel: c.seqLabel,
            text: c.text,
            senderWindow: [base, winEnd],
            receiverBuffered: [...recvBuffer].sort((a, b) => a - b),
          });
          if (shouldDropAck(i)) {
            droppedAcks += 1;
            push('ACK_DROP', `Individual ACK ${i} dropped — Rakhib resends ONLY ${c.seqLabel} once more.`, {
              frameIndex: i,
              seqLabel: `ACK ${i}`,
            });
            totalTransmissions += 1;
            retransmissions += 1;
            duplicatesDiscarded += 1;
            push('RETRANSMIT', `Timeout resend of ONLY ${c.seqLabel}.`, {
              frameIndex: i,
              seqLabel: c.seqLabel,
            });
            push('DUPLICATE_DISCARD', `Gungun already accepted ${c.seqLabel}, drops duplicate, re-sends ACK ${i}.`, {
              frameIndex: i,
              seqLabel: c.seqLabel,
            });
          }
          // Drain contiguous buffer!
          let scan = base + 1;
          while (recvBuffer.has(scan)) {
            recvBuffer.delete(scan);
            acceptFrame(scan);
            push('DELIVER', `Released buffered ${chunks[scan].seqLabel} ("${chunks[scan].text}") to message in order!`, {
              frameIndex: scan,
              seqLabel: chunks[scan].seqLabel,
              text: chunks[scan].text,
              receiverBuffered: [...recvBuffer].sort((a, b) => a - b),
            });
            scan += 1;
          }
          base = scan;
        } else {
          recvBuffer.add(i);
          push('BUFFER_OOO', `Gungun saved out-of-order ${c.seqLabel} ("${c.text}") in buffer — NOT wasted!`, {
            frameIndex: i,
            seqLabel: c.seqLabel,
            text: c.text,
            senderWindow: [base, winEnd],
            receiverBuffered: [...recvBuffer].sort((a, b) => a - b),
          });
        }
      }

      // Selective retransmit ONLY the missing frame(s)!
      for (const m of missing) {
        const c = chunks[m];
        push('NAK_SEND', `Gungun sent NAK ${m} requesting ONLY ${c.seqLabel} (buffered frames stay safe).`, {
          frameIndex: m,
          seqLabel: `NAK ${m}`,
          receiverBuffered: [...recvBuffer].sort((a, b) => a - b),
        });
        totalTransmissions += 1;
        retransmissions += 1;
        push('RETRANSMIT', `Rakhib selectively retransmitted ONLY ${c.seqLabel} ("${c.text}")!`, {
          frameIndex: m,
          seqLabel: c.seqLabel,
          text: c.text,
          senderWindow: [base, winEnd],
          receiverBuffered: [...recvBuffer].sort((a, b) => a - b),
        });
        acceptFrame(m);
        push('DELIVER', `Gungun received ${c.seqLabel} ("${c.text}") and drained buffered neighbors!`, {
          frameIndex: m,
          seqLabel: c.seqLabel,
          text: c.text,
          receiverBuffered: [...recvBuffer].sort((a, b) => a - b),
        });
        if (shouldDropAck(m)) {
          droppedAcks += 1;
          push('ACK_DROP', `Individual ACK ${m} dropped — Rakhib resends ONLY ${c.seqLabel} once more.`, {
            frameIndex: m,
            seqLabel: `ACK ${m}`,
          });
          totalTransmissions += 1;
          retransmissions += 1;
          duplicatesDiscarded += 1;
          push('RETRANSMIT', `Timeout resend of ONLY ${c.seqLabel}.`, { frameIndex: m, seqLabel: c.seqLabel });
          push('DUPLICATE_DISCARD', `Gungun already accepted ${c.seqLabel}, drops duplicate, re-sends ACK ${m}.`, {
            frameIndex: m,
            seqLabel: c.seqLabel,
          });
        }
        // Flush any contiguous buffered frames
        let scan = base;
        while (accepted.has(scan) || recvBuffer.has(scan)) {
          if (recvBuffer.has(scan)) {
            recvBuffer.delete(scan);
            acceptFrame(scan);
            push('DELIVER', `Released buffered ${chunks[scan].seqLabel} ("${chunks[scan].text}") to app in order!`, {
              frameIndex: scan,
              seqLabel: chunks[scan].seqLabel,
              text: chunks[scan].text,
              receiverBuffered: [...recvBuffer].sort((a, b) => a - b),
            });
          }
          scan += 1;
        }
        base = scan;
      }

      if (missing.length === 0) {
        let scan = base;
        while (accepted.has(scan) || recvBuffer.has(scan)) {
          if (recvBuffer.has(scan)) {
            recvBuffer.delete(scan);
            acceptFrame(scan);
          }
          scan += 1;
        }
        base = scan;
        if (base === startBase) break;
      }
    }
    push(
      'COMPLETE',
      `Selective Repeat delivered ${total}/${total} frames (${totalTransmissions} sent, 0 discarded out-of-order, ${retransmissions} retransmitted)!`,
    );
  }

  const deliveredMessage = chunks
    .map((c) => (accepted.has(c.index) ? c.text : '[___]'))
    .join(' ');
  const efficiencyPct =
    totalTransmissions > 0 ? Math.round((acceptedOrder.length / totalTransmissions) * 100) : 0;

  return {
    protocol,
    message,
    chunks,
    windowSize,
    events,
    totalTransmissions,
    retransmissions,
    droppedFrames,
    corruptedFrames,
    droppedAcks,
    discardedOutOfOrder,
    duplicatesDiscarded,
    deliveredCount: acceptedOrder.length,
    deliveredMessage,
    complete: acceptedOrder.length === total,
    efficiencyPct,
  };
}
