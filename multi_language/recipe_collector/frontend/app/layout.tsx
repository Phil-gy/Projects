import type { ReactNode } from "react";
import "./globals.css";
import "./refinements.css";

export const metadata = {
  title: "Rabeas Recipes",
  description: "Favourite recipes, all in one place.",
  icons: {
    icon: "/icon.png",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}