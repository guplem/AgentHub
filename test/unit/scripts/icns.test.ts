import { expect, test } from "bun:test";
import { buildIcns } from "../../../scripts/lib/icns.ts";

test("an icon file for a Mac names each size and its own length", () => {
  const file = buildIcns([
    { size: 128, png: new Uint8Array([1, 2, 3]) },
    { size: 1024, png: new Uint8Array([4]) },
  ]);
  const text = new TextDecoder("latin1").decode(file);
  const view = new DataView(file.buffer);
  expect(text.slice(0, 4)).toBe("icns");
  expect(view.getUint32(4)).toBe(file.length);
  expect(text.slice(8, 12)).toBe("ic07");
  expect(view.getUint32(12)).toBe(11);
  expect(text.slice(19, 23)).toBe("ic10");
  expect(file.length).toBe(8 + 11 + 9);
});
