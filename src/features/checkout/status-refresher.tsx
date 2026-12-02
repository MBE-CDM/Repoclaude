"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/** Recharge la page toutes les 3 s (1 min max) tant que le paiement n'est pas confirmé. */
export function StatusRefresher() {
  const router = useRouter();
  useEffect(() => {
    let n = 0;
    const id = setInterval(() => {
      if (++n > 20) return clearInterval(id);
      router.refresh();
    }, 3000);
    return () => clearInterval(id);
  }, [router]);
  return null;
}
