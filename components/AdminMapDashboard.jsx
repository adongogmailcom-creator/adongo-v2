"use client";

import React, { useEffect, useState } from "react";

const CENTER = { x: 50, y: 50 };
const RADIUS = 16; // लगभग 200m जियो-फ़ेंस रेडियस (मैप स्केल पर)

// सड़कों के वेपॉइंट्स (roads along movement)
const ROAD_PATHS = [
  [
    { x: 6, y: 22 },
    { x: 25, y: 22 },
    { x: 25, y: 50 },
    { x: 50, y: 50 },
    { x: 76, y: 50 },
    { x: 94, y: 50 },
  ],
  [
    { x: 12, y: 84 },
    { x: 25, y: 84 },
    { x: 25, y: 50 },
    { x: 50, y: 50 },
    { x: 50, y: 16 },
    { x: 88, y: 16 },
  ],
  [
    { x: 88, y: 82 },
    { x: 76, y: 82 },
    { x: 76, y: 50 },
    { x: 50, y: 50 },
    { x: 50, y: 88 },
  ],
  [
    { x: 10, y: 50 },
    { x: 25, y: 50 },
    { x: 50, y: 50 },
    { x: 76, y: 50 },
    { x: 76, y: 24 },
    { x: 90, y: 24 },
  ],
  [
    { x: 50, y: 8 },
    { x: 50, y: 50 },
    { x: 76, y: 50 },
    { x: 76, y: 78 },
    { x: 42, y: 78 },
  ],
  [
    { x: 18, y: 12 },
    { x: 18, y: 50 },
    { x: 50, y: 50 },
    { x: 50, y: 74 },
    { x: 82, y: 74 },
  ],
];

function createInitialScreens() {
  return ROAD_PATHS.map((path, index) => ({
    id: `SCR-${101 + index}`,
    label: `ADONGO-${101 + index}`,
    pathIndex: index,
    segmentIndex: 0,
    x: path[0].x,
    y: path[0].y,
    direction: 1,
    speed: 0.45 + (index % 3) * 0.12,
  }));
}

function isInsideGeoFence(x, y) {
  const dx = x - CENTER.x;
  const dy = y - CENTER.y;
  return Math.sqrt(dx * dx + dy * dy) <= RADIUS;
}

export default function AdminMapDashboard() {
  const [screens, setScreens] = useState(createInitialScreens);

  useEffect(() => {
    const timer = setInterval(() => {
      setScreens((prev) =>
        prev.map((scr) => {
          const path = ROAD_PATHS[scr.pathIndex];
          const nextSeg = scr.segmentIndex + scr.direction;

          // यदि सड़क के छोर पर पहुँच जाए तो दिशा पलट दें
          if (nextSeg < 0 || nextSeg >= path.length) {
            const reversedDir = -scr.direction;
            const safeSeg = Math.max(0, Math.min(path.length - 1, scr.segmentIndex + reversedDir));
            return {
              ...scr,
              direction: reversedDir,
              segmentIndex: safeSeg,
            };
          }

          const target = path[nextSeg];
          const dx = target.x - scr.x;
          const dy = target.y - scr.y;
          const dist = Math.hypot(dx, dy);

          if (dist <= scr.speed) {
            return {
              ...scr,
              x: target.x,
              y: target.y,
              segmentIndex: nextSeg,
            };
          }

          return {
            ...scr,
            x: scr.x + (dx / dist) * scr.speed,
            y: scr.y + (dy / dist) * scr.speed,
          };
        })
      );
    }, 50);

    return () => clearInterval(timer);
  }, []);

  const activeInsideCount = screens.filter((s) => isInsideGeoFence(s.x, s.y)).length;

  return (
    <div className="w-full rounded-xl border border-slate-700 bg-slate-900 p-4 text-slate-100 shadow-lg">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-white">
            Live City Map Geo-Fence Simulation
          </h2>
          <p className="text-xs text-slate-400">
            India Gate 200m Geo-Fence Zone • Road-snapped LED Screens
          </p>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span className="rounded-full bg-emerald-500/20 px-2.5 py-1 text-emerald-300 border border-emerald-500/40">
            Inside Zone (Green): {activeInsideCount}
          </span>
          <span className="rounded-full bg-sky-500/20 px-2.5 py-1 text-sky-300 border border-sky-500/40">
            Outside Zone (Blue): {screens.length - activeInsideCount}
          </span>
        </div>
      </div>

      <div className="relative h-80 w-full overflow-hidden rounded-lg border border-slate-700 bg-slate-950">
        <svg viewBox="0 0 100 100" className="h-full w-full">
          {/* शहरी ब्लॉक बैकग्राउंड */}
          <rect x="0" y="0" width="100" height="100" fill="#0b1220" />

          {/* मुख्य सड़कें */}
          {ROAD_PATHS.map((path, idx) => {
            const points = path.map((p) => `${p.x},${p.y}`).join(" ");
            return (
              <polyline
                key={idx}
                points={points}
                fill="none"
                stroke="#334155"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          })}

          {/* सड़क के बीच की सफ़ेद/स्लेट लाइन */}
          {ROAD_PATHS.map((path, idx) => {
            const points = path.map((p) => `${p.x},${p.y}`).join(" ");
            return (
              <polyline
                key={`center-${idx}`}
                points={points}
                fill="none"
                stroke="#64748b"
                strokeWidth="0.45"
                strokeDasharray="1.5 1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            );
          })}

          {/* 200m Geo-Fence सर्कल */}
          <circle
            cx={CENTER.x}
            cy={CENTER.y}
            r={RADIUS}
            fill="rgba(16, 185, 129, 0.12)"
            stroke="#10b981"
            strokeWidth="0.9"
            strokeDasharray="2 1.5"
          />

          {/* इंडिया गेट सेंटर मार्कर */}
          <circle cx={CENTER.x} cy={CENTER.y} r="1.8" fill="#f59e0b" />
          <text
            x={CENTER.x}
            y={CENTER.y - 3.2}
            textAnchor="middle"
            fill="#fde68a"
            fontSize="3.2"
            fontWeight="bold"
          >
            India Gate (200m)
          </text>

          {/* सड़कों पर चलती हुई डिजिटल स्क्रीन्स */}
          {screens.map((scr) => {
            const inside = isInsideGeoFence(scr.x, scr.y);
            const fillColor = inside ? "#22c55e" : "#3b82f6";
            const strokeColor = inside ? "#bbf7d0" : "#bfdbfe";

            return (
              <g key={scr.id} transform={`translate(${scr.x}, ${scr.y})`}>
                <rect
                  x="-3.6"
                  y="-2.1"
                  width="7.2"
                  height="4.2"
                  rx="0.8"
                  fill={fillColor}
                  stroke={strokeColor}
                  strokeWidth="0.55"
                />
                <text
                  x="0"
                  y="-3.1"
                  textAnchor="middle"
                  fill={inside ? "#86efac" : "#93c5fd"}
                  fontSize="2.3"
                  fontWeight="600"
                >
                  {scr.label}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}