// Metadata only. Accept classic Ethernet PCAP and a single PCAPNG section with IDBs/EPBs.
export const fileLimit = 4 * 1024 * 1024;

export function decodeCapture(bytes: ArrayBuffer) {
  if (bytes.byteLength > fileLimit) throw new Error('Limit 4 MiB.');
  const data = new DataView(bytes);
  const rows: string[] = [];
  let le = false;
  const u16 = (p: number) => data.getUint16(p, le);
  const u32 = (p: number) => data.getUint32(p, le);
  function check(ok: boolean) {
    if (!ok)
      throw new Error(
        'Malformed or unsupported capture. Use Ethernet PCAP or single-section PCAPNG with enhanced packets.',
      );
  }
  function frame(start: number, size: number, original: number, time: string) {
    check(size <= original && start + size <= bytes.byteLength && rows.length < 2000);
    const address = (offset: number, n: number) =>
      Array.from(new Uint8Array(bytes, start + offset, n), (b) =>
        n === 4 ? String(b) : b.toString(16).padStart(2, '0'),
      ).join(n === 4 ? '.' : ':');
    let summary = 'Short Ethernet header';
    if (size >= 14) {
      const type = data.getUint16(start + 12);
      summary = address(6, 6) + ' → ' + address(0, 6) + ' type 0x' + type.toString(16);
      if (type === 0x800 && size >= 34 && data.getUint8(start + 14) >>> 4 === 4) {
        summary +=
          ' · IPv4 ' +
          address(26, 4) +
          ' → ' +
          address(30, 4) +
          ' TTL ' +
          data.getUint8(start + 22) +
          ' protocol ' +
          data.getUint8(start + 23);
      }
    }
    rows.push(time + ' · ' + size + '/' + original + ' B · ' + summary);
  }
  check(bytes.byteLength >= 24);
  const magic = u32(0);
  if (magic === 0x0a0d0d0a) {
    le = u32(8) === 0x4d3c2b1a;
    check(u32(8) === 0x1a2b3c4d && u16(12) === 1);
    let interfaces = 0;
    for (let p = 0; p < bytes.byteLength;) {
      check(p + 12 <= bytes.byteLength);
      const type = u32(p),
        length = u32(p + 4);
      check(
        length >= 12 && length % 4 === 0 && p + length <= bytes.byteLength && u32(p + length - 4) === length,
      );
      if (!p) check(length >= 28);
      else if (type === 1) {
        check(length >= 20 && u16(p + 8) === 1);
        interfaces++;
      } else if (type === 6) {
        check(length >= 32 && u32(p + 8) < interfaces && u32(p + 20) <= length - 32);
        frame(
          p + 28,
          u32(p + 20),
          u32(p + 24),
          'Interface ' +
            u32(p + 8) +
            ' · ticks ' +
            (BigInt(u32(p + 12)) * 4294967296n + BigInt(u32(p + 16))).toString(),
        );
      } else check(type !== magic && type !== 2 && type !== 3);
      p += length;
    }
  } else {
    le = magic === 0xd4c3b2a1 || magic === 0x4d3cb2a1;
    check([0xa1b2c3d4, 0xa1b23c4d].includes(u32(0)) && u16(4) === 2 && u16(6) === 4 && u32(20) === 1);
    const digits = u32(0) === 0xa1b23c4d ? 9 : 6;
    for (let p = 24; p < bytes.byteLength;) {
      check(p + 16 <= bytes.byteLength && u32(p + 4) < 10 ** digits && u32(p + 8) <= u32(16));
      frame(p + 16, u32(p + 8), u32(p + 12), u32(p) + '.' + String(u32(p + 4)).padStart(digits, '0') + ' s');
      p += 16 + u32(p + 8);
    }
  }
  return rows;
}
