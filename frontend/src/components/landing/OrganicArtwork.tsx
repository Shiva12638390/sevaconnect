import React from "react";

type ArtworkVariant = "mission" | "workflow" | "impact";

export function OrganicArtwork({ variant }: { variant: ArtworkVariant }) {
  if (variant === "mission") {
    return (
      <div className="relative mx-auto aspect-square w-full max-w-[440px]">
        <div className="organic-mask-leaf relative h-full w-full overflow-hidden border border-border/80 bg-gradient-to-br from-sage-100 via-cream-100 to-ngo-100 shadow-lg dark:from-ngo-900 dark:via-ngo-950 dark:to-sage-800/60">
          <svg
            viewBox="0 0 420 420"
            className="h-full w-full"
            role="img"
            aria-label="Illustration of local neighborhood relief pathways and tree canopy"
          >
            <defs>
              <linearGradient id="sunWash" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="currentColor" stopOpacity="0.18" />
                <stop offset="100%" stopColor="currentColor" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            <circle cx="290" cy="110" r="64" className="text-amber-500/30 dark:text-amber-300/20" fill="currentColor" />
            <path
              d="M0 295 Q110 235 215 275 T420 250 L420 420 L0 420 Z"
              className="text-ngo-600/25 dark:text-ngo-400/20"
              fill="currentColor"
            />
            <path
              d="M0 345 Q130 300 255 335 T420 315 L420 420 L0 420 Z"
              className="text-ngo-700/40 dark:text-ngo-500/30"
              fill="currentColor"
            />
            <path
              d="M95 270 C145 205 225 220 278 165"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeDasharray="6 6"
              className="text-primary"
            />
            <g className="text-primary">
              <circle cx="95" cy="270" r="9" fill="currentColor" />
              <circle cx="95" cy="270" r="18" fill="none" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" />
              <circle cx="192" cy="214" r="7" fill="currentColor" />
              <circle cx="278" cy="165" r="10" fill="currentColor" />
              <circle cx="278" cy="165" r="22" fill="none" stroke="currentColor" strokeOpacity="0.3" strokeWidth="1.5" />
            </g>
            <path
              d="M170 115 C195 75 245 78 242 128 C215 142 180 135 170 115 Z"
              fill="url(#sunWash)"
              className="text-primary"
            />
          </svg>
        </div>
        <div
          aria-hidden="true"
          className="organic-mask-pebble absolute -bottom-3 -right-3 -z-10 h-32 w-32 bg-secondary/80 dark:bg-ngo-800/40"
        />
      </div>
    );
  }

  if (variant === "workflow") {
    return (
      <div className="relative mx-auto aspect-square w-full max-w-[440px]">
        <div className="organic-mask-pebble relative h-full w-full overflow-hidden border border-border/80 bg-gradient-to-tr from-cream-200 via-cream-50 to-sage-100 shadow-lg dark:from-ngo-950 dark:via-ngo-900 dark:to-ngo-800/70">
          <svg
            viewBox="0 0 420 420"
            className="h-full w-full"
            role="img"
            aria-label="Illustration of offline signed QR volunteer pass and shift geofence"
          >
            <circle cx="210" cy="210" r="145" fill="none" stroke="currentColor" strokeOpacity="0.16" strokeWidth="1.5" className="text-primary" />
            <circle cx="210" cy="210" r="105" fill="none" stroke="currentColor" strokeOpacity="0.24" strokeDasharray="5 7" strokeWidth="1.5" className="text-primary" />
            <rect x="115" y="102" width="190" height="216" rx="28" className="fill-card stroke-border" strokeWidth="2" />
            <rect x="145" y="138" width="130" height="106" rx="16" className="fill-secondary/70 dark:fill-ngo-800/60" />
            <g className="text-primary" fill="currentColor">
              <rect x="165" y="156" width="26" height="26" rx="4" />
              <rect x="229" y="156" width="26" height="26" rx="4" />
              <rect x="165" y="200" width="26" height="26" rx="4" />
              <rect x="200" y="164" width="20" height="10" rx="2" fillOpacity="0.6" />
              <rect x="200" y="185" width="55" height="9" rx="2" fillOpacity="0.5" />
              <rect x="202" y="204" width="24" height="22" rx="3" fillOpacity="0.75" />
              <rect x="234" y="204" width="21" height="22" rx="3" fillOpacity="0.45" />
            </g>
            <rect x="145" y="264" width="84" height="10" rx="5" className="fill-primary/40" />
            <rect x="145" y="284" width="125" height="8" rx="4" className="fill-muted-foreground/30" />
          </svg>
        </div>
        <div
          aria-hidden="true"
          className="organic-mask-leaf absolute -left-4 -top-3 -z-10 h-28 w-28 bg-sage-200/70 dark:bg-ngo-800/40"
        />
      </div>
    );
  }

  return (
    <div className="relative mx-auto aspect-square w-full max-w-[440px]">
      <div className="organic-mask-arch relative h-full w-full overflow-hidden border border-border/80 bg-gradient-to-b from-ngo-100 via-cream-100 to-sage-100 shadow-lg dark:from-ngo-900 dark:via-ngo-950 dark:to-sage-800/50">
        <svg
          viewBox="0 0 420 420"
          className="h-full w-full"
          role="img"
          aria-label="Illustration of verified volunteer impact curves and milestones"
        >
          <path
            d="M45 310 C115 295 145 215 210 220 C275 225 305 130 375 112"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            className="text-primary"
          />
          <path
            d="M45 310 C115 295 145 215 210 220 C275 225 305 130 375 112 L375 350 L45 350 Z"
            fill="currentColor"
            className="text-primary/15"
          />
          <g className="text-primary" fill="currentColor">
            <circle cx="110" cy="272" r="7" />
            <circle cx="210" cy="220" r="8" />
            <circle cx="312" cy="148" r="9" />
            <circle cx="375" cy="112" r="11" />
          </g>
          <g transform="translate(82 78)">
            <rect x="0" y="0" width="166" height="68" rx="18" className="fill-card stroke-border" strokeWidth="1.5" />
            <circle cx="32" cy="34" r="14" className="fill-secondary dark:fill-ngo-800" />
            <path d="M26 34 L31 39 L40 29" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-primary" />
            <rect x="58" y="21" width="82" height="9" rx="4.5" className="fill-foreground/70" />
            <rect x="58" y="38" width="58" height="7" rx="3.5" className="fill-muted-foreground/50" />
          </g>
        </svg>
      </div>
    </div>
  );
}
