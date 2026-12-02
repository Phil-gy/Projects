import type { ReactNode } from "react";
import OfflineSupport from "@/components/OfflineSupport";
import "./globals.css";
import "./refinements.css";

export const metadata = {
  title: "Rabeas Recipes",
  description: "Your favourite recipes and shopping list, all in one place.",
  icons: {
    icon: "/icon.png",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body><OfflineSupport />{children}</body>
    </html>
  );
}