import React, { useState, useEffect } from 'react';
import { Clock, Shield, Target, Activity, Cpu, Database } from 'lucide-react';
import { BotSettings } from '../types';

interface BotStatusBannerProps {
  settings: BotSettings;
  stats: {
    totalTrades: number;
    winTrades: number;
    lossTrades: number;
    winRate: number;
    activePositionsCount: number;
  };
  onManualScan: () => void;
  isScanning: boolean;
}

export const BotStatusBanner: React.FC<BotStatusBannerProps> = ({
  settings,
  stats,
  onManualScan,
  isScanning,
}) => {
  const [timeLeft, setTimeLeft] = useState<string>('04:30');

  useEffect(() => {
    const updateCountdown = () => {
      if (!settings.nextCronRunAt) {
        setTimeLeft('05:00');
        return;
      }
      const diff = new Date(settings.nextCronRunAt).getTime() - Date.now();
      if (diff <= 0) {
        setTimeLeft('00:00');
      } else {
        const minutes = Math.floor(diff / 60000);
        const seconds = Math.floor((diff % 60000) / 1000);
        setTimeLeft(`${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`);
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [settings.nextCronRunAt]);

  return (
    <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-4 sm:p-5 shadow-sm backdrop-blur-sm">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Vercel Cron Trigger Bento Tile */}
        <div className="bg-zinc-950/70 border border-zinc-800/80 rounded-xl p-4 flex flex-col justify-between hover:border-zinc-700 transition-colors">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Cron Schedule</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-400 border border-orange-500/20 font-bold">
              0/{settings.cronIntervalMinutes || 5}m
            </span>
          </div>
          <div className="my-1">
            <span className="text-2xl font-mono font-bold text-zinc-100">{timeLeft}</span>
            <div className="text-xs text-orange-400 font-medium mt-0.5">Next Auto Scan</div>
          </div>
          <p className="text-[10px] text-zinc-500 truncate font-mono pt-2 border-t border-zinc-800/60">
            /api/cron/check-signals
          </p>
        </div>

        {/* Risk Management Bento Tile */}
        <div className="bg-zinc-950/70 border border-zinc-800/80 rounded-xl p-4 flex flex-col justify-between hover:border-zinc-700 transition-colors">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Risk Management</span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
              1:{settings.riskRewardRatio} R:R
            </span>
          </div>
          <div className="my-1">
            <span className="text-2xl font-mono font-bold text-zinc-100">{settings.riskPercent}%</span>
            <div className="text-xs text-emerald-400 font-medium mt-0.5">Risk Per Trade</div>
          </div>
          <p className="text-[10px] text-zinc-500 truncate pt-2 border-t border-zinc-800/60">
            Dynamic lot sizing • SL & 1:3 TP target
          </p>
        </div>

        {/* SMC Strategy Bento Tile */}
        <div className="bg-zinc-950/70 border border-zinc-800/80 rounded-xl p-4 flex flex-col justify-between hover:border-zinc-700 transition-colors">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Strategy Engine</span>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-300 border border-zinc-700 font-bold">
              {settings.timeframe} TF
            </span>
          </div>
          <div className="my-1">
            <span className="text-xl font-bold text-zinc-100 tracking-tight">SMC Liquidity</span>
            <div className="text-xs text-zinc-400 font-medium mt-0.5">Order Block + FVG Mitigation</div>
          </div>
          <p className="text-[10px] text-zinc-500 truncate pt-2 border-t border-zinc-800/60">
            BOS Breaks • RSI/EMA Filters
          </p>
        </div>

        {/* Live Win Rate Bento Tile */}
        <div className="bg-zinc-950/70 border border-zinc-800/80 rounded-xl p-4 flex flex-col justify-between hover:border-zinc-700 transition-colors">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Success Rate</span>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 border border-zinc-700">
              {stats.totalTrades} Trades
            </span>
          </div>
          <div className="my-1 flex items-baseline gap-2">
            <span className="text-2xl font-mono font-bold text-zinc-100">{stats.winRate}%</span>
            <span className="text-xs text-zinc-400 font-medium">
              ({stats.winTrades}W / {stats.lossTrades}L)
            </span>
          </div>
          <div className="flex items-center justify-between text-[10px] text-zinc-500 pt-2 border-t border-zinc-800/60 font-mono">
            <span>Open: {stats.activePositionsCount}/{settings.maxOpenPositions}</span>
            <span className="text-emerald-400">Synced</span>
          </div>
        </div>
      </div>

      {/* Monitored Pairs & Database Sync Bar */}
      <div className="mt-4 pt-3.5 border-t border-zinc-800/80 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-orange-400" /> Monitored Pairs:
          </span>
          {settings.selectedPairs.map((pair) => (
            <span
              key={pair}
              className="px-2.5 py-0.5 rounded-md bg-zinc-950 text-zinc-300 border border-zinc-800 font-mono text-xs font-semibold"
            >
              {pair}
            </span>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs text-zinc-400">
            <Database className="w-3.5 h-3.5 text-emerald-400" />
            <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Database:</span>
            <span className="text-zinc-200 font-mono font-semibold text-xs">
              {settings.supabaseConfig.connected ? 'Supabase Sync: Active' : 'Local Persistence: Active'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
