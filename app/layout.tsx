import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SITE_CONFIG } from "@/lib/config";
import { LibraryProvider } from "@/context/LibraryContext";
import { ToastProvider } from "@/context/ToastContext";
import { DownloadProvider } from "@/context/DownloadContext";
import { PlayerProvider } from "@/context/PlayerContext";
import { RoomProvider } from "@/context/RoomContext";
import { DialogProvider } from "@/context/DialogContext";
import Sidebar from "@/components/Sidebar";
import Header from "@/components/Header";
import PlayerBar from "@/components/PlayerBar";
import MobileNav from "@/components/MobileNav";
import OnboardingModal from "@/components/OnboardingModal";

export const metadata: Metadata = {
  title: `${SITE_CONFIG.name} — ${SITE_CONFIG.tagline}`,
  description: "Stream millions of songs free.",
  manifest: "/manifest.json",
  icons: {
    icon: "/icon.png",
    apple: "/apple-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#08080c",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Outfit:wght@500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-ink text-[#f3f3f7] antialiased h-screen w-screen overflow-hidden flex flex-col">
        <LibraryProvider>
          <ToastProvider>
            <DownloadProvider>
              <PlayerProvider>
                <RoomProvider>
                  <DialogProvider>
                    <div className="flex-1 flex overflow-hidden">
                      <Sidebar />
                      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
                        <Header />
                        <main className="flex-1 overflow-y-auto px-4 sm:px-8 pb-32 md:pb-28">
                          {children}
                        </main>
                      </div>
                    </div>

                    <PlayerBar />
                    <MobileNav />
                    <OnboardingModal />
                  </DialogProvider>
                </RoomProvider>
              </PlayerProvider>
            </DownloadProvider>
          </ToastProvider>
        </LibraryProvider>
      </body>
    </html>
  );
}
