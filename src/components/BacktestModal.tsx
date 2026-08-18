import React, { useState } from 'react';
import { X, Play, BarChart3 } from 'lucide-react';
import { ResponsiveContainer, XAxis, YAxis, Tooltip, CartesianGrid, Area, AreaChart } from 'recharts';
import { BacktestResult, BacktestConfig } from '../types';

interface BacktestModalProps {
  isOpen: boolean;
  onClose: () => void;
  availablePairs: string[];
  onRunBacktest: (config: Partial<BacktestConfig>) => Promise<BacktestResult | null>;
  initialResult?: BacktestResult | null;
}

export const BacktestModal: React.FC<BacktestModalProps> = ({
  isOpen,
  onClose,
  availablePairs,
  onRunBacktest,
  initialResult,
}) => {
  const [symbol, setSymbol] = useState('BTC/USDT');
  const [timeframe, setTimeframe] = useState('5m');
  const [candleLimit, setCandleLimit] = useState(300);
  const [riskPercent, setRiskPercent] = useState(1.0);
  const [riskRewardRatio, setRiskRewardRatio] = useState(3.0);
  const [initialBalance, setInitialBalance] = useState(10000);
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<BacktestResult | null>(initialResult || null);

  if (!isOpen) return null;

  const handleStartBacktest = async () => {
    setIsRunning(true);
    try {
      const res = await onRunBacktest({
        symbol,
        timeframe,
        candleLimit,
        riskPercent,
        riskRewardRatio,
        initialBalance,
      });
      if (res) setResult(res);
    } catch (e) {
      console.error(e);
    } finally {
      setIsRunning(false);
    }
  };

  const summary = result?.summary;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/80 backdrop-blur-md overflow-y-auto">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-4xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 bg-zinc-950/70">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-orange-500/10 border border-orange-500/20 text-orange-400 flex items-center justify-center">
              <BarChart3 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-zinc-100 leading-none">SMC Strategy Backtesting Studio</h2>
              <p className="text-[11px] text-zinc-500 mt-1">
                Simulate Order Block & FVG mitigation with 1% risk & 1:3 R:R over historical Binance candles
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto space-y-6">
          {/* Controls Bar */}
          <div className="bg-zinc-950/70 p-4 rounded-xl border border-zinc-800 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
            {/* Symbol */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1">Pair</label>
              <select
                value={symbol}
                onChange={(e) => setSymbol(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 text-zinc-200 rounded-lg px-2.5 py-1.5 text-xs font-mono focus:outline-none focus:border-orange-500"
              >
                {availablePairs.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>

            {/* Timeframe */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1">Timeframe</label>
              <select
                value={timeframe}
                onChange={(e) => setTimeframe(e.target.value)}
                className="w-full bg-zinc-900 border border-zinc-800 text-zinc-200 rounded-lg px-2.5 py-1.5 text-xs font-mono focus:outline-none focus:border-orange-500"
              >
                <option value="1m">1m</option>
                <option value="5m">5m</option>
                <option value="15m">15m</option>
                <option value="1h">1h</option>
                <option value="4h">4h</option>
              </select>
            </div>

            {/* Candle Limit */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1">Candles Count</label>
              <select
                value={candleLimit}
                onChange={(e) => setCandleLimit(Number(e.target.value))}
                className="w-full bg-zinc-900 border border-zinc-800 text-zinc-200 rounded-lg px-2.5 py-1.5 text-xs font-mono focus:outline-none focus:border-orange-500"
              >
                <option value="100">100 Candles</option>
                <option value="200">200 Candles</option>
                <option value="300">300 Candles</option>
                <option value="500">500 Candles</option>
                <option value="1000">1000 Candles</option>
              </select>
            </div>

            {/* Risk % */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1">Risk / Trade</label>
              <div className="relative">
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max="5"
                  value={riskPercent}
                  onChange={(e) => setRiskPercent(parseFloat(e.target.value) || 1)}
                  className="w-full bg-zinc-900 border border-zinc-800 text-zinc-200 rounded-lg px-2.5 py-1.5 text-xs font-mono focus:outline-none focus:border-orange-500"
                />
                <span className="absolute right-2 top-1.5 text-zinc-500 text-xs">%</span>
              </div>
            </div>

            {/* R:R Ratio */}
            <div>
              <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-500 mb-1">Target R:R</label>
              <div className="relative">
                <input
                  type="number"
                  step="0.5"
                  min="1"
                  max="10"
                  value={riskRewardRatio}
                  onChange={(e) => setRiskRewardRatio(parseFloat(e.target.value) || 3)}
                  className="w-full bg-zinc-900 border border-zinc-800 text-zinc-200 rounded-lg px-2.5 py-1.5 text-xs font-mono focus:outline-none focus:border-orange-500"
                />
                <span className="absolute right-2 top-1.5 text-zinc-500 text-xs">x</span>
              </div>
            </div>

            {/* Run Button */}
            <div className="flex items-end">
              <button
                id="btn-run-backtest-submit"
                onClick={handleStartBacktest}
                disabled={isRunning}
                className="w-full bg-orange-500 hover:bg-orange-400 text-zinc-950 font-bold text-xs py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50 shadow-sm"
              >
                <Play className={`w-3.5 h-3.5 fill-current ${isRunning ? 'animate-pulse' : ''}`} />
                <span>{isRunning ? 'Simulating...' : 'Run Backtest'}</span>
              </button>
            </div>
          </div>

          {/* Results Display */}
          {result && summary ? (
            <div className="space-y-6">
              {/* Summary Stats Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <div className="bg-zinc-950/70 p-3 rounded-xl border border-zinc-800">
                  <span className="text-[10px] text-zinc-500 uppercase font-bold tracking-wider">Net Profit</span>
                  <div
                    className={`text-base font-bold font-mono mt-1 ${
                      summary.netProfit >= 0 ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {summary.netProfit >= 0 ? '+' : ''}${summary.netProfit.toLocaleString()}
                  </div>
                  <span className={`text-[10px] font-mono ${summary.netProfit >= 0 ? 'text-emerald-500' : 'text-rose-500'}`}>
                    {summary.netProfitPercent >= 0 ? '+' : ''}{summary.netProfitPercent}%
                  </span>
                </div>

                <div className="bg-zinc-950/70 p-3 rounded-xl border border-zinc-800">
                  <span className="text-[10px] text-zinc-500 uppercase font-bold tracking-wider">Win Rate</span>
                  <div className="text-base font-bold text-zinc-100 font-mono mt-1">
                    {summary.winRate}%
                  </div>
                  <span className="text-[10px] text-zinc-400 font-mono">
                    {summary.winCount}W / {summary.lossCount}L
                  </span>
                </div>

                <div className="bg-zinc-950/70 p-3 rounded-xl border border-zinc-800">
                  <span className="text-[10px] text-zinc-500 uppercase font-bold tracking-wider">Profit Factor</span>
                  <div className="text-base font-bold text-zinc-100 font-mono mt-1">
                    {summary.profitFactor}
                  </div>
                  <span className="text-[10px] text-zinc-500">Gross W / L ratio</span>
                </div>

                <div className="bg-zinc-950/70 p-3 rounded-xl border border-zinc-800">
                  <span className="text-[10px] text-zinc-500 uppercase font-bold tracking-wider">Max Drawdown</span>
                  <div className="text-base font-bold text-rose-400 font-mono mt-1">
                    -{summary.maxDrawdownPercent}%
                  </div>
                  <span className="text-[10px] text-zinc-500">Peak-to-trough</span>
                </div>

                <div className="bg-zinc-950/70 p-3 rounded-xl border border-zinc-800">
                  <span className="text-[10px] text-zinc-500 uppercase font-bold tracking-wider">Total Trades</span>
                  <div className="text-base font-bold text-zinc-100 font-mono mt-1">
                    {summary.totalTrades}
                  </div>
                  <span className="text-[10px] text-zinc-500 font-mono">Analyzed {result.candlesAnalyzed} bars</span>
                </div>

                <div className="bg-zinc-950/70 p-3 rounded-xl border border-zinc-800">
                  <span className="text-[10px] text-zinc-500 uppercase font-bold tracking-wider">Final Equity</span>
                  <div className="text-base font-bold text-emerald-400 font-mono mt-1">
                    ${summary.finalEquity.toLocaleString()}
                  </div>
                  <span className="text-[10px] text-zinc-500 font-mono">From ${summary.initialBalance}</span>
                </div>
              </div>

              {/* Equity Curve Chart */}
              <div className="bg-zinc-950 p-4 rounded-xl border border-zinc-800">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="text-xs font-bold text-zinc-200">Equity Growth Curve</h3>
                  <span className="text-[10px] text-zinc-500 font-mono">
                    Initial Balance: ${summary.initialBalance.toLocaleString()}
                  </span>
                </div>

                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={result.equityCurve}>
                      <defs>
                        <linearGradient id="equityGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#27272a" />
                      <XAxis dataKey="date" stroke="#71717a" tick={{ fontSize: 10 }} />
                      <YAxis stroke="#71717a" domain={['auto', 'auto']} tick={{ fontSize: 10 }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: '#09090b',
                          borderColor: '#27272a',
                          borderRadius: '8px',
                          fontSize: '11px',
                          color: '#f4f4f5',
                        }}
                        formatter={(val: any) => [`$${Number(val).toLocaleString()}`, 'Equity']}
                      />
                      <Area
                        type="monotone"
                        dataKey="equity"
                        stroke="#10b981"
                        strokeWidth={2}
                        fillOpacity={1}
                        fill="url(#equityGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Trade Breakdown List */}
              <div className="bg-zinc-950 rounded-xl border border-zinc-800 overflow-hidden">
                <div className="px-4 py-3 border-b border-zinc-800 flex items-center justify-between">
                  <h3 className="text-xs font-bold text-zinc-200">Backtest Trade Logs ({result.trades.length})</h3>
                  <span className="text-[10px] text-zinc-500 font-mono">Strict 1% Risk & 1:{riskRewardRatio} R:R execution</span>
                </div>

                <div className="max-h-60 overflow-y-auto">
                  <table className="w-full text-left text-xs font-mono">
                    <thead className="bg-zinc-900 text-zinc-500 text-[10px] uppercase sticky top-0 border-b border-zinc-800">
                      <tr>
                        <th className="py-2 px-3">#</th>
                        <th className="py-2 px-3">Side</th>
                        <th className="py-2 px-3">Entry</th>
                        <th className="py-2 px-3">Exit</th>
                        <th className="py-2 px-3">PnL</th>
                        <th className="py-2 px-3">Result</th>
                        <th className="py-2 px-3 text-right">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/60">
                      {result.trades.map((t, idx) => (
                        <tr key={t.id} className="hover:bg-zinc-900/50">
                          <td className="py-2 px-3 text-zinc-500">{idx + 1}</td>
                          <td className="py-2 px-3">
                            <span className={t.side === 'LONG' ? 'text-emerald-400' : 'text-rose-400'}>
                              {t.side}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-zinc-300">${t.entryPrice}</td>
                          <td className="py-2 px-3 text-zinc-300">${t.exitPrice}</td>
                          <td className={`py-2 px-3 font-bold ${t.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {t.pnl >= 0 ? '+' : ''}${t.pnl} ({t.pnlPercentage}%)
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                t.result === 'WIN'
                                  ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                                  : 'bg-rose-500/10 text-rose-400 border border-rose-500/20'
                              }`}
                            >
                              {t.result}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-right text-zinc-400 font-sans text-[11px]">
                            {t.exitReason === 'TP_HIT' ? '1:3 TP Target' : 'Stop Loss'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-16 bg-zinc-950/40 rounded-xl border border-zinc-800/60">
              <BarChart3 className="w-10 h-10 text-zinc-700 mx-auto mb-2" />
              <p className="text-sm font-bold text-zinc-300">Ready to Backtest</p>
              <p className="text-xs text-zinc-500 max-w-md mx-auto mt-1">
                Select your trading pair, timeframe, and candle range above, then click <strong>Run Backtest</strong> to evaluate historical SMC win rate and profit metrics.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
