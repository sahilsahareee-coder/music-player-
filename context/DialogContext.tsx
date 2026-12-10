"use client";

import React, { createContext, useContext, useState, useRef, useCallback, useEffect } from "react";
import { createPortal } from "react-dom";

interface DialogOptions {
  message?: string;
  placeholder?: string;
  default?: string;
  maxLength?: number;
  okLabel?: string;
  danger?: boolean;
}

interface DialogState extends DialogOptions {
  type: "prompt" | "confirm";
  title: string;
}

interface DialogContextValue {
  prompt: (title: string, options?: DialogOptions) => Promise<string | null>;
  confirm: (title: string, options?: DialogOptions) => Promise<boolean>;
}

const DialogContext = createContext<DialogContextValue | null>(null);

export const useDialog = () => {
  const ctx = useContext(DialogContext);
  if (!ctx) throw new Error("useDialog must be used within DialogProvider");
  return ctx;
};

export const DialogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [inputVal, setInputVal] = useState("");
  const [mounted, setMounted] = useState(false);
  const resolverRef = useRef<((val: any) => void) | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  const openDialog = (opts: DialogState): Promise<any> => {
    return new Promise((resolve) => {
      resolverRef.current = resolve;
      setInputVal(opts.default || "");
      setDialog(opts);
    });
  };

  const closeDialog = (result: any) => {
    if (resolverRef.current) {
      resolverRef.current(result);
      resolverRef.current = null;
    }
    setDialog(null);
  };

  const prompt = useCallback((title: string, options: DialogOptions = {}) => {
    return openDialog({ type: "prompt", title, ...options });
  }, []);

  const confirm = useCallback((title: string, options: DialogOptions = {}) => {
    return openDialog({ type: "confirm", title, ...options });
  }, []);

  const cancelValue = dialog?.type === "prompt" ? null : false;
  const okValue = dialog?.type === "prompt" ? inputVal.trim() || null : true;

  return (
    <DialogContext.Provider value={{ prompt, confirm }}>
      {children}
      {mounted && dialog &&
        createPortal(
          <div
            onClick={() => closeDialog(cancelValue)}
            className="fixed inset-0 z-[130] bg-black/60 backdrop-blur-sm grid place-items-center p-4 animate-fade-in"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-2xl bg-[#17151f] border border-white/10 ring-1 ring-black/40 shadow-[0_20px_50px_rgba(0,0,0,.6)] p-5 animate-slide-up"
            >
              <h3 className="font-display font-bold text-lg">{dialog.title}</h3>
              {dialog.message && (
                <p className="text-sm text-white/55 mt-1.5 leading-snug">{dialog.message}</p>
              )}
              {dialog.type === "prompt" && (
                <input
                  autoFocus
                  value={inputVal}
                  onChange={(e) => setInputVal(e.target.value)}
                  maxLength={dialog.maxLength || 40}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      closeDialog(inputVal.trim() || null);
                    }
                  }}
                  placeholder={dialog.placeholder || ""}
                  className="w-full mt-4 bg-white/[.06] border border-white/10 rounded-xl px-3.5 py-2.5 text-sm outline-none focus:border-accent"
                />
              )}
              <div className="flex gap-2.5 mt-5">
                <button
                  type="button"
                  onClick={() => closeDialog(cancelValue)}
                  className="flex-1 py-2.5 rounded-xl text-sm font-semibold bg-white/10 hover:bg-white/15 transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => closeDialog(okValue)}
                  className={`flex-1 py-2.5 rounded-xl text-sm font-semibold transition ${
                    dialog.danger
                      ? "bg-red-500 hover:bg-red-600 text-white"
                      : "accent-bg hover:opacity-90 text-white shadow-md shadow-accent/25"
                  }`}
                >
                  {dialog.okLabel || (dialog.type === "prompt" ? "Create" : "Confirm")}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </DialogContext.Provider>
  );
};
