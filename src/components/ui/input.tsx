import * as React from "react";

import { cn } from "@/lib/utils";

/** Champ « filet » : une seule ligne fine en bas, sans cadre (style éditorial). */
const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<"input">>(
  ({ className, type, ...props }, ref) => (
    <input
      type={type}
      className={cn(
        "flex h-11 w-full border-0 border-b border-foreground/30 bg-transparent px-0 py-2 text-base font-light transition-colors placeholder:text-muted-foreground/70 hover:border-foreground/60 focus-visible:border-foreground focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-destructive md:text-sm",
        className,
      )}
      ref={ref}
      {...props}
    />
  ),
);
Input.displayName = "Input";

export { Input };
