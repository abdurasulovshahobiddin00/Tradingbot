import React from 'react';
import { Bot, Play, Pause, RefreshCw, BarChart2, Settings, Terminal } from 'lucide-react';
import { BotSettings } from '../types';

interface NavbarProps {
  settings: BotSettings;
  balance: { total: number; free: number; unrealizedPnl: number; realizedPnl: number; isLive: boolean };
  isScanning: boolean;
  onToggleBot: () => void;
  onManualScan: () => void;
  onOpenBacktest: () => void;
  onOpenSettings: () => void;
  onOpenLogs: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  settings,
  balance,
  isScanning,
  onToggleBot,
  onManualScan,
  onOpenBacktest,
  onOpenSettings,
  onOpenLogs,
}) => {
  return (
    <header className="bg-zinc-950/90 backdrop-blur-md border-b border-zinc-800/80 sticky top-0 z-40">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16">
          {/* Brand & Bot State */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-orange-500 rounded-xl flex items-center justify-center font-bold text-zinc-950 shadow-md shadow-orange-500/20 text-lg">
              B
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-zinc-100 text-base tracking-tight">
                  ASTRA TRADER <span className="text-zinc-500 font-normal text-xs">SMC v4.2</span>
                </span>
                <div
                  className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider ${
                    settings.isRunning
                      ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                      : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      settings.isRunning ? 'bg-emerald-400 animate-pulse' : 'bg-zinc-500'
                    }`}
                  />
                  {settings.isRunning ? 'Bot Active' : 'Paused'}
                </div>
                <span className="hidden sm:inline-flex px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-zinc-900 text-zinc-400 border border-zinc-800">
                  {settings.mode === 'PAPER' ? 'Paper Trading' : settings.mode === 'TESTNET' ? 'Testnet' : 'Live'}
                </span>
              </div>
              <p className="text-[10px] text-zinc-500 uppercase tracking-widest leading-none hidden sm:block mt-0.5">
                Connected to Binance Spot via CCXT • 1% Risk • 1:3 R:R
              </p>
            </div>
          </div>

          {/* Balance & Performance Summary (Bento Pills) */}
          <div className="hidden md:flex items-center gap-5 bg-zinc-900/70 px-4 py-2 rounded-2xl border border-zinc-800/80">
            <div>
              <div className="text-[10px] text-zinc-500 uppercase tracking-wider font-bold">Total Balance</div>
              <div className="text-sm font-bold text-zinc-100 font-mono">
                ${balance.total.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>

            <div className="h-6 w-px bg-zinc-800" />

            <div>
              <div className="text-[10px] text-zinc-500 uppercase tracking-wider font-bold">Unrealized PnL</div>
              <div
                className={`text-sm font-semibold font-mono flex items-center gap-0.5 ${
                  balance.unrealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {balance.unrealizedPnl >= 0 ? '+' : ''}${balance.unrealizedPnl.toFixed(2)}
              </div>
            </div>

            <div className="h-6 w-px bg-zinc-800" />

            <div>
              <div className="text-[10px] text-zinc-500 uppercase tracking-wider font-bold">Realized PnL</div>
              <div
                className={`text-sm font-semibold font-mono ${
                  balance.realizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {balance.realizedPnl >= 0 ? '+' : ''}${balance.realizedPnl.toFixed(2)}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2">
            <button
              id="btn-scan-now"
              onClick={onManualScan}
              disabled={isScanning}
              title="Trigger SMC Signal Check Now"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-800 hover:border-zinc-700 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isScanning ? 'animate-spin text-orange-400' : 'text-zinc-400'}`} />
              <span className="hidden sm:inline">{isScanning ? 'Scanning...' : 'Scan Now'}</span>
            </button>

            <button
              id="btn-toggle-bot"
              onClick={onToggleBot}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                settings.isRunning
                  ? 'bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/30'
                  : 'bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
              }`}
            >
              {settings.isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{settings.isRunning ? 'Pause' : 'Start'}</span>
            </button>

            <button
              id="btn-open-backtest"
              onClick={onOpenBacktest}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-bold bg-orange-500 hover:bg-orange-400 text-zinc-950 transition-colors shadow-sm shadow-orange-500/20"
            >
              <BarChart2 className="w-3.5 h-3.5 text-zinc-950" />
              <span className="hidden sm:inline">Backtest Engine</span>
            </button>

            <button
              id="btn-open-logs"
              onClick={onOpenLogs}
              title="Execution & Cron Logs"
              className="p-2 rounded-lg text-zinc-400 hover:text-zinc-200 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 transition-colors"
            >
              <Terminal className="w-4 h-4" />
            </button>

            <button
              id="btn-open-settings"
              onClick={onOpenSettings}
              title="Bot Configuration & Supabase / Binance API"
              className="p-2 rounded-lg text-zinc-400 hover:text-zinc-200 bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 transition-colors"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
