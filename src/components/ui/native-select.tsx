import * as React from "react";
import { ChevronDown } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Liste déroulante native stylée : accessible, rapide, parfaite sur mobile.
 */
const NativeSelect = React.forwardRef<HTMLSelectElement, React.ComponentProps<"select">>(
  ({ className, children, ...props }, ref) => (
    <div className="relative">
      <select
        ref={ref}
        className={cn(
          "h-11 w-full appearance-none border-0 border-b border-foreground/30 bg-transparent py-2 pl-0 pr-8 text-base font-light hover:border-foreground/60 focus-visible:border-foreground focus-visible:outline-none disabled:opacity-50 aria-[invalid=true]:border-destructive md:text-sm",
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-1 top-1/2 size-4 -translate-y-1/2 stroke-[1.25]" />
    </div>
  ),
);
NativeSelect.displayName = "NativeSelect";

export { NativeSelect };
