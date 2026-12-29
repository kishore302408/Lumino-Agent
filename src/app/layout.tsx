import type { Metadata } from "next";
import "./globals.css";
import "./cosmos.css";

export const metadata: Metadata = {
  title: "Lumino Agent",
  description: "Lumino command center for chat, voice, media and desktop tools.",
};
export default function RootLayout({children}:LayoutProps<"/">){
  return <html lang="en" className="dark h-full antialiased"><body>{children}</body></html>;
}


