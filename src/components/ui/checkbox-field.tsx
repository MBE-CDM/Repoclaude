import * as React from "react";

import { cn } from "@/lib/utils";

/** Case à cocher carrée + libellé (et aide optionnelle). */
export function CheckboxField({
  label,
  hint,
  className,
  id,
  name,
  ...props
}: Omit<React.ComponentProps<"input">, "type"> & { label: string; hint?: string }) {
  const fieldId = id ?? name;
  return (
    <label htmlFor={fieldId} className={cn("flex cursor-pointer items-start gap-3", className)}>
      <input id={fieldId} name={name} type="checkbox" className="checkbox mt-0.5" {...props} />
      <span className="space-y-0.5">
        <span className="block text-sm">{label}</span>
        {hint && <span className="block text-xs text-muted-foreground">{hint}</span>}
      </span>
    </label>
  );
}
