// The QR code of an address, as one SVG path, so a phone can scan it. Adapted from Eva
// (`guplem/eva`, `src/frontends/web/client/qr-code.ts`).
import { encode } from "uqr";

// Scanners need a light border of 4 modules around the code.
const quietBorder = 4;

export function qrCodeShape(text: string): { readonly size: number; readonly path: string } {
  const code = encode(text, { border: quietBorder });
  let path = "";
  code.data.forEach((row, y) => {
    row.forEach((dark, x) => {
      if (dark) path += `M${String(x)} ${String(y)}h1v1h-1z`;
    });
  });
  return { size: code.size, path };
}
