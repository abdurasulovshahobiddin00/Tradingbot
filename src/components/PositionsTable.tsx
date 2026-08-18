import React from 'react';
import { Position } from '../types';
import { XCircle, Shield, Target, AlertCircle, ArrowUpRight, ArrowDownRight } from 'lucide-react';

interface PositionsTableProps {
  positions: Position[];
  onClosePosition: (id: string) => void;
  isClosingId: string | null;
}

export const PositionsTable: React.FC<PositionsTableProps> = ({
  positions,
  onClosePosition,
  isClosingId,
}) => {
  return (
    <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-4 sm:p-5 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <h2 className="text-base font-bold text-zinc-100">Active Positions</h2>
          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-zinc-800 text-zinc-300 border border-zinc-700">
            {positions.length}
          </span>
        </div>
        <div className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
          Auto-managed via <span className="text-emerald-400">1:3 TP</span> & <span className="text-rose-400">1% SL</span>
        </div>
      </div>

      {positions.length === 0 ? (
        <div className="text-center py-10 px-4 bg-zinc-950/70 rounded-xl border border-zinc-800/80">
          <div className="w-10 h-10 mx-auto mb-3 rounded-full bg-zinc-900 flex items-center justify-center text-zinc-600 border border-zinc-800">
            <AlertCircle className="w-5 h-5" />
          </div>
          <p className="text-sm font-bold text-zinc-300">No active positions</p>
          <p className="text-xs text-zinc-500 max-w-sm mx-auto mt-1">
            The bot is scanning the market for SMC Order Block & FVG mitigation setups. Orders will open automatically upon confluence.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-zinc-800/80">
          <table className="w-full text-left text-xs font-sans">
            <thead className="bg-zinc-950 text-zinc-500 uppercase tracking-wider text-[10px] font-bold border-b border-zinc-800">
              <tr>
                <th className="py-2.5 px-3">Pair & Side</th>
                <th className="py-2.5 px-3">Entry Price</th>
                <th className="py-2.5 px-3">Current Price</th>
                <th className="py-2.5 px-3">Stop Loss (1% Risk)</th>
                <th className="py-2.5 px-3">Take Profit (1:3 R:R)</th>
                <th className="py-2.5 px-3">Position Size</th>
                <th className="py-2.5 px-3">Unrealized PnL</th>
                <th className="py-2.5 px-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60 font-mono bg-zinc-900/30">
              {positions.map((pos) => {
                const isLong = pos.side === 'LONG';
                const isProfit = (pos.pnl || 0) >= 0;

                return (
                  <tr key={pos.id} className="hover:bg-zinc-800/40 transition-colors">
                    {/* Pair & Side */}
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-zinc-100">{pos.symbol}</span>
                        <span
                          className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded text-[10px] font-bold ${
                            isLong
                              ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                              : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                          }`}
                        >
                          {isLong ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                          {pos.side}
                        </span>
                      </div>
                    </td>

                    {/* Entry Price */}
                    <td className="py-3 px-3 text-zinc-300">
                      ${pos.entryPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                    </td>

                    {/* Current Price */}
                    <td className="py-3 px-3 font-bold text-zinc-100">
                      ${pos.currentPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                    </td>

                    {/* Stop Loss */}
                    <td className="py-3 px-3 text-rose-400">
                      <div className="flex items-center gap-1">
                        <Shield className="w-3 h-3 text-rose-400" />
                        <span>${pos.stopLoss.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</span>
                      </div>
                    </td>

                    {/* Take Profit */}
                    <td className="py-3 px-3 text-emerald-400">
                      <div className="flex items-center gap-1">
                        <Target className="w-3 h-3 text-emerald-400" />
                        <span>${pos.takeProfit.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}</span>
                      </div>
                    </td>

                    {/* Size & Value */}
                    <td className="py-3 px-3 text-zinc-300">
                      <div>{pos.amount} {pos.symbol.split('/')[0]}</div>
                      <div className="text-[10px] text-zinc-500 font-sans">${pos.notionalValue.toLocaleString()}</div>
                    </td>

                    {/* PnL */}
                    <td className="py-3 px-3">
                      <div className={`font-bold ${isProfit ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {isProfit ? '+' : ''}${pos.pnl?.toFixed(2)}
                      </div>
                      <div className={`text-[10px] font-sans ${isProfit ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {isProfit ? '+' : ''}{pos.pnlPercentage?.toFixed(2)}%
                      </div>
                    </td>

                    {/* Action: Close */}
                    <td className="py-3 px-3 text-right">
                      <button
                        id={`btn-close-position-${pos.id}`}
                        onClick={() => onClosePosition(pos.id)}
                        disabled={isClosingId === pos.id}
                        className="px-2.5 py-1 text-[11px] font-sans font-semibold rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 border border-rose-500/20 transition-colors disabled:opacity-50 inline-flex items-center gap-1"
                      >
                        <XCircle className="w-3 h-3" />
                        <span>{isClosingId === pos.id ? 'Closing...' : 'Close'}</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
