import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { AlertCircle, CheckCircle2, Info } from "lucide-react";

import { cn } from "@/lib/utils";

/** Message d'information / succès / erreur affiché dans la page. */
const alertVariants = cva(
  "flex items-start gap-3 border-l-2 px-4 py-3 text-sm [&>svg]:mt-0.5 [&>svg]:size-4 [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        info: "border-foreground bg-secondary text-foreground",
        success: "border-success bg-card text-success",
        error: "border-destructive bg-card text-destructive",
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
