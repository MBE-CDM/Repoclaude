import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

/** Étiquette de statut en petites capitales. */
const badgeVariants = cva("eyebrow inline-flex items-center whitespace-nowrap px-2 py-1 text-[0.625rem]", {
  variants: {
    variant: {
      default: "bg-foreground text-background",
      outline: "border border-foreground/30",
      muted: "bg-secondary text-muted-foreground",
      success: "bg-success/15 text-success",
      warning: "bg-stone/40 text-foreground",
      danger: "bg-destructive/10 text-destructive",
      accent: "bg-accent/10 text-accent",
    },
  },
  defaultVariants: { variant: "default" },
});

export function Badge({
  className,
  variant,
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
