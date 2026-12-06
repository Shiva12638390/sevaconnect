import { Select as SelectPrimitive } from "@base-ui/react/select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import type * as React from "react";
import { cn } from "@/lib/utils";

export const Select: typeof SelectPrimitive.Root = SelectPrimitive.Root;

export function SelectTrigger({
  className,
  children,
  ...props
}: SelectPrimitive.Trigger.Props): React.ReactElement {
  return (
    <SelectPrimitive.Trigger
      className={cn(
        "group inline-flex h-10 w-full min-w-0 select-none items-center justify-between gap-2 rounded-xl border border-slate-300 bg-white px-3 text-left text-xs font-medium text-slate-900 shadow-sm outline-none transition-[border-color,box-shadow,background-color] duration-150",
        "hover:border-slate-400 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-slate-600",
        "focus-visible:border-teal-600 focus-visible:ring-2 focus-visible:ring-teal-600/25 dark:focus-visible:border-teal-400 dark:focus-visible:ring-teal-400/25",
        "data-[popup-open]:border-teal-600 data-[popup-open]:ring-2 data-[popup-open]:ring-teal-600/25 dark:data-[popup-open]:border-teal-400 dark:data-[popup-open]:ring-teal-400/25",
        "data-[disabled]:pointer-events-none data-[disabled]:opacity-60",
        className
      )}
      data-slot="select-trigger"
      {...props}
    >
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <SelectPrimitive.Icon data-slot="select-icon" className="shrink-0 text-slate-500 dark:text-slate-400">
        <ChevronDown className="h-4 w-4 transition-transform duration-150 group-data-[popup-open]:rotate-180" />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

export function SelectValue({
  className,
  ...props
}: SelectPrimitive.Value.Props): React.ReactElement {
  return (
    <SelectPrimitive.Value
      className={cn(
        "block min-w-0 truncate data-[placeholder]:text-slate-400 dark:data-[placeholder]:text-slate-500",
        className
      )}
      data-slot="select-value"
      {...props}
    />
  );
}

export function SelectPopup({
  className,
  children,
  side = "bottom",
  sideOffset = 6,
  align = "start",
  alignOffset = 0,
  alignItemWithTrigger = false,
  anchor,
  portalProps,
  ...props
}: SelectPrimitive.Popup.Props & {
  portalProps?: SelectPrimitive.Portal.Props;
  side?: SelectPrimitive.Positioner.Props["side"];
  sideOffset?: SelectPrimitive.Positioner.Props["sideOffset"];
  align?: SelectPrimitive.Positioner.Props["align"];
  alignOffset?: SelectPrimitive.Positioner.Props["alignOffset"];
  alignItemWithTrigger?: SelectPrimitive.Positioner.Props["alignItemWithTrigger"];
  anchor?: SelectPrimitive.Positioner.Props["anchor"];
}): React.ReactElement {
  return (
    <SelectPrimitive.Portal {...portalProps}>
      <SelectPrimitive.Positioner
        align={align}
        alignItemWithTrigger={alignItemWithTrigger}
        alignOffset={alignOffset}
        anchor={anchor}
        collisionAvoidance={{ side: "flip", align: "shift" }}
        collisionPadding={10}
        className="z-[1200] select-none outline-none"
        data-slot="select-positioner"
        side={side}
        sideOffset={sideOffset}
      >
        <SelectPrimitive.Popup
          className={cn(
            "[transform-origin:var(--transform-origin)] overflow-hidden rounded-xl border border-slate-200 bg-white text-slate-900 shadow-lg shadow-slate-900/10 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:shadow-black/45",
            "transition-[transform,opacity] duration-150 ease-out",
            "data-[starting-style]:scale-95 data-[starting-style]:opacity-0",
            "data-[ending-style]:scale-95 data-[ending-style]:opacity-0",
            "data-[side=bottom]:data-[starting-style]:-translate-y-1 data-[side=top]:data-[starting-style]:translate-y-1",
            className
          )}
          data-slot="select-popup"
          {...props}
        >
          <SelectPrimitive.ScrollUpArrow
            className="flex h-6 w-full cursor-default items-center justify-center border-b border-slate-100 bg-white text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400"
            data-slot="select-scroll-up-arrow"
          >
            <ChevronUp className="h-4 w-4" />
          </SelectPrimitive.ScrollUpArrow>
          <SelectPrimitive.List
            className="max-h-[min(19rem,var(--available-height))] min-w-[var(--anchor-width)] overflow-y-auto p-1"
            data-slot="select-list"
          >
            {children}
          </SelectPrimitive.List>
          <SelectPrimitive.ScrollDownArrow
            className="flex h-6 w-full cursor-default items-center justify-center border-t border-slate-100 bg-white text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400"
            data-slot="select-scroll-down-arrow"
          >
            <ChevronDown className="h-4 w-4" />
          </SelectPrimitive.ScrollDownArrow>
        </SelectPrimitive.Popup>
      </SelectPrimitive.Positioner>
    </SelectPrimitive.Portal>
  );
}

export function SelectItem({
  className,
  children,
  ...props
}: SelectPrimitive.Item.Props): React.ReactElement {
  return (
    <SelectPrimitive.Item
      className={cn(
        "relative flex min-h-[44px] w-full cursor-pointer select-none items-center gap-2 rounded-lg py-2.5 pl-9 pr-3 text-sm font-medium text-slate-700 outline-none transition-colors duration-100 sm:min-h-[36px] sm:py-2 sm:text-xs dark:text-slate-200",
        "data-[highlighted]:bg-teal-50 data-[highlighted]:text-teal-900 dark:data-[highlighted]:bg-teal-900/60 dark:data-[highlighted]:text-teal-100",
        "data-[selected]:bg-teal-50/85 data-[selected]:font-semibold data-[selected]:text-teal-800 dark:data-[selected]:bg-teal-950/80 dark:data-[selected]:text-teal-300",
        "data-[highlighted]:data-[selected]:bg-teal-100 dark:data-[highlighted]:data-[selected]:bg-teal-900/80",
        "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
        className
      )}
      data-slot="select-item"
      {...props}
    >
      <SelectPrimitive.ItemIndicator className="absolute left-2.5 inline-flex items-center justify-center text-teal-700 dark:text-teal-400">
        <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
      </SelectPrimitive.ItemIndicator>
      <SelectPrimitive.ItemText className="min-w-0 flex-1 truncate">{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
}

export function SelectSeparator({
  className,
  ...props
}: SelectPrimitive.Separator.Props): React.ReactElement {
  return (
    <SelectPrimitive.Separator
      className={cn("mx-2 my-1 h-px bg-slate-200 dark:bg-slate-800", className)}
      data-slot="select-separator"
      {...props}
    />
  );
}

export function SelectGroup(props: SelectPrimitive.Group.Props): React.ReactElement {
  return <SelectPrimitive.Group data-slot="select-group" {...props} />;
}

export function SelectLabel({
  className,
  ...props
}: SelectPrimitive.Label.Props): React.ReactElement {
  return (
    <SelectPrimitive.Label
      className={cn("mb-1.5 inline-flex text-xs font-medium text-slate-700 dark:text-slate-300", className)}
      data-slot="select-label"
      {...props}
    />
  );
}

export function SelectGroupLabel({
  className,
  ...props
}: SelectPrimitive.GroupLabel.Props): React.ReactElement {
  return (
    <SelectPrimitive.GroupLabel
      className={cn("px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-400", className)}
      data-slot="select-group-label"
      {...props}
    />
  );
}

export { SelectPrimitive, SelectPopup as SelectContent };
