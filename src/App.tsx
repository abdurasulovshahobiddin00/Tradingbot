import React, { useState, useEffect, useCallback } from 'react';
import { Navbar } from './components/Navbar';
import { BotStatusBanner } from './components/BotStatusBanner';
import { TradingViewChart } from './components/TradingViewChart';
import { SignalScanner } from './components/SignalScanner';
import { PositionsTable } from './components/PositionsTable';
import { TradeHistoryTable } from './components/TradeHistoryTable';
import { BacktestModal } from './components/BacktestModal';
import { SettingsModal } from './components/SettingsModal';
import { LogsModal } from './components/LogsModal';
import {
  BotSettings,
  Position,
  TradeLog,
  SMCSignal,
  LiveTicker,
  Candle,
  OrderBlock,
  FVG,
  StructureBreak,
  BacktestResult,
  BacktestConfig,
  BotLogMessage
} from './types';

export default function App() {
  // Bot & Account State
  const [settings, setSettings] = useState<BotSettings>({
    isRunning: true,
    mode: 'PAPER',
    selectedPairs: ['BTC/USDT', 'ETH/USDT', 'SOL/USDT'],
    timeframe: '5m',
    riskPercent: 1.0,
    riskRewardRatio: 3.0,
    maxOpenPositions: 3,
    balance: 10000,
    smcSettings: {
      minOrderBlockImpulse: 1.4,
      fvgMinGapPercent: 0.08,
      useRsiFilter: true,
      rsiOversold: 35,
      rsiOverbought: 65,
      useEmaTrendFilter: true,
    },
    binanceConfig: {
      apiKey: '',
      apiSecret: '',
      isTestnet: true,
      useFutures: false,
    },
    supabaseConfig: {
      url: '',
      anonKey: '',
      connected: false,
    },
    cronIntervalMinutes: 5,
    lastCronRunAt: null,
    nextCronRunAt: null,
  });

  const [balance, setBalance] = useState({
    total: 10000,
    free: 10000,
    unrealizedPnl: 0,
    realizedPnl: 0,
    isLive: false,
  });

  const [stats, setStats] = useState({
    totalTrades: 0,
    winTrades: 0,
    lossTrades: 0,
    winRate: 0,
    activePositionsCount: 0,
  });

  const [positions, setPositions] = useState<Position[]>([]);
  const [signals, setSignals] = useState<SMCSignal[]>([]);
  const [history, setHistory] = useState<TradeLog[]>([]);
  const [logs, setLogs] = useState<BotLogMessage[]>([]);
  const [tickers, setTickers] = useState<LiveTicker[]>([]);

  // Chart State
  const [currentSymbol, setCurrentSymbol] = useState<string>('BTC/USDT');
  const [currentTimeframe, setCurrentTimeframe] = useState<string>('5m');
  const [candles, setCandles] = useState<Candle[]>([]);
  const [orderBlocks, setOrderBlocks] = useState<OrderBlock[]>([]);
  const [fvgs, setFvgs] = useState<FVG[]>([]);
  const [structureBreaks, setStructureBreaks] = useState<StructureBreak[]>([]);

  // UI Modals & Actions
  const [isScanning, setIsScanning] = useState(false);
  const [isClosingId, setIsClosingId] = useState<string | null>(null);
  const [isBacktestOpen, setIsBacktestOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isLogsOpen, setIsLogsOpen] = useState(false);
  const [lastBacktestResult, setLastBacktestResult] = useState<BacktestResult | null>(null);

  const availablePairs = ['BTC/USDT', 'ETH/USDT', 'SOL/USDT', 'BNB/USDT', 'XRP/USDT', 'DOGE/USDT', 'ADA/USDT', 'AVAX/USDT'];

  // Fetch Bot Status
  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/bot/status');
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setSettings(data.settings);
          setBalance(data.balance);
          setStats(data.stats);
          setPositions(data.positions);
          setSignals(data.recentSignals);
          setHistory(data.recentHistory);
          setLogs(data.logs);
        }
      }
    } catch (e) {
      console.warn('Status fetch error:', e);
    }
  }, []);

  // Fetch Chart Candles & SMC Analysis
  const fetchCandles = useCallback(async (sym = currentSymbol, tf = currentTimeframe) => {
    try {
      const res = await fetch(`/api/bot/candles?symbol=${encodeURIComponent(sym)}&timeframe=${tf}&limit=100`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setCandles(data.candles);
          setOrderBlocks(data.analysis.orderBlocks);
          setFvgs(data.analysis.fvgs);
          setStructureBreaks(data.analysis.structureBreaks);
        }
      }
    } catch (e) {
      console.warn('Candles fetch error:', e);
    }
  }, [currentSymbol, currentTimeframe]);

  // Fetch Real-time Tickers
  const fetchTickers = useCallback(async () => {
    try {
      const res = await fetch('/api/bot/tickers');
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setTickers(data.tickers);
        }
      }
    } catch (e) {
      console.warn('Tickers fetch error:', e);
    }
  }, []);

  // Initial Load & Regular Polling
  useEffect(() => {
    fetchStatus();
    fetchCandles(currentSymbol, currentTimeframe);
    fetchTickers();

    const interval = setInterval(() => {
      fetchStatus();
      fetchTickers();
      fetchCandles(currentSymbol, currentTimeframe);
    }, 4000);

    return () => clearInterval(interval);
  }, [fetchStatus, fetchCandles, fetchTickers, currentSymbol, currentTimeframe]);

  // Toggle Bot State
  const handleToggleBot = async () => {
    try {
      const res = await fetch('/api/bot/toggle', { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        setSettings((prev) => ({ ...prev, isRunning: data.isRunning }));
        fetchStatus();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Trigger Manual Signal Check (Vercel Cron simulation)
  const handleManualScan = async () => {
    setIsScanning(true);
    try {
      const res = await fetch('/api/cron/check-signals', { method: 'POST' });
      if (res.ok) {
        await fetchStatus();
        await fetchCandles(currentSymbol, currentTimeframe);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsScanning(false);
    }
  };

  // Close Position Manually
  const handleClosePosition = async (id: string) => {
    setIsClosingId(id);
    try {
      const res = await fetch(`/api/bot/positions/${id}/close`, { method: 'POST' });
      if (res.ok) {
        await fetchStatus();
      }
    } catch (e) {
      console.error(e);
    } finally {
      setIsClosingId(null);
    }
  };

  // Save Settings
  const handleSaveSettings = async (newSettings: Partial<BotSettings>) => {
    try {
      const res = await fetch('/api/bot/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newSettings),
      });
      if (res.ok) {
        const data = await res.json();
        setSettings(data.settings);
        fetchStatus();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Reset Balance
  const handleResetBalance = async (amount: number) => {
    try {
      const res = await fetch('/api/bot/reset-balance', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ balance: amount }),
      });
      if (res.ok) {
        fetchStatus();
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Run Backtest
  const handleRunBacktest = async (config: Partial<BacktestConfig>): Promise<BacktestResult | null> => {
    try {
      const res = await fetch('/api/bot/backtest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setLastBacktestResult(data.result);
          return data.result;
        }
      }
    } catch (e) {
      console.error(e);
    }
    return null;
  };

  const activePositionOnCurrentSymbol = positions.find((p) => p.symbol === currentSymbol);
  const activeSignalOnCurrentSymbol = signals.find((s) => s.symbol === currentSymbol);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col font-sans selection:bg-orange-500/30 selection:text-orange-200">
      {/* Top Header */}
      <Navbar
        settings={settings}
        balance={balance}
        isScanning={isScanning}
        onToggleBot={handleToggleBot}
        onManualScan={handleManualScan}
        onOpenBacktest={() => setIsBacktestOpen(true)}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenLogs={() => setIsLogsOpen(true)}
      />

      {/* Main Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Status & Vercel Cron Banner */}
        <BotStatusBanner
          settings={settings}
          stats={stats}
          onManualScan={handleManualScan}
          isScanning={isScanning}
        />

        {/* Chart & Live Market Radar Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Chart Section (2 Cols) */}
          <div className="lg:col-span-2 space-y-6">
            <TradingViewChart
              candles={candles}
              symbol={currentSymbol}
              timeframe={currentTimeframe}
              orderBlocks={orderBlocks}
              fvgs={fvgs}
              structureBreaks={structureBreaks}
              activePosition={activePositionOnCurrentSymbol}
              signal={activeSignalOnCurrentSymbol}
              onSelectPair={(p) => {
                setCurrentSymbol(p);
                fetchCandles(p, currentTimeframe);
              }}
              onSelectTimeframe={(tf) => {
                setCurrentTimeframe(tf);
                fetchCandles(currentSymbol, tf);
              }}
              availablePairs={availablePairs}
            />

            {/* Active Positions Table */}
            <PositionsTable
              positions={positions}
              onClosePosition={handleClosePosition}
              isClosingId={isClosingId}
            />
          </div>

          {/* Right Column: SMC Signal Radar & Trade History */}
          <div className="space-y-6">
            <SignalScanner
              signals={signals}
              tickers={tickers}
              onSelectPair={(sym) => {
                setCurrentSymbol(sym);
                fetchCandles(sym, currentTimeframe);
              }}
              selectedPair={currentSymbol}
            />

            {/* Trade History Log */}
            <TradeHistoryTable history={history} />
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-zinc-950 border-t border-zinc-800/80 py-4 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-500">
          <div className="flex items-center gap-2">
            <span className="font-bold text-zinc-300">Binance SMC Trading Bot</span>
            <span>• Next.js & Vercel Ready</span>
          </div>
          <div className="flex items-center gap-4 text-[11px] font-mono">
            <span>Risk: 1% Account</span>
            <span>Reward: 1:3 R:R</span>
            <button
              onClick={() => setIsBacktestOpen(true)}
              className="text-orange-400 hover:text-orange-300 transition-colors font-bold uppercase tracking-wider text-[10px]"
            >
              Run Backtest
            </button>
          </div>
        </div>
      </footer>

      {/* Backtest Modal */}
      <BacktestModal
        isOpen={isBacktestOpen}
        onClose={() => setIsBacktestOpen(false)}
        availablePairs={availablePairs}
        onRunBacktest={handleRunBacktest}
        initialResult={lastBacktestResult}
      />

      {/* Settings Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onSaveSettings={handleSaveSettings}
        onResetBalance={handleResetBalance}
      />

      {/* Logs Modal */}
      <LogsModal
        isOpen={isLogsOpen}
        onClose={() => setIsLogsOpen(false)}
        logs={logs}
      />
    </div>
  );
}
