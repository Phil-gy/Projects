import type { ReactNode } from "react";
import OfflineSupport from "@/components/OfflineSupport";
import "./globals.css";
import "./refinements.css";

export const metadata = {
  title: "Rabeas Rezepte",
  description: "Eure Lieblingsrezepte und Einkaufsliste an einem Ort.",
  icons: {
    icon: "/icon.png",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="de">
      <body><OfflineSupport />{children}</body>
    </html>
  );
}