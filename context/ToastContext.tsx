"use client";

import React, { createContext, useContext, useState, useCallback, useEffect } from "react";
import { createPortal } from "react-dom";
import Icon from "@/lib/icons";

export type ToastType = "success" | "error" | "info";

export interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
}

interface ToastContextValue {
  showToast: (message: string, type?: ToastType, durationMs?: number) => void;
  removeToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export const useToast = () => {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used within ToastProvider");
  return ctx;
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, type: ToastType = "info", durationMs = 3500) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, message, type }]);

      setTimeout(() => {
        removeToast(id);
      }, durationMs);
    },
    [removeToast]
  );

  return (
    <ToastContext.Provider value={{ showToast, removeToast }}>
      {children}
      {mounted &&
        createPortal(
          <div className="fixed top-4 right-4 z-[250] flex flex-col gap-2 pointer-events-none max-w-sm w-full px-3">
            {toasts.map((toast) => (
              <div
                key={toast.id}
                className={`pointer-events-auto flex items-center gap-3 px-4 py-3 rounded-2xl shadow-2xl border backdrop-blur-xl animate-slide-up text-sm font-semibold transition ${
                  toast.type === "success"
                    ? "bg-[#101b17]/95 border-emerald-500/30 text-emerald-300"
                    : toast.type === "error"
                    ? "bg-[#201014]/95 border-rose-500/30 text-rose-300"
                    : "bg-[#14141e]/95 border-white/10 text-white"
                }`}
              >
                <span className="shrink-0">
                  {toast.type === "success" ? (
                    <Icon name="check" size={16} strokeWidth={3} className="text-emerald-400" />
                  ) : toast.type === "error" ? (
                    <Icon name="close" size={16} strokeWidth={2.5} className="text-rose-400" />
                  ) : (
                    <Icon name="bell" size={16} className="text-accent2" />
                  )}
                </span>
                <span className="flex-1 leading-snug">{toast.message}</span>
                <button
                  type="button"
                  onClick={() => removeToast(toast.id)}
                  className="opacity-60 hover:opacity-100 transition p-1"
                >
                  <Icon name="close" size={13} />
                </button>
              </div>
            ))}
          </div>,
          document.body
        )}
    </ToastContext.Provider>
  );
};
