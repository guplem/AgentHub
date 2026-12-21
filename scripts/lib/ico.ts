const headerSize = 6;
const entrySize = 16;

/** Builds an ICO file that holds PNG-compressed images. */
export function buildIco(images: readonly { size: number; png: Uint8Array }[]): Uint8Array {
  const dataSize = images.reduce((sum, image) => sum + image.png.length, 0);
  const out = new Uint8Array(headerSize + entrySize * images.length + dataSize);
  const view = new DataView(out.buffer);
  view.setUint16(0, 0, true);
  view.setUint16(2, 1, true);
  view.setUint16(4, images.length, true);
  let offset = headerSize + entrySize * images.length;
  images.forEach((image, index) => {
    const at = headerSize + entrySize * index;
    const side = image.size >= 256 ? 0 : image.size;
    view.setUint8(at, side);
    view.setUint8(at + 1, side);
    view.setUint8(at + 2, 0);
    view.setUint8(at + 3, 0);
    view.setUint16(at + 4, 1, true);
    view.setUint16(at + 6, 32, true);
    view.setUint32(at + 8, image.png.length, true);
    view.setUint32(at + 12, offset, true);
    out.set(image.png, offset);
    offset += image.png.length;
  });
  return out;
}
