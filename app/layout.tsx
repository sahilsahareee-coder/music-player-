import type { Metadata, Viewport } from "next";
import "./globals.css";
import { SITE_CONFIG } from "@/lib/config";
import { LibraryProvider } from "@/context/LibraryContext";
import { ToastProvider } from "@/context/ToastContext";
import { DownloadProvider } from "@/context/DownloadContext";
import { PlayerProvider } from "@/context/PlayerContext";
import { RoomProvider } from "@/context/RoomContext";
import { DialogProvider } from "@/context/DialogContext";
import { PwaProvider } from "@/context/PwaContext";
import { YouTubeProvider } from "@/context/YouTubeContext";
import Sidebar from "@/components/Sidebar";
import Header from "@/components/Header";
import PlayerBar from "@/components/PlayerBar";
import MobileNav from "@/components/MobileNav";
import OnboardingModal from "@/components/OnboardingModal";
import PwaManager from "@/components/PwaManager";
import YouTubePlayerHost from "@/components/YouTubePlayerHost";
import DeveloperCredit from "@/components/DeveloperCredit";

export const metadata: Metadata = {
  title: `${SITE_CONFIG.name} — ${SITE_CONFIG.tagline}`,
  description: "Stream millions of songs free.",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: SITE_CONFIG.name,
  },
  icons: {
    icon: [
      { url: "/icon-192x192.png", sizes: "192x192", type: "image/png" },
      { url: "/icon-512x512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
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
    <html lang="en" data-theme="dark" className="dark" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var t=localStorage.getItem('chill:theme');if(!t){var v=localStorage.getItem('chill:v1');if(v){var p=JSON.parse(v);t=p&&p.settings&&p.settings.theme;if(p&&p.settings&&p.settings.accent){document.documentElement.style.setProperty('--accent',p.settings.accent);}}}t=t||'dark';var r=t==='system'?(window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark'):(t==='light'?'light':'dark');document.documentElement.setAttribute('data-theme',r);document.documentElement.classList.remove('light','dark');document.documentElement.classList.add(r);}catch(e){}})();`,
          }}
        />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Outfit:wght@500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="bg-ink text-[#f3f3f7] antialiased h-[100dvh] w-full overflow-hidden flex flex-col transition-colors duration-200">
        <LibraryProvider>
          <ToastProvider>
            <DownloadProvider>
              <PlayerProvider>
                <RoomProvider>
                  <DialogProvider>
                    <YouTubeProvider>
                    <PwaProvider>
                      <div className="flex-1 flex overflow-hidden min-w-0">
                        <Sidebar />
                        <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
                          <Header />
                          <main className="flex-1 overflow-y-auto overflow-x-hidden px-3 sm:px-8 pb-36 md:pb-28">
                            {children}
                            <DeveloperCredit variant="footer" />
                          </main>
                        </div>
                      </div>

                      <PlayerBar />
                      <MobileNav />
                      <OnboardingModal />
                      <PwaManager />
                      <YouTubePlayerHost />
                    </PwaProvider>
                    </YouTubeProvider>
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
