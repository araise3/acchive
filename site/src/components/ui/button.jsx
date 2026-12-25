import * as React from "react"
import { cva } from "class-variance-authority";
import { cn } from "cn"
import { Slot } from "radix-ui"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-full text-sm font-medium whitespace-nowrap transition-[color,background-color,opacity,scale] duration-150 ease-(--ease-out) select-none motion-safe:active:scale-[0.97] active:opacity-70 disabled:pointer-events-none disabled:opacity-40 contrast-more:border [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary font-semibold text-primary-foreground hover:bg-[color-mix(in_srgb,var(--primary),var(--foreground)_15%)]",
        // on the page background, where a gray fill would be too faint
        outline: "bg-card text-card-foreground hover:bg-[color-mix(in_srgb,var(--card),var(--foreground)_6%)] aria-expanded:bg-[color-mix(in_srgb,var(--card),var(--foreground)_6%)]",
        // inside cards and sheets
        secondary: "bg-secondary text-secondary-foreground hover:bg-accent aria-expanded:bg-accent",
        ghost: "hover:bg-secondary aria-expanded:bg-secondary contrast-more:border-transparent",
        link: "text-primary underline-offset-4 hover:underline contrast-more:border-transparent contrast-more:underline",
      },
      size: {
        default: "h-9 gap-1.5 px-4 pointer-coarse:h-11 pointer-coarse:px-5",
        sm: "h-8 gap-1 px-3 text-[0.8125rem] pointer-coarse:h-11 pointer-coarse:px-4 pointer-coarse:text-sm [&_svg:not([class*='size-'])]:size-3.5",
        icon: "size-9 pointer-coarse:size-11",
        "icon-sm": "size-8 pointer-coarse:size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
