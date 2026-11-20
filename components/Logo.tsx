import React from "react";
import Image from "next/image";

interface LogoProps {
  size?: number;
  className?: string;
  glow?: boolean;
  rounded?: string;
}

export const Logo: React.FC<LogoProps> = ({
  size = 36,
  className = "",
  glow = false,
  rounded = "rounded-xl",
}) => {
  return (
    <span
      className={`relative inline-grid place-items-center shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      {glow && (
        <span
          className={`absolute inset-0 ${rounded} bg-accent/40 blur-lg animate-pulse-glow`}
          aria-hidden="true"
        />
      )}
      <img
        src="/logo.png"
        alt="Chill Music"
        width={size}
        height={size}
        className={`relative w-full h-full object-contain ${rounded} shadow-lg shadow-accent/25`}
      />
    </span>
  );
};

export default Logo;
