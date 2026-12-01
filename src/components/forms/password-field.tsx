"use client";

import * as React from "react";
import { Eye, EyeOff } from "lucide-react";

import { FormField } from "@/components/forms/form-field";

type Props = Omit<React.ComponentProps<typeof FormField>, "type" | "trailing">;

/** Champ mot de passe avec bouton « afficher / masquer ». */
export function PasswordField(props: Props) {
  const [visible, setVisible] = React.useState(false);
  return (
    <FormField
      {...props}
      type={visible ? "text" : "password"}
      trailing={
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="flex size-9 items-center justify-center rounded-md text-muted-foreground hover:text-foreground"
          aria-label={visible ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          aria-pressed={visible}
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      }
    />
  );
}
