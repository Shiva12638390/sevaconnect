import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";
import { cn } from "@/lib/utils";
import { Spinner } from "@/components/ui/spinner";

export const buttonVariants = cva(
  "relative inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-full border font-semibold outline-none transition-all duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-100 disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-500 dark:disabled:border-white/15 dark:disabled:bg-white/10 dark:disabled:text-slate-400 hover:-translate-y-0.5 active:scale-[0.97]",
  {
    defaultVariants: {
      size: "default",
      variant: "default"
    },
    variants: {
      size: {
        default: "h-10 px-5 text-sm",
        lg: "h-11 px-6 text-sm",
        sm: "h-8 px-3.5 text-xs",
        xl: "h-12 px-7 text-base",
        icon: "h-10 w-10",
        "icon-sm": "h-8 w-8"
      },
      variant: {
        default:
          "border-[#0A5C53] bg-[#0A5C53] text-white shadow-sm hover:bg-[#084741] dark:border-[#3FBFAD] dark:bg-[#3FBFAD] dark:text-[#06201C] dark:hover:bg-[#52D1BF]",
        destructive:
          "border-rose-700 bg-rose-700 text-white shadow-sm hover:bg-rose-800 dark:border-rose-600 dark:bg-rose-700 dark:text-white dark:hover:bg-rose-800",
        ghost: "border-transparent text-foreground hover:bg-muted",
        link: "border-transparent text-primary underline-offset-4 hover:underline",
        outline: "border-border bg-card text-foreground hover:bg-muted",
        secondary: "border-transparent bg-secondary text-secondary-foreground hover:bg-secondary/80"
      }
    }
  }
);

export interface ButtonProps extends useRender.ComponentProps<"button"> {
  variant?: VariantProps<typeof buttonVariants>["variant"];
  size?: VariantProps<typeof buttonVariants>["size"];
  loading?: boolean;
}

export function Button({
  className,
  variant,
  size,
  render,
  children,
  loading = false,
  disabled: disabledProp,
  ...props
}: ButtonProps): React.ReactElement {
  const isDisabled = Boolean(loading || disabledProp);
  const typeValue: React.ButtonHTMLAttributes<HTMLButtonElement>["type"] = render
    ? undefined
    : "button";

  const defaultProps = {
    children: (
      <>
        <span className={loading ? "opacity-0" : "inline-flex items-center gap-2"}>{children}</span>
        {loading && (
          <Spinner
            className="pointer-events-none absolute h-4 w-4"
            data-slot="button-loading-indicator"
          />
        )}
      </>
    ),
    className: cn(buttonVariants({ className, size, variant })),
    "aria-disabled": loading || undefined,
    "data-loading": loading ? "" : undefined,
    "data-slot": "button",
    disabled: isDisabled,
    type: typeValue
  };

  return useRender({
    defaultTagName: "button",
    props: mergeProps<"button">(defaultProps, props),
    render
  });
}
