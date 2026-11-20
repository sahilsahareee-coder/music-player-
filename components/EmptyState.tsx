import React from "react";
import Icon from "@/lib/icons";

interface EmptyStateProps {
  icon?: string;
  title: string;
  message: React.ReactNode;
  actionLabel?: string;
  actionIcon?: string;
  onAction?: () => void;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon = "playlist",
  title,
  message,
  actionLabel,
  actionIcon = "plus",
  onAction,
}) => {
  return (
    <div className="min-h-[38vh] grid place-items-center text-center animate-fade-in">
      <div className="px-6 flex flex-col items-center gap-3 max-w-sm">
        <div className="w-14 h-14 rounded-2xl bg-white/[.06] border border-white/10 grid place-items-center text-accent2 mb-1">
          <Icon name={icon} size={28} strokeWidth={1.8} />
        </div>
        <h2 className="font-display font-bold text-xl">{title}</h2>
        <div className="text-white/50 text-sm leading-relaxed">{message}</div>
        {actionLabel && onAction && (
          <button
            onClick={onAction}
            className="mt-2 accent-bg text-white font-bold px-6 py-2.5 rounded-full flex items-center gap-2 hover:scale-105 transition shadow-lg shadow-accent/30"
          >
            <Icon name={actionIcon} size={16} /> {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
};

export default EmptyState;
