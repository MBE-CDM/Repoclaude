import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";

import { cn } from "@/lib/utils";

/** Message d'information / succès / erreur affiché dans la page. */
const alertVariants = cva(
  "flex items-start gap-3 rounded-md border p-3 text-sm [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        info: "border-border bg-secondary text-foreground",
        success: "border-success/30 bg-success/10 text-success",
        error: "border-destructive/30 bg-destructive/10 text-destructive",
      },
    },
    defaultVariants: { variant: "info" },
  },
);

const ICONS = { info: Info, success: CheckCircle2, error: AlertCircle } as const;

export function Alert({
  variant = "info",
  className,
  children,
}: VariantProps<typeof alertVariants> & { className?: string; children: React.ReactNode }) {
  const Icon = ICONS[variant ?? "info"];
  return (
    <div
      role={variant === "error" ? "alert" : "status"}
      className={cn(alertVariants({ variant }), className)}
    >
      <Icon aria-hidden />
      <div>{children}</div>
    </div>
  );
}
