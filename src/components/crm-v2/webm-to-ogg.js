// Chrome and Edge record voice as WebM/Opus, which WhatsApp rejects. The same Opus audio in an
// OGG file is what WhatsApp plays as a voice note, so this re-wraps it without re-encoding.

const ids = { segment: 0x18538067, cluster: 0x1f43b675, tracks: 0x1654ae6b, trackEntry: 0xae, blockGroup: 0xa0, codecId: 0x86, codecPrivate: 0x63a2, channels: 0x9f, audio: 0xe1, simpleBlock: 0xa3, block: 0xa1 };
const MASTERS = new Set([ids.segment, ids.cluster, ids.tracks, ids.trackEntry, ids.blockGroup, ids.audio]);

function vint(buf, pos, keepMarker) {
  const first = buf[pos];
  let len = 1;
  while (len <= 8 && !(first & (0x80 >> (len - 1)))) len++;
  if (len > 8 || pos + len > buf.length) throw new Error("Not a WebM recording.");
  let value = keepMarker ? first : first & (0xff >> len);
  let allOnes = value === (0xff >> len);
  for (let i = 1; i < len; i++) {
    value = value * 256 + buf[pos + i];
    if (buf[pos + i] !== 0xff) allOnes = false;
  }
  return { value, len, unknown: !keepMarker && allOnes };
}

// Samples (at 48 kHz) in one Opus packet, from its first byte (RFC 6716 section 3.1)
export function opusSamples(packet) {
  const config = packet[0] >> 3;
  const ms = config < 12 ? [10, 20, 40, 60][config & 3] : config < 16 ? [10, 20][config & 1] : [2.5, 5, 10, 20][config & 3];
  const code = packet[0] & 3;
  const frames = code === 0 ? 1 : code === 3 ? (packet[1] ?? 0) & 0x3f : 2;
  return ms * 48 * frames;
}

export function readWebmOpus(input) {
  const buf = input instanceof Uint8Array ? input : new Uint8Array(input);
  let codec = "", head = null, channels = 1;
  const packets = [];
  const walk = (start, end) => {
    let pos = start;
    while (pos < end) {
      const id = vint(buf, pos, true);
      const size = vint(buf, pos + id.len, false);
      const body = pos + id.len + size.len;
      const stop = size.unknown ? end : Math.min(end, body + size.value);
      if (MASTERS.has(id.value)) {
        // Live recordings leave the segment and cluster sizes open: read on through the children
        if (size.unknown) return walk(body, end);
        walk(body, stop);
      } else if (id.value === ids.codecId) codec = new TextDecoder().decode(buf.subarray(body, stop));
      else if (id.value === ids.codecPrivate) head = buf.slice(body, stop);
      else if (id.value === ids.channels) channels = buf[body] || 1;
      else if (id.value === ids.simpleBlock || id.value === ids.block) {
        const track = vint(buf, body, false);
        const flags = buf[body + track.len + 2];
        if (flags & 0x06) throw new Error("This recording can't be converted for WhatsApp.");
        packets.push(buf.slice(body + track.len + 3, stop));
      }
      pos = stop;
    }
  };
  walk(0, buf.length);
  if (codec && codec !== "A_OPUS") throw new Error("This recording isn't Opus audio.");
  if (!packets.length) throw new Error("The recording is empty.");
  if (!head || new TextDecoder().decode(head.subarray(0, 8)) !== "OpusHead") {
    head = new Uint8Array(19);
    head.set(new TextEncoder().encode("OpusHead"));
    head[8] = 1;
    head[9] = channels;
    new DataView(head.buffer).setUint32(12, 48000, true);
  }
  return { head, packets };
}

const CRC = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let r = i << 24;
    for (let j = 0; j < 8; j++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1;
    t[i] = r >>> 0;
  }
  return t;
})();
export const oggCrc = (bytes) => {
  let crc = 0;
  for (const b of bytes) crc = ((crc << 8) ^ CRC[((crc >>> 24) ^ b) & 0xff]) >>> 0;
  return crc;
};

function oggPage(packets, granule, seq, flags) {
  const lacing = [];
  for (const p of packets) {
    for (let n = p.length; ; n -= 255) {
      lacing.push(Math.min(n, 255));
      if (n < 255) break;
    }
  }
  const bodyLen = packets.reduce((s, p) => s + p.length, 0);
  const page = new Uint8Array(27 + lacing.length + bodyLen);
  const view = new DataView(page.buffer);
  page.set([0x4f, 0x67, 0x67, 0x53, 0, flags]);
  view.setBigUint64(6, BigInt(granule), true);
  view.setUint32(14, 0x43574e31, true); // stream serial number
  view.setUint32(18, seq, true);
  page[26] = lacing.length;
  page.set(lacing, 27);
  let at = 27 + lacing.length;
  for (const p of packets) { page.set(p, at); at += p.length; }
  view.setUint32(22, oggCrc(page), true);
  return page;
}

export function webmToOgg(input) {
  const { head, packets } = readWebmOpus(input);
  const vendor = new TextEncoder().encode("Cradlewell CRM");
  const tags = new Uint8Array(8 + 4 + vendor.length + 4);
  tags.set(new TextEncoder().encode("OpusTags"));
  new DataView(tags.buffer).setUint32(8, vendor.length, true);
  tags.set(vendor, 12);
  const pages = [oggPage([head], 0, 0, 0x02), oggPage([tags], 0, 1, 0)];
  let granule = 0, group = [], segments = 0;
  const flush = (last) => {
    pages.push(oggPage(group, granule, pages.length, last ? 0x04 : 0));
    group = [];
    segments = 0;
  };
  packets.forEach((p, i) => {
    const need = Math.floor(p.length / 255) + 1;
    if (segments + need > 255) flush(false);
    group.push(p);
    segments += need;
    granule += opusSamples(p);
    if (i === packets.length - 1) flush(true);
  });
  const out = new Uint8Array(pages.reduce((s, p) => s + p.length, 0));
  let at = 0;
  for (const p of pages) { out.set(p, at); at += p.length; }
  return out;
}
