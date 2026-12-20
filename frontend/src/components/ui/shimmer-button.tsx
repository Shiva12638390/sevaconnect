import React, { type ComponentPropsWithoutRef, type CSSProperties } from "react";
import { cn } from "@/lib/utils";

export interface ShimmerButtonProps extends ComponentPropsWithoutRef<"button"> {
  shimmerColor?: string;
  shimmerSize?: string;
  borderRadius?: string;
  shimmerDuration?: string;
  background?: string;
  className?: string;
  children?: React.ReactNode;
}

export const ShimmerButton = React.forwardRef<HTMLButtonElement, ShimmerButtonProps>(
  (
    {
      shimmerColor = "#fb923c",
      shimmerSize = "0.08em",
      shimmerDuration = "2.8s",
      borderRadius = "9999px",
      background = "#0f766e",
      className,
      children,
      ...props
    },
    ref
  ) => {
    return (
      <button
        style={
          {
            "--spread": "90deg",
            "--shimmer-color": shimmerColor,
            "--radius": borderRadius,
            "--speed": shimmerDuration,
            "--cut": shimmerSize,
            "--bg": background
          } as CSSProperties
        }
        className={cn(
          "group relative z-0 flex cursor-pointer items-center justify-center overflow-hidden [border-radius:var(--radius)] border border-white/15 px-6 py-3 whitespace-nowrap text-white [background:var(--bg)]",
          "transform-gpu transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]",
          className
        )}
        ref={ref}
        {...props}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -z-30 overflow-hidden [border-radius:var(--radius)]"
        >
          <div
            className="h-full w-full animate-shimmer [animation-duration:var(--speed)]"
            style={{
              background:
                "linear-gradient(110deg, transparent 20%, var(--shimmer-color) 50%, transparent 80%)"
            }}
          />
        </div>
        {children}
        <div
          className={cn(
            "pointer-events-none absolute inset-0 h-full w-full rounded-[inherit] shadow-[inset_0_-8px_10px_#ffffff1f] transition-all duration-300",
            "group-hover:shadow-[inset_0_-6px_12px_#ffffff36] group-active:shadow-[inset_0_-10px_12px_#ffffff36]"
          )}
        />
        <div className="pointer-events-none absolute inset-[var(--cut)] -z-20 [border-radius:var(--radius)] [background:var(--bg)]" />
      </button>
    );
  }
);

ShimmerButton.displayName = "ShimmerButton";
