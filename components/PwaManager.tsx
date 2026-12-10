"use client";

import React from "react";
import { createPortal } from "react-dom";
import { usePwa } from "@/context/PwaContext";
import Icon from "@/lib/icons";

export const PwaManager: React.FC = () => {
  const pwa = usePwa();

  if (!pwa.ready || pwa.isInstalled) return null;

  return (
    <>
      {/* Automatic Website Install Banner */}
      {pwa.bannerVisible && (
        <div className="fixed bottom-20 md:bottom-6 right-3 left-3 sm:left-auto sm:right-5 z-[95] sm:max-w-sm bg-[#141422] border border-white/15 rounded-2xl p-4 shadow-2xl flex items-center gap-3.5 animate-slide-up">
          <img
            src="/icon.png"
            alt="Chill Music"
            className="w-11 h-11 rounded-xl shrink-0 shadow"
          />
          <div className="min-w-0 flex-1">
            <div className="text-sm font-bold text-white truncate">Install Chill Music</div>
            <div className="text-xs text-white/55 truncate">
              Fast app experience &amp; offline listening
            </div>
            <div className="flex items-center gap-2 mt-2.5">
              <button
                type="button"
                onClick={pwa.triggerInstall}
                className="px-3.5 py-1.5 rounded-full accent-bg text-white text-xs font-bold hover:scale-105 active:scale-95 transition shadow-md shadow-accent/25"
              >
                Install Now
              </button>
              <button
                type="button"
                onClick={pwa.dismissBanner}
                className="px-3 py-1.5 rounded-full bg-white/[.08] hover:bg-white/[.14] text-white/75 text-xs font-semibold transition"
              >
                Maybe Later
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={pwa.dismissBanner}
            aria-label="Close install banner"
            className="self-start w-7 h-7 rounded-full text-white/50 hover:text-white hover:bg-white/10 grid place-items-center shrink-0 transition"
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      )}

      {/* iOS Safari / Manual Install Instructions Modal */}
      {pwa.instructionsOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            onClick={pwa.closeInstructions}
            className="fixed inset-0 z-[140] flex items-center justify-center bg-black/70 backdrop-blur-md p-4 animate-fade-in"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm bg-[#14141e] border border-white/10 rounded-2xl shadow-2xl p-6 animate-slide-up"
            >
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-3">
                  <img src="/icon.png" alt="Chill Music" className="w-10 h-10 rounded-xl" />
                  <div>
                    <h3 className="font-display font-bold text-base text-white">
                      Install Chill Music
                    </h3>
                    <p className="text-xs text-white/50">Add to your Home Screen</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={pwa.closeInstructions}
                  className="w-8 h-8 grid place-items-center rounded-full bg-white/[.06] text-white/60 hover:text-white"
                >
                  <Icon name="close" size={16} />
                </button>
              </div>

              {pwa.isIos ? (
                <ol className="space-y-2.5 text-xs sm:text-sm text-white/80">
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full accent-bg text-white text-[11px] font-bold grid place-items-center shrink-0 mt-0.5">
                      1
                    </span>
                    <span>
                      Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full accent-bg text-white text-[11px] font-bold grid place-items-center shrink-0 mt-0.5">
                      2
                    </span>
                    <span>
                      Scroll down and tap <strong>Add to Home Screen</strong>.
                    </span>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="w-5 h-5 rounded-full accent-bg text-white text-[11px] font-bold grid place-items-center shrink-0 mt-0.5">
                      3
                    </span>
                    <span>
                      Tap <strong>Add</strong> to launch Chill Music like a native app.
                    </span>
                  </li>
                </ol>
              ) : (
                <p className="text-xs sm:text-sm text-white/75 leading-relaxed">
                  Open your browser menu (<strong>⋮</strong> or <strong>⋯</strong>) and select{" "}
                  <strong>Install app</strong> or <strong>Add to Home screen</strong> to install
                  Chill Music.
                </p>
              )}

              <button
                type="button"
                onClick={pwa.closeInstructions}
                className="w-full mt-5 py-2.5 rounded-xl accent-bg text-white text-xs font-bold"
              >
                Got it
              </button>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};

export default PwaManager;
