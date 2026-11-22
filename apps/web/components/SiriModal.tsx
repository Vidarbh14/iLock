'use client';

import React from 'react';
import { useBodyScrollLock } from '@/lib/use-body-scroll-lock';
import { X, Sparkles } from 'lucide-react';
import { SiriIntegrationCard } from './SiriIntegrationCard';

interface SiriModalProps {
  isOpen: boolean;
  onClose: () => void;
  deviceId?: string;
  deviceName?: string;
}

export function SiriModal({ isOpen, onClose }: SiriModalProps) {
  useBodyScrollLock(isOpen);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-black/80 backdrop-blur-xl animate-fade-in overflow-y-auto overscroll-contain">
      <div className="w-full max-w-2xl glass-modal p-3.5 sm:p-6 shadow-2xl space-y-4 relative border border-white/[0.1] my-auto overscroll-contain max-h-[92vh] overflow-y-auto overflow-x-hidden">
        <div className="flex items-center justify-between pb-2 border-b border-white/[0.06]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-purple-500/20 border border-purple-500/30 flex items-center justify-center text-purple-300">
              <Sparkles className="w-4 h-4" />
            </div>
            <h3 className="text-base font-semibold text-slate-100 font-sans">
              Apple Siri Voice Setup
            </h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-white/[0.08] text-slate-400 hover:text-slate-100 transition-colors"
            title="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <SiriIntegrationCard />
      </div>
    </div>
  );
}
