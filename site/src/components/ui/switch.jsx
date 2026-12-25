import * as React from "react"
// The thumb slides with a strong ease-out and, while pressed (on the switch or its label), stretches
// toward the side it is about to move to, like a physical switch.
import { cn } from "cn"
import { Switch as SwitchPrimitive } from "radix-ui"

function Switch({
  className,
  ...props
}) {
  return (
    <SwitchPrimitive.Root
      data-slot="switch"
      className={cn(
        "peer group/switch relative inline-flex h-6 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 ease-(--ease-out) data-checked:bg-primary data-unchecked:bg-[color-mix(in_srgb,var(--muted-foreground)_78%,transparent)] data-disabled:cursor-not-allowed data-disabled:opacity-50 contrast-more:border contrast-more:border-foreground pointer-coarse:h-7 pointer-coarse:w-12",
        className
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none block size-5 rounded-full bg-white shadow-sm transition-[translate,width] duration-200 ease-(--ease-out) data-checked:translate-x-4 motion-safe:group-active/switch:w-6 motion-safe:group-active/switch:data-checked:translate-x-3 motion-safe:[label:active_&]:w-6 motion-safe:[label:active_&]:data-checked:translate-x-3 pointer-coarse:size-6 pointer-coarse:data-checked:translate-x-5 motion-safe:pointer-coarse:group-active/switch:w-7 motion-safe:pointer-coarse:group-active/switch:data-checked:translate-x-4 motion-safe:pointer-coarse:[label:active_&]:w-7 motion-safe:pointer-coarse:[label:active_&]:data-checked:translate-x-4 dark:data-checked:bg-primary-foreground"
      />
    </SwitchPrimitive.Root>
  )
}

export { Switch }
