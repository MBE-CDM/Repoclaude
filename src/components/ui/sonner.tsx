"use client";

import { Toaster as Sonner } from "sonner";

/** Notifications toast (shadcn/ui + sonner). */
export function Toaster(props: React.ComponentProps<typeof Sonner>) {
  return (
    <Sonner
      position="top-center"
      richColors
      closeButton
      toastOptions={{ classNames: { toast: "font-sans" } }}
      {...props}
    />
  );
}
