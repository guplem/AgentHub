// The kinds of image in an icon file of a Mac that hold a PNG, by size.
const kinds: Readonly<Record<number, string>> = {
  32: "ic11",
  64: "ic12",
  128: "ic07",
  256: "ic08",
  512: "ic09",
  1024: "ic10",
};
const headerSize = 8;

/** Builds an ICNS file that holds PNG images. */
export function buildIcns(images: readonly { size: number; png: Uint8Array }[]): Uint8Array {
  const out = new Uint8Array(images.reduce((sum, { png }) => sum + headerSize + png.length, headerSize));
  const view = new DataView(out.buffer);
  const head = (at: number, kind: string, length: number): void => {
    out.set(new TextEncoder().encode(kind), at);
    view.setUint32(at + 4, length);
  };
  head(0, "icns", out.length);
  let offset = headerSize;
  for (const { size, png } of images) {
    const kind = kinds[size];
    if (kind === undefined) throw new Error(`A Mac icon has no image of ${String(size)} pixels.`);
    head(offset, kind, headerSize + png.length);
    out.set(png, offset + headerSize);
    offset += headerSize + png.length;
  }
  return out;
}
