import React from "react";
import type { ObjectType } from "../../../core";

export interface BlockArtProps {
  type: ObjectType;
  /** Visual scale preset: lg (drawer 2-col), sm (AllBlocks 5-col), xs (mini icons / chips). */
  size?: "lg" | "sm" | "xs";
  className?: string;
}

const SCALE_MAP: Record<"lg" | "sm" | "xs", number> = {
  lg: 1,
  sm: 0.72,
  xs: 0.42,
};

/**
 * Bespoke warm-pastel SVG block illustrations ported from `design-a/index.html` `ART` (§5.7).
 */
export const BlockArt: React.FC<BlockArtProps> = ({
  type,
  size = "lg",
  className = "",
}) => {
  const s = SCALE_MAP[size];

  switch (type) {
    case "math_tex":
      return (
        <svg
          width={Math.round(74 * s)}
          height={Math.round(40 * s)}
          viewBox="0 0 74 40"
          className={className}
          aria-hidden="true"
        >
          <text
            x="37"
            y="28"
            textAnchor="middle"
            fontFamily="Cambria Math, Times New Roman, serif"
            fontStyle="italic"
            fontSize="24"
            fill="#5B48D9"
          >
            ∫ x² dx
          </text>
        </svg>
      );
    case "text":
      return (
        <svg
          width={Math.round(60 * s)}
          height={Math.round(40 * s)}
          viewBox="0 0 60 40"
          className={className}
          aria-hidden="true"
        >
          <text
            x="30"
            y="29"
            textAnchor="middle"
            fontFamily="Georgia, serif"
            fontWeight="700"
            fontSize="26"
            fill="#C2622F"
          >
            Aa
          </text>
          <rect x="12" y="33" width="36" height="3" rx="1.5" fill="#FFB38A" />
        </svg>
      );
    case "axes":
      return (
        <svg
          width={Math.round(60 * s)}
          height={Math.round(46 * s)}
          viewBox="0 0 60 46"
          fill="none"
          stroke="#2E9E7A"
          strokeWidth="2.4"
          strokeLinecap="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M8 34h46M20 6v38" />
          <path d="M50 30l4 4-4 4M16 10l4-4 4 4" />
          <path d="M32 32v4M44 32v4M18 22h4" strokeWidth="1.8" opacity=".6" />
        </svg>
      );
    case "function_plot":
      return (
        <svg
          width={Math.round(62 * s)}
          height={Math.round(46 * s)}
          viewBox="0 0 62 46"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <path
            d="M6 8C16 44 46 44 56 8"
            stroke="#3E7EE0"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      );
    case "area":
      return (
        <svg
          width={Math.round(62 * s)}
          height={Math.round(46 * s)}
          viewBox="0 0 62 46"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <path
            d="M18 26 Q31 46 44 26 V40 H18z"
            fill="#7FB2FF"
            opacity=".75"
          />
          <path
            d="M6 6C16 46 46 46 56 6"
            stroke="#3E7EE0"
            strokeWidth="2.6"
            strokeLinecap="round"
          />
          <path
            d="M4 40h54"
            stroke="#9DB7DE"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
      );
    case "value_tracker":
      return (
        <svg
          width={Math.round(62 * s)}
          height={Math.round(30 * s)}
          viewBox="0 0 62 30"
          className={className}
          aria-hidden="true"
        >
          <rect x="4" y="12" width="54" height="6" rx="3" fill="#F7DE9C" />
          <rect x="4" y="12" width="34" height="6" rx="3" fill="#F4C04E" />
          <circle
            cx="38"
            cy="15"
            r="9"
            fill="#fff"
            stroke="#E0A92A"
            strokeWidth="2.5"
          />
        </svg>
      );
    case "dot":
      return (
        <svg
          width={Math.round(40 * s)}
          height={Math.round(40 * s)}
          viewBox="0 0 40 40"
          className={className}
          aria-hidden="true"
        >
          <circle cx="20" cy="20" r="12" fill="#F8B4B4" />
          <circle cx="20" cy="20" r="7" fill="#E05555" />
        </svg>
      );
    case "line":
      return (
        <svg
          width={Math.round(50 * s)}
          height={Math.round(40 * s)}
          viewBox="0 0 50 40"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <path
            d="M6 34L44 6"
            stroke="#D8A12A"
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray="6 5"
          />
          <circle cx="25" cy="20" r="4" fill="#E05555" />
        </svg>
      );
    case "circle":
      return (
        <svg
          width={Math.round(40 * s)}
          height={Math.round(40 * s)}
          viewBox="0 0 40 40"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <circle cx="20" cy="20" r="13" stroke="#2E9E7A" strokeWidth="3" />
        </svg>
      );
    case "rectangle":
      return (
        <svg
          width={Math.round(46 * s)}
          height={Math.round(36 * s)}
          viewBox="0 0 46 36"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <rect
            x="6"
            y="6"
            width="34"
            height="24"
            rx="4"
            stroke="#7C6CF2"
            strokeWidth="3"
          />
        </svg>
      );
    case "arrow":
      return (
        <svg
          width={Math.round(48 * s)}
          height={Math.round(30 * s)}
          viewBox="0 0 48 30"
          fill="none"
          stroke="#C2622F"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M6 15h34M32 7l8 8-8 8" />
        </svg>
      );
    case "brace":
      return (
        <svg
          width={Math.round(48 * s)}
          height={Math.round(34 * s)}
          viewBox="0 0 48 34"
          fill="none"
          className={className}
          aria-hidden="true"
        >
          <path
            d="M6 8c0 8 4 8 18 8s18 0 18-8M24 16v8"
            stroke="#3E7EE0"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
      );
    case "number_line":
      return (
        <svg
          width={Math.round(54 * s)}
          height={Math.round(30 * s)}
          viewBox="0 0 54 30"
          fill="none"
          stroke="#2E9E7A"
          strokeWidth="2.6"
          strokeLinecap="round"
          className={className}
          aria-hidden="true"
        >
          <path d="M4 15h46" />
          <path d="M12 10v10M22 10v10M32 10v10M42 10v10" strokeWidth="2" />
        </svg>
      );
    case "surrounding_rectangle":
    default:
      return (
        <svg
          width={Math.round(54 * s)}
          height={Math.round(34 * s)}
          viewBox="0 0 54 34"
          className={className}
          aria-hidden="true"
        >
          <rect
            x="5"
            y="5"
            width="44"
            height="24"
            rx="6"
            fill="none"
            stroke="#F4C04E"
            strokeWidth="3"
          />
          <text
            x="27"
            y="22"
            textAnchor="middle"
            fontFamily="Cambria Math, serif"
            fontStyle="italic"
            fontSize="14"
            fill="#8A6410"
          >
            a+b
          </text>
        </svg>
      );
  }
};
