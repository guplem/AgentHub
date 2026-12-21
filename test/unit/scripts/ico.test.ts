import { expect, test } from "bun:test";
import { buildIco } from "../../../scripts/lib/ico.ts";

test("buildIco writes the header, the entries and the image data", () => {
  const small = new Uint8Array([1, 2, 3]);
  const big = new Uint8Array([4, 5, 6, 7, 8]);
  const ico = buildIco([
    { size: 16, png: small },
    { size: 256, png: big },
  ]);
  const view = new DataView(ico.buffer);

  expect(view.getUint16(0, true)).toBe(0);
  expect(view.getUint16(2, true)).toBe(1);
  expect(view.getUint16(4, true)).toBe(2);

  expect(view.getUint8(6)).toBe(16);
  expect(view.getUint8(7)).toBe(16);
  expect(view.getUint16(10, true)).toBe(1);
  expect(view.getUint16(12, true)).toBe(32);
  expect(view.getUint32(14, true)).toBe(3);
  expect(view.getUint32(18, true)).toBe(38);

  expect(view.getUint8(22)).toBe(0);
  expect(view.getUint8(23)).toBe(0);
  expect(view.getUint32(30, true)).toBe(5);
  expect(view.getUint32(34, true)).toBe(41);

  expect(ico.length).toBe(46);
  expect([...ico.slice(38, 41)]).toEqual([1, 2, 3]);
  expect([...ico.slice(41)]).toEqual([4, 5, 6, 7, 8]);
});
