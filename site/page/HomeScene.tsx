import type { ReactNode } from "react";

// The computer awake at home, and the phone far away. The dots travel between them.
const dots = [
  [306, 150],
  [338, 128],
  [372, 114],
  [408, 110],
] as const;

export function HomeScene(): ReactNode {
  return (
    <svg className="home" viewBox="0 0 620 390" aria-hidden="true">
      <circle className="home__sun" cx="372" cy="250" r="118" />
      <path className="home__ground" d="M0 344c110-26 240-18 330-8s190 10 290-10v64H0z" />
      <g>
        <path className="home__wall" d="M46 158h238v186H46z" />
        <path
          className="home__roof"
          d="M222 62h30v60h-30zM24 172a10 10 0 0 1-6-18L158 48a12 12 0 0 1 14 0l140 106a10 10 0 0 1-6 18z"
        />
        <path className="home__light" d="M66 190h198v154H66z" />
        <path className="home__wood" d="M80 288h170v9H80zM94 297h9v47h-9zM227 297h9v47h-9z" />
        <path className="home__dark" d="M157 268h22l6 20h-34z" />
        <rect className="home__dark" x="112" y="198" width="112" height="74" rx="10" />
        <rect className="home__screen" x="119" y="205" width="98" height="60" rx="5" />
        <path
          className="home__roof"
          d="M150 219h36a8 8 0 0 1 8 8v14a8 8 0 0 1-8 8h-18l-11 9v-9h-7a8 8 0 0 1-8-8v-14a8 8 0 0 1 8-8z"
        />
        <g className="home__screen">
          <circle cx="157" cy="234" r="3" />
          <circle cx="168" cy="234" r="3" />
          <circle cx="179" cy="234" r="3" />
        </g>
        <path
          className="home__leaf"
          d="M242 274c-14-4-14-18-8-24 8 4 11 12 8 24zM243 274c-1-14 7-22 15-22 2 12-4 20-15 22z"
        />
        <path className="home__pot" d="M234 273h17l-3 15h-11z" />
        <path
          className="home__cat"
          d="M116 344c-4-18 8-29 24-29 10 0 15 4 19 8l1-12 8 7h7l8-7v18c0 9-7 15-16 15z"
        />
      </g>
      <g className="home__dots">
        {dots.map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="6" />
        ))}
      </g>
      <g transform="rotate(5 510 200)">
        <rect className="home__dark" x="438" y="44" width="152" height="308" rx="28" />
        <rect className="home__page" x="446" y="52" width="136" height="292" rx="21" />
        <rect className="home__mine" x="478" y="152" width="92" height="42" rx="13" />
        <rect className="home__theirs" x="458" y="206" width="104" height="60" rx="13" />
        <rect className="home__file" x="458" y="278" width="78" height="30" rx="11" />
        <g className="home__words">
          <path d="M490 166h66M490 180h44" stroke="var(--agent-blue-bg)" />
          <path d="M471 222h76M471 236h64M471 250h40" stroke="var(--border-strong)" />
          <path d="M471 293h50" stroke="var(--agent-blue-ink)" />
        </g>
      </g>
    </svg>
  );
}
