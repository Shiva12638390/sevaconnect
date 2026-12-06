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
        <div className="pointer-events-none -z-30 blur-[2px] absolute inset-0 overflow-hidden">
          <div className="animate-shimmer-slide absolute inset-0 aspect-square h-full rounded-none">
            <div className="animate-spin-around absolute -inset-full w-auto [background:conic-gradient(from_calc(270deg-(var(--spread)*0.5)),transparent_0,var(--shimmer-color)_var(--spread),transparent_var(--spread))]" />
          </div>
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
