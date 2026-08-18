import React from 'react';
import { SMCSignal, LiveTicker } from '../types';
import { Radar, ArrowUpRight, ArrowDownRight, Compass, Sparkles } from 'lucide-react';

interface SignalScannerProps {
  signals: SMCSignal[];
  tickers: LiveTicker[];
  onSelectPair: (symbol: string) => void;
  selectedPair: string;
}

export const SignalScanner: React.FC<SignalScannerProps> = ({
  signals,
  tickers,
  onSelectPair,
  selectedPair,
}) => {
  return (
    <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-4 sm:p-5 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-orange-500/10 border border-orange-500/20 text-orange-400 flex items-center justify-center">
            <Radar className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-zinc-100 leading-none">SMC Market Scanner</h2>
            <p className="text-[10px] text-zinc-500 uppercase tracking-widest mt-0.5">Live Confluence Radar</p>
          </div>
        </div>
        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-zinc-800 text-zinc-400 border border-zinc-700">
          6 Pairs Active
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {tickers.slice(0, 6).map((ticker) => {
          const matchingSignal = signals.find((s) => s.symbol === ticker.symbol);
          const isSelected = selectedPair === ticker.symbol;
          const isUp = ticker.change24h >= 0;

          return (
            <div
              key={ticker.symbol}
              onClick={() => onSelectPair(ticker.symbol)}
              className={`p-3.5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between ${
                isSelected
                  ? 'bg-orange-500/10 border-orange-500/40 shadow-sm'
                  : 'bg-zinc-950/70 border-zinc-800/80 hover:border-zinc-700'
              }`}
            >
              {/* Header */}
              <div className="flex items-center justify-between mb-2">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-zinc-100 text-sm font-mono">{ticker.symbol}</span>
                  <span
                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded flex items-center gap-0.5 font-mono ${
                      isUp ? 'text-emerald-400 bg-emerald-500/10' : 'text-rose-400 bg-rose-500/10'
                    }`}
                  >
                    {isUp ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                    {isUp ? '+' : ''}{ticker.change24h.toFixed(2)}%
                  </span>
                </div>
                <span className="text-xs font-bold text-zinc-200 font-mono">
                  ${ticker.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                </span>
              </div>

              {/* Signal details */}
              {matchingSignal ? (
                <div className="space-y-1.5 pt-2 border-t border-zinc-800/60 text-xs">
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                        matchingSignal.side === 'BUY'
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                          : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                      }`}
                    >
                      <Sparkles className="w-3 h-3" />
                      {matchingSignal.side} SETUP
                    </span>
                    <span className="text-[10px] font-mono text-orange-400 font-bold">
                      {matchingSignal.confidence}% Conf.
                    </span>
                  </div>

                  <p className="text-[11px] text-zinc-400 line-clamp-2">
                    {matchingSignal.reason}
                  </p>

                  <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-[10px]">
                    <div className="bg-zinc-900 px-2 py-1 rounded border border-zinc-800">
                      <span className="text-zinc-500">SL: </span>
                      <span className="text-rose-400">${matchingSignal.stopLoss}</span>
                    </div>
                    <div className="bg-zinc-900 px-2 py-1 rounded border border-zinc-800">
                      <span className="text-zinc-500">1:3 TP: </span>
                      <span className="text-emerald-400">${matchingSignal.takeProfit}</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="pt-2 border-t border-zinc-800/60 flex items-center justify-between text-xs text-zinc-500">
                  <span className="flex items-center gap-1 text-[11px]">
                    <Compass className="w-3 h-3 text-zinc-500" /> Scanning structure...
                  </span>
                  <span className="text-[10px] font-mono text-zinc-600">1% Risk model</span>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
