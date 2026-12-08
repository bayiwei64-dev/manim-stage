import React from "react";
import type { AnimationType } from "../../../core";

export interface AnimArtProps {
  type: AnimationType;
  className?: string;
}

/**
 * Warm-lavender illustrated icons for all 13 animation cards in AnimationDrawer (§5.8).
 * Entrance 4 ported verbatim from `design-a/index.html` L502-505.
 */
export const AnimArt: React.FC<AnimArtProps> = ({ type, className = "" }) => {
  switch (type) {
    case "fade_in":
      return (
        <svg width="56" height="40" viewBox="0 0 56 40" className={className} aria-hidden="true">
          <rect x="8" y="8" width="16" height="24" rx="4" fill="#B9AEFF" opacity=".35" />
          <rect x="32" y="8" width="16" height="24" rx="4" fill="#7C6CF2" />
        </svg>
      );
    case "create":
      return (
        <svg width="56" height="40" viewBox="0 0 56 40" className={className} aria-hidden="true">
          <path d="M8 30C16 6 30 6 34 18" stroke="#7C6CF2" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <path d="M34 18c3 8 8 10 14 6" stroke="#CFC6FF" strokeWidth="3.5" fill="none" strokeDasharray="3 4" strokeLinecap="round" />
          <circle cx="34" cy="18" r="3.5" fill="#FFB38A" />
        </svg>
      );
    case "write":
      return (
        <svg width="56" height="40" viewBox="0 0 56 40" className={className} aria-hidden="true">
          <text x="8" y="28" fontFamily="Cambria Math, serif" fontStyle="italic" fontSize="20" fill="#7C6CF2">
            x²
          </text>
          <text x="30" y="28" fontFamily="Cambria Math, serif" fontStyle="italic" fontSize="20" fill="#CFC6FF">
            +1
          </text>
        </svg>
      );
    case "grow_from_center":
      return (
        <svg width="56" height="40" viewBox="0 0 56 40" className={className} aria-hidden="true">
          <circle cx="28" cy="20" r="5" fill="#7C6CF2" />
          <circle cx="28" cy="20" r="11" fill="none" stroke="#B9AEFF" strokeWidth="2" />
          <circle cx="28" cy="20" r="17" fill="none" stroke="#E3DEFF" strokeWidth="2" />
        </svg>
      );
    case "indicate":
      return (
        <svg width="56" height="40" viewBox="0 0 56 40" className={className} aria-hidden="true">
          <circle cx="28" cy="20" r="9" fill="#FFF4D6" stroke="#F4C04E" strokeWidth="2.6" />
          <path d="M28 4v4M28 32v4M12 20h4M40 20h4M17 9l2.5 2.5M36.5 28.5L39 31M39 9l-2.5 2.5M19.5 28.5L17 31" stroke="#E0A92A" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case "circumscribe":
      return (
        <svg width="56" height="40" viewBox="0 0 56 40" className={className} aria-hidden="true">
          <rect x="10" y="9" width="36" height="22" rx="7" fill="none" stroke="#F4C04E" strokeWidth="2.8" strokeDasharray="6 4" />
          <rect x="18" y="16" width="20" height="8" rx="3" fill="#7C6CF2" opacity=".75" />
        </svg>
      );
    case "set_color":
      return (
        <svg width="56" height="40" viewBox="0 0 56 40" className={className} aria-hidden="true">
          <circle cx="20" cy="20" r="10" fill="#7FB2FF" />
          <circle cx="36" cy="20" r="10" fill="#FFB38A" opacity=".88" />
          <path d="M24 20h8M29 17l3 3-3 3" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "scale":
      return (
        <svg width="56" height="40" viewBox="0 0 56 40" className={className} aria-hidden="true">
          <rect x="10" y="18" width="12" height="12" rx="3" fill="#CFC6FF" />
          <rect x="28" y="8" width="18" height="18" rx="4" fill="#7C6CF2" />
          <path d="M23 19l4-4M24 15h3v3" stroke="#5B48D9" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "move_to":
      return (
        <svg width="56" height="40" viewBox="0 0 56 40" className={className} aria-hidden="true">
          <circle cx="14" cy="26" r="6" fill="#CFC6FF" />
          <path d="M20 22c4-6 10-8 16-8" stroke="#7C6CF2" strokeWidth="2.4" strokeDasharray="3 3" fill="none" strokeLinecap="round" />
          <circle cx="42" cy="14" r="7" fill="#7C6CF2" />
        </svg>
      );
    case "shift":
      return (
        <svg width="56" height="40" viewBox="0 0 56 40" className={className} aria-hidden="true">
          <rect x="8" y="13" width="14" height="14" rx="4" fill="#CFC6FF" />
          <path d="M24 20h10M31 16l4 4-4 4" stroke="#5B48D9" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <rect x="37" y="13" width="14" height="14" rx="4" fill="#7C6CF2" />
        </svg>
      );
    case "set_value":
      return (
        <svg width="56" height="40" viewBox="0 0 56 40" className={className} aria-hidden="true">
          <rect x="6" y="17" width="44" height="6" rx="3" fill="#F7DE9C" />
          <rect x="6" y="17" width="30" height="6" rx="3" fill="#F4C04E" />
          <circle cx="16" cy="20" r="5" fill="#FFF4D6" stroke="#E0A92A" strokeWidth="2" opacity=".6" />
          <circle cx="38" cy="20" r="7" fill="#FFFFFF" stroke="#E0A92A" strokeWidth="2.5" />
        </svg>
      );
    case "transform_matching_tex":
      return (
        <svg width="56" height="40" viewBox="0 0 56 40" className={className} aria-hidden="true">
          <text x="6" y="25" fontFamily="Cambria Math, serif" fontStyle="italic" fontSize="15" fill="#9A8CEB">
            a²
          </text>
          <path d="M23 20h10M30 16l4 4-4 4" stroke="#FFB38A" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <text x="37" y="25" fontFamily="Cambria Math, serif" fontStyle="italic" fontSize="15" fill="#5B48D9" fontWeight="700">
            b²
          </text>
        </svg>
      );
    case "fade_out":
    default:
      return (
        <svg width="56" height="40" viewBox="0 0 56 40" className={className} aria-hidden="true">
          <rect x="8" y="8" width="16" height="24" rx="4" fill="#E06666" />
          <rect x="32" y="8" width="16" height="24" rx="4" fill="#E06666" opacity=".25" />
        </svg>
      );
  }
};
