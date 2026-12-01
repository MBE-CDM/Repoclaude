import type { Metadata } from "next";

// Le back-office ne doit jamais être indexé.
export const metadata: Metadata = {
  title: { default: "Back-office", template: "%s | Back-office" },
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-secondary/40">{children}</div>;
}
