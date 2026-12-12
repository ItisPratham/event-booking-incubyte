import { Ticket } from "lucide-react";
export function Brand() {
  return (
    <span className="brand">
      <Ticket size={32} strokeWidth={2.6} />
      offbeat
    </span>
  );
}

const inks = [
  ["#5134da", "#ffa583", "#f7f3d7", "#211a46"],
  ["#ff6037", "#202342", "#ffd95c", "#f6eeda"],
  ["#f9b3db", "#ee481b", "#331556", "#fff4e6"],
  ["#bce79e", "#0c5543", "#e9f7ce", "#0e272c"],
  ["#f8cd46", "#231e47", "#f76341", "#fffcec"],
  ["#1d47bf", "#a8eae4", "#f35d3c", "#fbebbd"],
];

// A small set of original screen-print motifs. A show's code keeps its cover stable.
export function Poster({ code }: { code: string }) {
  const presets = ["JAZZ", "DESIGN", "INDIE", "TECH", "COMEDY", "RUN"];
  const index = presets.includes(code)
    ? presets.indexOf(code)
    : Array.from(code).reduce((n, c) => n + c.charCodeAt(0), 0) % inks.length;
  const [paper, ink, accent, dark] = inks[index];
  const rays = Array.from({ length: 32 }, (_, i) => i);
  return (
    <svg
      className="poster"
      viewBox="0 0 400 180"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden
    >
      <rect width="400" height="180" fill={paper} />
      {index === 0 && (
        <g>
          <circle cx="264" cy="90" r="138" fill={dark} />
          {rays.map((i) => (
            <circle
              key={i}
              cx="264"
              cy="90"
              r={54 + i * 2.6}
              stroke={paper}
              strokeWidth=".9"
              fill="none"
            />
          ))}
          <circle cx="264" cy="90" r="50" fill={ink} />
          <circle cx="264" cy="90" r="9" fill={dark} />
          <path d="M0 180Q85 110 172 138T400 146V180" fill={ink} />
          <path
            d="M95 20Q94 91 29 92Q94 91 95 161Q98 93 162 92Q98 88 95 20"
            fill={accent}
          />
        </g>
      )}
      {index === 1 && (
        <g transform="translate(210 94) rotate(-23)">
          {rays.slice(0, 12).map((i) => (
            <rect
              key={i}
              x={-185 + i * 14}
              y={-145 + i * 11}
              width={340 - i * 26}
              height={285 - i * 21}
              fill={i % 2 ? ink : dark}
            />
          ))}
          <circle r="40" fill={accent} />
        </g>
      )}
      {index === 2 && (
        <g>
          <circle cx="252" cy="92" r="85" fill={ink} />
          {rays.slice(0, 12).map((i) => (
            <path
              key={i}
              d={
                "M-10 " +
                (50 + i * 9) +
                " Q100 " +
                (150 + i * 9) +
                " 223 " +
                (76 + i * 10) +
                " T430 " +
                (80 + i * 8)
              }
              fill="none"
              stroke={dark}
              strokeWidth="4"
            />
          ))}
          <path d="M0 135Q95 85 228 151T400 99V180H0Z" fill={accent} />
        </g>
      )}
      {index === 3 && (
        <g transform="translate(230 96)">
          {rays.map((i) => (
            <ellipse
              key={i}
              rx={154 - i * 2}
              ry={72 - i}
              fill="none"
              stroke={i % 4 ? ink : dark}
              strokeWidth="2"
              transform={"rotate(" + i * 5 + ")"}
            />
          ))}
        </g>
      )}
      {index === 4 && (
        <g transform="translate(228 90) rotate(-12)">
          {rays.slice(0, 16).map((i) => (
            <ellipse
              key={i}
              cy="-77"
              rx="23"
              ry="57"
              transform={"rotate(" + i * 22.5 + ")"}
              fill={accent}
            />
          ))}
          <circle r="72" fill={paper} />
          <g fill={ink}>
            <ellipse cx="-22" cy="-18" rx="9" ry="19" />
            <ellipse cx="22" cy="-18" rx="9" ry="19" />
          </g>
          <path d="M-45 8Q0 90 45 8" stroke={ink} strokeWidth="9" fill="none" />
        </g>
      )}
      {index === 5 && (
        <g>
          <circle cx="82" cy="110" r="68" fill={accent} />
          {rays.slice(0, 18).map((i) => (
            <path
              key={i}
              d={
                "M-20 " +
                (120 + i * 8) +
                " Q220 " +
                (225 + i * 8) +
                " 229 " +
                (-15 + i * 8) +
                " T440 " +
                (25 + i * 9)
              }
              fill="none"
              stroke={i < 9 ? dark : ink}
              strokeWidth="5"
            />
          ))}
        </g>
      )}
    </svg>
  );
}
