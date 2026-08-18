import { createClient, SupabaseClient } from '@supabase/supabase-js';
import {
  BotSettings,
  SMCSignal,
  Position,
  TradeLog,
  BacktestResult,
  BotLogMessage,
  PaperBalance,
  PaperOrder,
} from '../types';

export const SUPABASE_SQL_SCHEMA = `-- BINANCE TRADING BOT SUPABASE SCHEMA
-- Run this SQL in your Supabase SQL Editor to set up all tables for persistent storage.

-- 1. Virtual Paper Trading Balance
CREATE TABLE IF NOT EXISTS paper_balance (
  id TEXT PRIMARY KEY DEFAULT 'default',
  total NUMERIC NOT NULL DEFAULT 1000.0,
  free NUMERIC NOT NULL DEFAULT 1000.0,
  locked NUMERIC NOT NULL DEFAULT 0.0,
  currency TEXT DEFAULT 'USDT',
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Virtual Paper Orders Audit Log
CREATE TABLE IF NOT EXISTS paper_orders (
  id TEXT PRIMARY KEY,
  symbol TEXT NOT NULL,
  side TEXT NOT NULL,
  position_side TEXT,
  type TEXT NOT NULL DEFAULT 'MARKET',
  price NUMERIC NOT NULL,
  amount NUMERIC NOT NULL,
  notional_value NUMERIC NOT NULL,
  stop_loss NUMERIC,
  take_profit NUMERIC,
  status TEXT DEFAULT 'FILLED',
  pnl NUMERIC,
  pnl_percentage NUMERIC,
  strategy TEXT,
  reason TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  closed_at TIMESTAMPTZ
);

-- 3. Bot Settings Table
CREATE TABLE IF NOT EXISTS bot_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  is_running BOOLEAN DEFAULT true,
  mode TEXT DEFAULT 'PAPER',
  selected_pairs JSONB DEFAULT '["BTC/USDT", "ETH/USDT", "SOL/USDT"]'::jsonb,
  timeframe TEXT DEFAULT '5m',
  risk_percent NUMERIC DEFAULT 1.0,
  risk_reward_ratio NUMERIC DEFAULT 3.0,
  max_open_positions INTEGER DEFAULT 3,
  balance NUMERIC DEFAULT 1000.0,
  smc_settings JSONB DEFAULT '{"minOrderBlockImpulse": 1.4, "fvgMinGapPercent": 0.08, "useRsiFilter": true, "rsiOversold": 35, "rsiOverbought": 65, "useEmaTrendFilter": true}'::jsonb,
  binance_config JSONB DEFAULT '{"apiKey": "", "apiSecret": "", "isTestnet": true, "useFutures": false}'::jsonb,
  cron_interval_minutes INTEGER DEFAULT 5,
  last_cron_run_at TIMESTAMPTZ,
  next_cron_run_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Signals Table
CREATE TABLE IF NOT EXISTS smc_signals (
  id TEXT PRIMARY KEY,
  symbol TEXT NOT NULL,
  timeframe TEXT NOT NULL,
  timestamp BIGINT NOT NULL,
  side TEXT NOT NULL,
  strategy TEXT NOT NULL,
  entry_price NUMERIC NOT NULL,
  stop_loss NUMERIC NOT NULL,
  take_profit NUMERIC NOT NULL,
  risk_reward_ratio NUMERIC DEFAULT 3.0,
  confidence INTEGER DEFAULT 80,
  status TEXT DEFAULT 'TRIGGERED',
  reason TEXT,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Active Positions Table
CREATE TABLE IF NOT EXISTS positions (
  id TEXT PRIMARY KEY,
  symbol TEXT NOT NULL,
  side TEXT NOT NULL,
  entry_price NUMERIC NOT NULL,
  current_price NUMERIC NOT NULL,
  stop_loss NUMERIC NOT NULL,
  take_profit NUMERIC NOT NULL,
  amount NUMERIC NOT NULL,
  notional_value NUMERIC NOT NULL,
  pnl NUMERIC DEFAULT 0.0,
  pnl_percentage NUMERIC DEFAULT 0.0,
  risk_amount NUMERIC NOT NULL,
  risk_reward_ratio NUMERIC DEFAULT 3.0,
  status TEXT DEFAULT 'OPEN',
  is_paper_trade BOOLEAN DEFAULT true,
  opened_at TIMESTAMPTZ DEFAULT NOW(),
  closed_at TIMESTAMPTZ,
  close_price NUMERIC,
  close_reason TEXT
);

-- 6. Trade History Logs Table
CREATE TABLE IF NOT EXISTS trade_logs (
  id TEXT PRIMARY KEY,
  symbol TEXT NOT NULL,
  side TEXT NOT NULL,
  entry_price NUMERIC NOT NULL,
  exit_price NUMERIC NOT NULL,
  amount NUMERIC NOT NULL,
  notional_value NUMERIC NOT NULL,
  pnl NUMERIC NOT NULL,
  pnl_percentage NUMERIC NOT NULL,
  risk_reward_ratio NUMERIC NOT NULL,
  result TEXT NOT NULL,
  strategy TEXT,
  reason TEXT,
  exit_reason TEXT,
  is_paper_trade BOOLEAN DEFAULT true,
  opened_at TIMESTAMPTZ NOT NULL,
  closed_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. Backtest Results Table
CREATE TABLE IF NOT EXISTS backtest_results (
  id TEXT PRIMARY KEY,
  symbol TEXT NOT NULL,
  timeframe TEXT NOT NULL,
  summary JSONB NOT NULL,
  config JSONB NOT NULL,
  trades JSONB NOT NULL,
  equity_curve JSONB NOT NULL,
  executed_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security & Public Policies
ALTER TABLE paper_balance ENABLE ROW LEVEL SECURITY;
ALTER TABLE paper_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE bot_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE smc_signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE trade_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE backtest_results ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow anon all on paper_balance" ON paper_balance FOR ALL USING (true);
CREATE POLICY "Allow anon all on paper_orders" ON paper_orders FOR ALL USING (true);
CREATE POLICY "Allow anon all on bot_settings" ON bot_settings FOR ALL USING (true);
CREATE POLICY "Allow anon all on smc_signals" ON smc_signals FOR ALL USING (true);
CREATE POLICY "Allow anon all on positions" ON positions FOR ALL USING (true);
CREATE POLICY "Allow anon all on trade_logs" ON trade_logs FOR ALL USING (true);
CREATE POLICY "Allow anon all on backtest_results" ON backtest_results FOR ALL USING (true);
`;

export class DatabaseStore {
  private client: SupabaseClient | null = null;
  private isConnected: boolean = false;

  // In-memory persistent state fallback
  private settings: BotSettings = {
    isRunning: true,
    mode: 'PAPER',
    selectedPairs: ['BTC/USDT', 'ETH/USDT', 'SOL/USDT'],
    timeframe: '5m',
    riskPercent: 1.0,
    riskRewardRatio: 3.0,
    maxOpenPositions: 3,
    balance: 1000,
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
  };

  private signals: SMCSignal[] = [];
  private positions: Position[] = [];
  private tradeHistory: TradeLog[] = [];
  private backtestHistory: BacktestResult[] = [];
  private logs: BotLogMessage[] = [];

  constructor() {
    const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
    const key =
      process.env.SUPABASE_SERVICE_ROLE_KEY ||
      process.env.SUPABASE_ANON_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
      '';
    if (url && key) {
      this.initClient(url, key);
    }
    this.seedInitialState();
  }

  public initClient(url: string, key: string): boolean {
    if (!url || !key) {
      this.client = null;
      this.isConnected = false;
      this.settings.supabaseConfig = { url: '', anonKey: '', connected: false };
      return false;
    }

    try {
      this.client = createClient(url, key);
      this.isConnected = true;
      this.settings.supabaseConfig = { url, anonKey: key, connected: true };
      this.addLog('SUCCESS', 'SYSTEM', `Connected to Supabase Database at ${url}`);
      return true;
    } catch (err: any) {
      console.warn('[DatabaseStore] Supabase init failed:', err?.message);
      this.isConnected = false;
      return false;
    }
  }

  public getClient(): SupabaseClient | null {
    return this.client;
  }

  public isReady(): boolean {
    return Boolean(this.isConnected && this.client);
  }

  private seedInitialState() {
    this.addLog('INFO', 'SYSTEM', 'Binance SMC Trading Bot engine initialized.');
    this.addLog('INFO', 'CRON', 'Vercel Cron handler registered for /api/cron/check-signals & /api/cron.');
  }

  public getSettings(): BotSettings {
    return {
      ...this.settings,
      supabaseConfig: { ...this.settings.supabaseConfig, connected: this.isConnected },
    };
  }

  public updateSettings(newSettings: Partial<BotSettings>): BotSettings {
    this.settings = {
      ...this.settings,
      ...newSettings,
      smcSettings: { ...this.settings.smcSettings, ...(newSettings.smcSettings || {}) },
      binanceConfig: { ...this.settings.binanceConfig, ...(newSettings.binanceConfig || {}) },
      supabaseConfig: { ...this.settings.supabaseConfig, ...(newSettings.supabaseConfig || {}) },
    };

    if (newSettings.supabaseConfig?.url && newSettings.supabaseConfig?.anonKey) {
      this.initClient(newSettings.supabaseConfig.url, newSettings.supabaseConfig.anonKey);
    }

    this.addLog(
      'INFO',
      'SYSTEM',
      `Bot settings updated. Risk: ${this.settings.riskPercent}%, R:R: 1:${this.settings.riskRewardRatio}, Mode: ${this.settings.mode}`
    );
    return this.getSettings();
  }

  public getPositions(): Position[] {
    return [...this.positions];
  }

  public addPosition(position: Position): Position {
    this.positions.push(position);
    this.addLog(
      'SUCCESS',
      'ORDER',
      `Opened ${position.side} position on ${position.symbol} @ $${position.entryPrice} (SL: $${position.stopLoss}, TP: $${position.takeProfit}, Risk: $${position.riskAmount})`
    );
    return position;
  }

  public updatePosition(id: string, updates: Partial<Position>): Position | null {
    const idx = this.positions.findIndex((p) => p.id === id);
    if (idx === -1) return null;
    this.positions[idx] = { ...this.positions[idx], ...updates };
    return this.positions[idx];
  }

  public closePosition(
    id: string,
    closePrice: number,
    exitReason: 'TP_HIT' | 'SL_HIT' | 'MANUAL' = 'MANUAL'
  ): TradeLog | null {
    const idx = this.positions.findIndex((p) => p.id === id);
    if (idx === -1) return null;

    const pos = this.positions[idx];
    const isLong = pos.side === 'LONG';
    const pnl = isLong
      ? (closePrice - pos.entryPrice) * pos.amount
      : (pos.entryPrice - closePrice) * pos.amount;
    const pnlPercentage = isLong
      ? ((closePrice - pos.entryPrice) / pos.entryPrice) * 100
      : ((pos.entryPrice - closePrice) / pos.entryPrice) * 100;
    const result = pnl > 0 ? 'WIN' : pnl < 0 ? 'LOSS' : 'BREAKEVEN';

    const tradeLog: TradeLog = {
      id: `trade-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      symbol: pos.symbol,
      side: pos.side,
      entryPrice: pos.entryPrice,
      exitPrice: closePrice,
      amount: pos.amount,
      notionalValue: pos.notionalValue,
      pnl: Number(pnl.toFixed(2)),
      pnlPercentage: Number(pnlPercentage.toFixed(2)),
      riskRewardRatio: pos.riskRewardRatio,
      result,
      strategy: pos.strategy || 'SMC_ORDER_BLOCK',
      reason: `Closed via ${exitReason}`,
      exitReason,
      isPaperTrade: pos.isPaperTrade,
      openedAt: pos.openedAt,
      closedAt: new Date().toISOString(),
    };

    // Remove from active positions and save to history
    this.positions.splice(idx, 1);
    this.tradeHistory.unshift(tradeLog);

    // Update balance
    this.settings.balance = Number((this.settings.balance + pnl).toFixed(2));

    this.addLog(
      result === 'WIN' ? 'SUCCESS' : 'WARN',
      'ORDER',
      `Closed ${pos.side} on ${pos.symbol} @ $${closePrice} (${exitReason}). PnL: ${
        pnl >= 0 ? '+' : ''
      }$${pnl.toFixed(2)} (${pnlPercentage.toFixed(2)}%)`
    );

    return tradeLog;
  }

  public getSignals(): SMCSignal[] {
    return [...this.signals];
  }

  public addSignals(newSignals: SMCSignal[]) {
    for (const sig of newSignals) {
      if (!this.signals.some((s) => s.id === sig.id)) {
        this.signals.unshift(sig);
      }
    }
    if (this.signals.length > 50) {
      this.signals = this.signals.slice(0, 50);
    }
  }

  public getTradeHistory(): TradeLog[] {
    return [...this.tradeHistory];
  }

  public saveBacktestResult(result: BacktestResult) {
    this.backtestHistory.unshift(result);
    if (this.backtestHistory.length > 20) {
      this.backtestHistory = this.backtestHistory.slice(0, 20);
    }
  }

  public getBacktestHistory(): BacktestResult[] {
    return [...this.backtestHistory];
  }

  public addLog(
    level: 'INFO' | 'SUCCESS' | 'WARN' | 'ERROR',
    category: 'CRON' | 'BINANCE' | 'SIGNAL' | 'ORDER' | 'SYSTEM',
    message: string,
    data?: any
  ) {
    const logItem: BotLogMessage = {
      id: `log-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      timestamp: new Date().toLocaleTimeString(),
      level,
      category,
      message,
      data,
    };
    this.logs.unshift(logItem);
    if (this.logs.length > 100) {
      this.logs = this.logs.slice(0, 100);
    }
  }

  public getLogs(): BotLogMessage[] {
    return [...this.logs];
  }
}

export const dbStore = new DatabaseStore();
export const supabaseClient = dbStore;
