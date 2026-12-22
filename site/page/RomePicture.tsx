import type { ReactNode } from "react";

const center = 108;
const columns = 11;
// The base and the height of the arches of each floor, from the top one.
const floors: readonly (readonly [number, number])[] = [
  [40.5, 9],
  [54.5, 9.5],
  [72, 12.5],
];
const walls = "M44 70V22C62 17 86 15 108 15c14 0 25 1 34 2.5V31c10 1 20 2.5 30 5V70C150 75 66 75 44 70Z";
const ledges = [28.5, 42.5, 56.5];

const round = (value: number): number => Math.round(value * 10) / 10;

// A round building seen from the front: the arches get closer and narrower towards its sides.
const arches = Array.from({ length: columns }, (_, index) => {
  const angle = ((index + 0.5) / columns) * Math.PI;
  return { x: round(center - 64 * Math.cos(angle)), width: round(9.2 * Math.sin(angle) ** 0.8 + 1) };
});

const archPath = (x: number, width: number, base: number, height: number): string => {
  const radius = width / 2;
  const curve = `a${String(radius)} ${String(radius)} 0 0 1 ${String(width)} 0`;
  return `M${String(x - radius)} ${String(base)}V${String(base - height + radius)}${curve}V${String(base)}Z`;
};
const ledgePath = (y: number): string =>
  `M40 ${String(y - 1)}C66 ${String(y - 1.5)} 150 ${String(y - 1.5)} 176 ${String(y - 1)}`;

function Cypress({ at, scale = 1 }: { readonly at: string; readonly scale?: number }): ReactNode {
  return (
    <g transform={`translate(${at}) scale(${String(scale)})`}>
      <path d="M0-42C8-26 7.8-5 0 0-7.8-5-8-26 0-42Z" fill="#2a7258" />
      <path d="M0-42C8-26 7.8-5 0 0Z" fill="#1c5341" />
    </g>
  );
}

function Pine({ at, scale = 1 }: { readonly at: string; readonly scale?: number }): ReactNode {
  return (
    <g transform={`translate(${at}) scale(${String(scale)})`}>
      <path d="M-1 0-.6-28H.6L1 0Z" fill="#6b4a33" />
      <path d="M-6-29 0-23 6-29" fill="none" stroke="#6b4a33" />
      <path d="M-12-28c0-4 4-5 6-5 1-3 5-4 7-3 3-1 5 1 6 3 3 0 5 2 5 5z" fill="#2f7a5c" />
      <path d="M-12-28h24c0-1-.3-2-1-2.6-6 1.6-14 1.5-22.6.6-.3.6-.4 1.3-.4 2z" fill="#1f5f4a" />
    </g>
  );
}

// The Colosseum in the evening: Rome at first sight, also when it is small.
export function RomePicture(): ReactNode {
  return (
    <svg className="rome__picture" viewBox="0 0 240 84" aria-hidden="true">
      <defs>
        <linearGradient id="rome-sky" x2="0" y2="1">
          <stop stopColor="#fbd9b8" />
          <stop offset="1" stopColor="#fff1df" />
        </linearGradient>
        <clipPath id="rome-frame">
          <rect width="240" height="84" rx="8" />
        </clipPath>
        <clipPath id="rome-walls">
          <path d={walls} />
        </clipPath>
      </defs>
      <g clipPath="url(#rome-frame)">
        <path d="M0 0H240V84H0Z" fill="url(#rome-sky)" />
        <circle cx="188" cy="24" r="11" fill="#f6b36b" />
        <path d="M0 58C30 46 62 47 96 54s78-12 144-3v33H0Z" fill="#e9cfa6" />
        <path d="M0 66c46-9 92-6 130-3s76-2 110-5v26H0Z" fill="#c9cf9c" />
        {/* The inner wall behind the part that fell, then the outer one with its shade. */}
        <path d="M142 21c12 2 22 6 30 11v10l-30-8z" fill="#c98a55" />
        <g clipPath="url(#rome-walls)">
          <path d="M40 10H176V76H40Z" fill="#ecc08d" />
          <path d="M128 10h50v66h-50z" fill="#dfae7a" />
          <path d="M152 10h30v66h-30z" fill="#d09761" />
          {ledges.map((y) => (
            <g key={y} fill="none">
              <path d={ledgePath(y)} stroke="#f8dcb5" strokeWidth="2.2" />
              <path d={ledgePath(y + 1.7)} stroke="#b97845" strokeWidth=".8" />
            </g>
          ))}
          {arches.map(({ x, width }) => (
            <g key={x} fill={x < 128 ? "#8a5333" : "#74432a"}>
              {floors.map(([base, height]) => (
                <path key={base} d={archPath(x, width, base, height)} />
              ))}
              {x < 140 && <path d={`M${String(x - 1)} 21h2v3h-2z`} />}
            </g>
          ))}
        </g>
        <path d="M0 73c60-4 170-4 240-1v12H0z" fill="#b9c388" />
        <path d="M96 73h26c6 4 16 7 30 11H72c12-4 20-7 24-11z" fill="#f1dcb8" />
        <Pine at="204 76" />
        <Pine at="226 79" scale={0.8} />
        <Cypress at="18 77" />
        <Cypress at="32 79" scale={0.7} />
      </g>
    </svg>
  );
}
