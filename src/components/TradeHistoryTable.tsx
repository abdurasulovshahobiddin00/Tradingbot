import React from 'react';
import { TradeLog } from '../types';
import { History, CheckCircle2, XCircle, ArrowUpRight, ArrowDownRight } from 'lucide-react';

interface TradeHistoryTableProps {
  history: TradeLog[];
}

export const TradeHistoryTable: React.FC<TradeHistoryTableProps> = ({ history }) => {
  return (
    <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-4 sm:p-5 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 flex items-center justify-center">
            <History className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-bold text-zinc-100 leading-none">Trade History Log</h2>
            <p className="text-[10px] text-zinc-500 uppercase tracking-widest mt-0.5">Executed Trades Audit</p>
          </div>
          <span className="ml-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-zinc-800 text-zinc-300 border border-zinc-700">
            {history.length}
          </span>
        </div>
        <div className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">
          Supabase Sync Log
        </div>
      </div>

      {history.length === 0 ? (
        <div className="text-center py-8 px-4 bg-zinc-950/70 rounded-xl border border-zinc-800/80 text-zinc-500 text-xs">
          No executed trades in history yet. When the bot triggers SMC setups and closes at 1:3 TP or SL, trade logs will populate here.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-zinc-800/80">
          <table className="w-full text-left text-xs">
            <thead className="bg-zinc-950 text-zinc-500 uppercase tracking-wider text-[10px] font-bold border-b border-zinc-800">
              <tr>
                <th className="py-2.5 px-3">Result & Pair</th>
                <th className="py-2.5 px-3">Side</th>
                <th className="py-2.5 px-3">Entry Price</th>
                <th className="py-2.5 px-3">Exit Price</th>
                <th className="py-2.5 px-3">PnL ($ / %)</th>
                <th className="py-2.5 px-3">Exit Reason</th>
                <th className="py-2.5 px-3">Strategy</th>
                <th className="py-2.5 px-3 text-right">Closed At</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/60 font-mono bg-zinc-900/30">
              {history.map((trade) => {
                const isWin = trade.result === 'WIN';
                const isLong = trade.side === 'LONG';

                return (
                  <tr key={trade.id} className="hover:bg-zinc-800/40 transition-colors">
                    {/* Result & Symbol */}
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={`p-1 rounded ${
                            isWin ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                          }`}
                        >
                          {isWin ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                        </span>
                        <span className="font-bold text-zinc-100">{trade.symbol}</span>
                      </div>
                    </td>

                    {/* Side */}
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          isLong
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                            : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                        }`}
                      >
                        {isLong ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                        {trade.side}
                      </span>
                    </td>

                    {/* Entry */}
                    <td className="py-2.5 px-3 text-zinc-300">
                      ${trade.entryPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                    </td>

                    {/* Exit */}
                    <td className="py-2.5 px-3 text-zinc-200">
                      ${trade.exitPrice.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
                    </td>

                    {/* PnL */}
                    <td className="py-2.5 px-3">
                      <div className={`font-bold ${isWin ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {trade.pnl >= 0 ? '+' : ''}${trade.pnl.toFixed(2)}
                      </div>
                      <div className={`text-[10px] ${isWin ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {trade.pnlPercentage >= 0 ? '+' : ''}{trade.pnlPercentage.toFixed(2)}%
                      </div>
                    </td>

                    {/* Exit Reason */}
                    <td className="py-2.5 px-3 font-sans">
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                          trade.exitReason === 'TP_HIT'
                            ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                            : trade.exitReason === 'SL_HIT'
                            ? 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                            : 'bg-zinc-800 text-zinc-300'
                        }`}
                      >
                        {trade.exitReason === 'TP_HIT' ? '1:3 TP Target' : trade.exitReason === 'SL_HIT' ? 'Stop Loss' : 'Manual'}
                      </span>
                    </td>

                    {/* Strategy */}
                    <td className="py-2.5 px-3 text-zinc-400 text-[11px] font-sans">
                      {trade.strategy?.replace('_', ' ') || 'SMC'}
                    </td>

                    {/* Closed At */}
                    <td className="py-2.5 px-3 text-right text-zinc-500 text-[11px]">
                      {new Date(trade.closedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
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
