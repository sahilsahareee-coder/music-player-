import React from "react";

const ICON_PATHS: Record<string, string | string[]> = {
  home: "M3 9.5 12 3l9 6.5V21a1 1 0 0 1-1 1h-5v-7h-6v7H4a1 1 0 0 1-1-1z",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
  playlist: "M3 6h13M3 12h13M3 18h9M17 12v7M21 10l-4 2",
  heart: "M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.6l-1-1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 21l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z",
  artist: "M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM6 21v-1a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v1",
  settings: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7.7 1.6 1.6 0 0 0-1.5 1v.2a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .4-1.8 1.6 1.6 0 0 0-1.5-1H2a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3H8a1.6 1.6 0 0 0 1-1.5V2a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8V8a1.6 1.6 0 0 0 1.5 1h.2a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z",
  back: "M15 18l-6-6 6-6",
  fwd: "M9 18l6-6-6-6",
  mic: "M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v1a7 7 0 0 1-14 0v-1M12 19v3",
  timer: "M12 22a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 10v4l2 2M9 2h6",
  wifi: "M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5h.01M2 9a15 15 0 0 1 20 0",
  shuffle: "M16 3h5v5M4 20 21 3M21 16v5h-5M15 15l6 6M4 4l5 5",
  repeat: "M17 2l4 4-4 4M3 11V9a4 4 0 0 1 4-4h14M7 22l-4-4 4-4M21 13v2a4 4 0 0 1-4 4H3",
  more: "M12 13a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM12 6a1 1 0 1 0 0-2 1 1 0 0 0 0 2zM12 20a1 1 0 1 0 0-2 1 1 0 0 0 0 2z",
  plus: "M12 5v14M5 12h14",
  trash: "M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6",
  close: "M18 6 6 18M6 6l12 12",
  copy: "M8 8h12v12H8zM4 16V4h12",
  lyrics: "M4 6h16M4 12h10M4 18h7",
  flame: "M12 2s5 4 5 9a5 5 0 0 1-10 0c0-2 1-3 1-3 0 2 2 2 2 2 1-3 2-8 2-8z",
  play: "M7 4v16l13-8z",
  pause: ["M6 4h4v16H6z", "M14 4h4v16h-4z"],
  prev: ["M19 20 9 12l10-8z", "M5 19V5"],
  nextt: ["M5 4l10 8-10 8z", "M19 5v14"],
  vol: "M11 5 6 9H2v6h4l5 4zM15.5 8.5a5 5 0 0 1 0 7M19 5a9 9 0 0 1 0 14",
  mute: ["M11 5 6 9H2v6h4l5 4z", "M23 9l-6 6", "M17 9l6 6"],
  library: "M3 4h4v16H3zM10 4h4v16h-4zM17.5 5.2l3 .8-3.5 13-3-.8z",
  album: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 13.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z",
  bell: "M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0",
  trendup: "M3 17l6-6 4 4 8-8M15 7h6v6",
  chevdown: "M6 9l6 6 6-6",
  check: "M20 6 9 17l-5-5",
  user: "M12 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM6 21v-1a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v1",
  share: "M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4",
  download: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3",
  expand: "M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7",
  compress: "M4 14h6v6M20 10h-6V4M14 10l7-7M3 21l7-7",
  sun: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42",
  moon: "M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z",
  monitor: "M2 4h20v12H2zM8 20h8M12 16v4",
  lock: "M5 11h14v10H5zM7 11V7a5 5 0 0 1 10 0v4",
  unlock: "M5 11h14v10H5zM7 11V7a5 5 0 0 1 9.9-1",
  users: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 7a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  crown: "M2 17l3-9 5 4 2-6 2 6 5-4 3 9zM4 20h16",
  qr: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h-3zM18 18h3v3h-3zM14 20h2M20 14v2",
  telegram: ["M22 2 11 13", "M22 2 15 22 11 13 2 9z"],
  youtube: ["M22 12s0-4.4-.6-6.5a2.8 2.8 0 0 0-2-2C17.3 3 12 3 12 3s-5.3 0-7.4.5a2.8 2.8 0 0 0-2 2C2 7.6 2 12 2 12s0 4.4.6 6.5a2.8 2.8 0 0 0 2 2c2.1.5 7.4.5 7.4.5s5.3 0 7.4-.5a2.8 2.8 0 0 0 2-2C22 16.4 22 12 22 12z", "M10 15.5v-7l6 3.5-6 3.5z"],
};

interface IconProps {
  name: string;
  size?: number;
  fill?: string;
  strokeWidth?: number;
  className?: string;
}

export const Icon: React.FC<IconProps> = ({
  name,
  size = 22,
  fill = "none",
  strokeWidth = 2,
  className = "",
}) => {
  const path = ICON_PATHS[name] || ICON_PATHS.home;
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill={fill}
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {Array.isArray(path) ? (
        path.map((p, i) => <path key={i} d={p} />)
      ) : (
        <path d={path} />
      )}
    </svg>
  );
};

export default Icon;
