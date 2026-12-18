"use client";

import React from "react";
import { DEVELOPER_CONFIG } from "@/lib/config";
import Icon from "@/lib/icons";

interface DeveloperCreditProps {
  variant?: "card" | "footer";
}

export const DeveloperCredit: React.FC<DeveloperCreditProps> = ({
  variant = "card",
}) => {
  if (variant === "footer") {
    return (
      <footer className="pt-8 pb-4 text-center">
        <a
          href="https://t.me/Sahilsahare3"
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${DEVELOPER_CONFIG.footerCredit} — ${DEVELOPER_CONFIG.contactLabel}`}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-white/45 hover:text-white/85 transition-colors duration-200 active:scale-[0.98]"
        >
          <span>{DEVELOPER_CONFIG.footerCredit}</span>
        </a>
      </footer>
    );
  }

  return (
    <section
      aria-labelledby="about-developer-heading"
      className="bg-white/[.03] border border-white/[.07] rounded-2xl p-5 transition-colors duration-200"
    >
      <div className="flex items-center gap-3 mb-3">
        <span className="w-10 h-10 rounded-xl bg-accent/15 text-accent2 grid place-items-center shrink-0 ring-1 ring-accent/20">
          <Icon name="telegram" size={18} />
        </span>
        <div className="min-w-0">
          <h3
            id="about-developer-heading"
            className="font-display font-bold text-base text-white"
          >
            About Developer
          </h3>
          <p className="text-xs text-white/55 truncate">
            {DEVELOPER_CONFIG.headline}
          </p>
        </div>
      </div>

      <p className="text-sm text-white/70 leading-relaxed">
        {DEVELOPER_CONFIG.tagline}
      </p>

      <div className="mt-4">
        <a
          href="https://t.me/Sahilsahare3"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/[.07] hover:bg-white/[.13] active:scale-[0.98] text-xs font-semibold text-white transition"
        >
          <Icon name="telegram" size={15} className="text-accent2 shrink-0" />
          <span>{DEVELOPER_CONFIG.contactLabel}</span>
        </a>
      </div>
    </section>
  );
};

export default DeveloperCredit;
