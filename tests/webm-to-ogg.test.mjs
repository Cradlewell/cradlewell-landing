import { test } from "node:test";
import assert from "node:assert/strict";
import { webmToOgg, opusSamples, oggCrc } from "../src/components/crm-v2/webm-to-ogg.js";

// A minimal EBML writer, enough to build a recording shaped like Chrome's
const idBytes = (id) => { const b = []; while (id) { b.unshift(id & 0xff); id = Math.floor(id / 256); } return b; };
const sizeBytes = (n) => [0x08, 0, 0, 0, 0, 0, 0, 0].map((_, i) => (i === 0 ? 0x01 : 0)).map((v, i) => (i === 0 ? v : Math.floor(n / 256 ** (7 - i)) & 0xff));
const el = (id, body) => [...idBytes(id), ...sizeBytes(body.length), ...body];
const open = (id, body) => [...idBytes(id), 0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, ...body]; // unknown size
const text = (s) => [...Buffer.from(s)];
const opusHead = [...text("OpusHead"), 1, 1, 0x38, 0x01, 0x80, 0xbb, 0, 0, 0, 0, 0];
const block = (packet) => el(0xa3, [0x81, 0, 0, 0x80, ...packet]);
const pkt = (len, fill) => [0xf8, ...Array(len - 1).fill(fill)]; // CELT 20 ms, one frame

function readPages(ogg) {
  const pages = [];
  let pos = 0;
  while (pos < ogg.length) {
    assert.equal(Buffer.from(ogg.subarray(pos, pos + 4)).toString(), "OggS");
    const n = ogg[pos + 26];
    const lacing = [...ogg.subarray(pos + 27, pos + 27 + n)];
    const len = 27 + n + lacing.reduce((a, b) => a + b, 0);
    const page = Uint8Array.from(ogg.subarray(pos, pos + len));
    const view = new DataView(page.buffer);
    const crc = view.getUint32(22, true);
    view.setUint32(22, 0, true);
    assert.equal(oggCrc(page), crc, "page checksum");
    const packets = [];
    let cur = [], at = 27 + n;
    for (const l of lacing) { cur.push(...page.subarray(at, at + l)); at += l; if (l < 255) { packets.push(cur); cur = []; } }
    pages.push({ flags: page[5], granule: Number(view.getBigUint64(6, true)), seq: view.getUint32(18, true), packets });
    pos += len;
  }
  return pages;
}

test("a Chrome WebM voice note becomes an OGG/Opus file WhatsApp accepts", () => {
  const packets = [pkt(40, 1), pkt(510, 2), pkt(255, 3)]; // 510 and 255 cross the 255-byte lacing boundary
  const webm = [
    ...el(0x1a45dfa3, el(0x4282, text("webm"))),
    ...open(0x18538067, [
      ...el(0x1654ae6b, el(0xae, [...el(0xd7, [1]), ...el(0x86, text("A_OPUS")), ...el(0x63a2, opusHead)])),
      ...open(0x1f43b675, [...el(0xe7, [0]), ...block(packets[0]), ...block(packets[1])]),
      ...open(0x1f43b675, [...el(0xe7, [0x28]), ...block(packets[2])]),
    ]),
  ];
  const pages = readPages(webmToOgg(Uint8Array.from(webm)));
  assert.equal(pages[0].flags, 0x02, "first page starts the stream");
  assert.deepEqual(pages[0].packets[0], opusHead);
  assert.equal(Buffer.from(pages[1].packets[0].slice(0, 8)).toString(), "OpusTags");
  const audio = pages.slice(2);
  assert.deepEqual(audio.flatMap((p) => p.packets), packets);
  assert.equal(audio.at(-1).flags, 0x04, "last page ends the stream");
  assert.equal(audio.at(-1).granule, 3 * 960);
  assert.deepEqual(pages.map((p) => p.seq), pages.map((_, i) => i));
});

test("Opus packet durations follow the packet's first byte", () => {
  assert.equal(opusSamples([0xf8]), 960); // CELT 20 ms
  assert.equal(opusSamples([0x08]), 960); // SILK 20 ms
  assert.equal(opusSamples([0xf9]), 1920); // two frames
  assert.equal(opusSamples([0xfb, 0x03]), 2880); // code 3, three frames
});

test("a recording that isn't Opus is refused instead of sent broken", () => {
  const webm = el(0x18538067, el(0x1654ae6b, el(0xae, el(0x86, text("A_VORBIS")))));
  assert.throws(() => webmToOgg(Uint8Array.from(webm)), /isn't Opus/);
});
