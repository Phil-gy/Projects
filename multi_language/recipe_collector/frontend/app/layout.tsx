import type { ReactNode } from "react";
import OfflineSupport from "@/components/OfflineSupport";
import "./globals.css";
import "./refinements.css";
import "./theme.css";

export const metadata = {
  title: "Rabeas Recipes",
  description: "Your favourite recipes and shopping list, all in one place.",
  icons: {
    icon: "/icon.png",
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: "try{document.documentElement.dataset.theme=localStorage.getItem('recipe-color-theme')==='dark'?'dark':'light'}catch{}" }} /></head>
      <body><OfflineSupport />{children}</body>
    </html>
  );
}
