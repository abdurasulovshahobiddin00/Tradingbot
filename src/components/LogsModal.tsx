import React, { useState } from 'react';
import { X, Terminal, Filter } from 'lucide-react';
import { BotLogMessage } from '../types';

interface LogsModalProps {
  isOpen: boolean;
  onClose: () => void;
  logs: BotLogMessage[];
}

export const LogsModal: React.FC<LogsModalProps> = ({ isOpen, onClose, logs }) => {
  const [filterCategory, setFilterCategory] = useState<string>('ALL');

  if (!isOpen) return null;

  const filteredLogs = filterCategory === 'ALL'
    ? logs
    : logs.filter((l) => l.category === filterCategory);

  const getLevelBadge = (level: BotLogMessage['level']) => {
    switch (level) {
      case 'SUCCESS':
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">SUCCESS</span>;
      case 'WARN':
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-orange-500/10 text-orange-400 border border-orange-500/20">WARN</span>;
      case 'ERROR':
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/10 text-rose-400 border border-rose-500/20">ERROR</span>;
      default:
        return <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-zinc-800 text-zinc-300 border border-zinc-700">INFO</span>;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/80 backdrop-blur-md overflow-y-auto">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-3xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 bg-zinc-950/70">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-orange-500/10 border border-orange-500/20 text-orange-400 flex items-center justify-center">
              <Terminal className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-zinc-100 leading-none">Live Execution & Audit Logs</h2>
              <p className="text-[11px] text-zinc-500 mt-1">Vercel Cron triggers, SMC signal detections, position sizing, and orders</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filters */}
        <div className="flex items-center justify-between px-6 py-3 border-b border-zinc-800 bg-zinc-950/40 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-zinc-500 font-bold uppercase tracking-wider text-[10px] flex items-center gap-1">
              <Filter className="w-3.5 h-3.5" /> Category:
            </span>
            {['ALL', 'CRON', 'ORDER', 'SIGNAL', 'SYSTEM'].map((cat) => (
              <button
                key={cat}
                onClick={() => setFilterCategory(cat)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                  filterCategory === cat
                    ? 'bg-orange-500/10 text-orange-400 border border-orange-500/40 shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <span className="text-zinc-500 text-[10px] font-mono font-bold uppercase tracking-wider">{filteredLogs.length} events</span>
        </div>

        {/* Logs Stream */}
        <div className="p-4 overflow-y-auto space-y-2 flex-1 font-mono text-xs bg-zinc-950">
          {filteredLogs.length === 0 ? (
            <div className="text-center py-12 text-zinc-500 text-xs">
              No logs recorded in this category yet.
            </div>
          ) : (
            filteredLogs.map((log) => (
              <div
                key={log.id}
                className="p-2.5 rounded-lg bg-zinc-900/60 border border-zinc-800/80 flex items-start gap-3 hover:border-zinc-700 transition-colors"
              >
                <span className="text-zinc-500 text-[11px] shrink-0 mt-0.5">{log.timestamp}</span>
                <div className="shrink-0">{getLevelBadge(log.level)}</div>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-zinc-800 text-zinc-400 shrink-0">
                  {log.category}
                </span>
                <span className="text-zinc-200 break-all flex-1 text-[11px]">{log.message}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
