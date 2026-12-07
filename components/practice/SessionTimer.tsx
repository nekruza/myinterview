"use client";

import { Clock } from "lucide-react";

interface SessionTimerProps {
  formatted: string;
  isRunning: boolean;
}

export function SessionTimer({
  formatted,
  isRunning,
}: SessionTimerProps) {
  return (
    <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 backdrop-blur-sm">
      <div className="relative">
        <Clock className="w-3.5 h-3.5 text-white/60" />
        {isRunning && (
          <span className="absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-[#2dec29] animate-pulse" />
        )}
      </div>
      <span className="text-sm font-mono text-white/80 tracking-wider">
        {formatted}
      </span>
    </div>
  );
}
