export interface Candle {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  datetime?: string;
}

export type TradeSide = 'BUY' | 'SELL';
export type PositionSide = 'LONG' | 'SHORT';

export interface OrderBlock {
  id: string;
  type: 'BULLISH' | 'BEARISH';
  high: number;
  low: number;
  startTimestamp: number;
  candleIndex: number;
  mitigated: boolean;
  strength: number; // 0 to 100
}

export interface FVG {
  id: string;
  type: 'BULLISH' | 'BEARISH';
  top: number;
  bottom: number;
  timestamp: number;
  candleIndex: number;
  filled: boolean;
}

export interface StructureBreak {
  id: string;
  type: 'BOS' | 'CHOCH';
  direction: 'BULLISH' | 'BEARISH';
  priceLevel: number;
  timestamp: number;
  brokenAtTimestamp: number;
}

export interface SMCSignal {
  id: string;
  symbol: string;
  timeframe: string;
  timestamp: number;
  side: TradeSide;
  strategy: 'ORDER_BLOCK' | 'FVG' | 'LIQUIDITY_SWEEP' | 'BOS_RETEST';
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  riskRewardRatio: number;
  confidence: number; // 0 - 100
  status: 'PENDING' | 'TRIGGERED' | 'EXECUTED' | 'EXPIRED' | 'CANCELLED';
  reason: string;
  orderBlock?: OrderBlock;
  fvg?: FVG;
  structureBreak?: StructureBreak;
  rsi?: number;
  ema50?: number;
  ema200?: number;
}

export interface Position {
  id: string;
  symbol: string;
  side: PositionSide;
  entryPrice: number;
  currentPrice: number;
  stopLoss: number;
  takeProfit: number;
  amount: number;
  notionalValue: number;
  pnl: number;
  pnlPercentage: number;
  riskAmount: number;
  riskRewardRatio: number;
  status: 'OPEN' | 'CLOSED';
  openedAt: string;
  closedAt?: string;
  closePrice?: number;
  closeReason?: 'TP_HIT' | 'SL_HIT' | 'MANUAL' | 'EXPIRED';
  isPaperTrade: boolean;
  signalId?: string;
  strategy?: string;
}

export interface TradeLog {
  id: string;
  symbol: string;
  side: PositionSide;
  entryPrice: number;
  exitPrice: number;
  amount: number;
  notionalValue: number;
  pnl: number;
  pnlPercentage: number;
  riskRewardRatio: number;
  result: 'WIN' | 'LOSS' | 'BREAKEVEN';
  strategy: string;
  reason: string;
  exitReason: 'TP_HIT' | 'SL_HIT' | 'MANUAL' | 'BACKTEST';
  openedAt: string;
  closedAt: string;
  isPaperTrade: boolean;
  tradeDurationMinutes?: number;
}

export interface BotSettings {
  isRunning: boolean;
  mode: 'PAPER' | 'TESTNET' | 'LIVE';
  selectedPairs: string[];
  timeframe: string;
  riskPercent: number; // Default 1.0 (1% account risk)
  riskRewardRatio: number; // Default 3.0 (1:3 R:R)
  maxOpenPositions: number;
  balance: number; // Paper / Virtual balance in USDT
  smcSettings: {
    minOrderBlockImpulse: number; // e.g. 1.8x ATR
    fvgMinGapPercent: number; // e.g. 0.15%
    useRsiFilter: boolean;
    rsiOversold: number;
    rsiOverbought: number;
    useEmaTrendFilter: boolean;
  };
  binanceConfig: {
    apiKey: string;
    apiSecret: string;
    isTestnet: boolean;
    useFutures: boolean;
  };
  supabaseConfig: {
    url: string;
    anonKey: string;
    connected: boolean;
  };
  cronIntervalMinutes: number;
  lastCronRunAt: string | null;
  nextCronRunAt: string | null;
}

export interface BacktestConfig {
  symbol: string;
  timeframe: string;
  candleLimit: number;
  riskPercent: number;
  riskRewardRatio: number;
  initialBalance: number;
  slippagePercent: number;
  feePercent: number;
}

export interface BacktestEquityPoint {
  timestamp: number;
  date: string;
  equity: number;
  drawdownPercent: number;
  tradePnl?: number;
}

export interface BacktestResult {
  config: BacktestConfig;
  summary: {
    totalTrades: number;
    winCount: number;
    lossCount: number;
    winRate: number; // %
    initialBalance: number;
    finalEquity: number;
    netProfit: number;
    netProfitPercent: number;
    profitFactor: number;
    maxDrawdownPercent: number;
    avgWin: number;
    avgLoss: number;
    avgRiskRewardRatio: number;
    sharpeRatio: number;
  };
  equityCurve: BacktestEquityPoint[];
  trades: TradeLog[];
  candlesAnalyzed: number;
  executedAt: string;
}

export interface BotLogMessage {
  id: string;
  timestamp: string;
  level: 'INFO' | 'SUCCESS' | 'WARN' | 'ERROR';
  category: 'CRON' | 'BINANCE' | 'SIGNAL' | 'ORDER' | 'SYSTEM';
  message: string;
  data?: Record<string, any>;
}

export interface PaperBalance {
  id?: string;
  total: number;
  free: number;
  locked: number;
  currency: string;
  updated_at?: string;
}

export interface PaperOrder {
  id: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  position_side?: 'LONG' | 'SHORT';
  type: 'MARKET' | 'LIMIT' | 'STOP_LOSS' | 'TAKE_PROFIT';
  price: number;
  amount: number;
  notional_value: number;
  stop_loss?: number;
  take_profit?: number;
  status: 'FILLED' | 'OPEN' | 'CANCELLED' | 'REJECTED';
  pnl?: number;
  pnl_percentage?: number;
  strategy?: string;
  reason?: string;
  created_at: string;
  closed_at?: string;
}

export interface BinanceAccountBalance {
  asset: string;
  free: number;
  locked: number;
  total: number;
}

export interface BinanceAccountInfo {
  isLive: boolean;
  isFutures: boolean;
  totalWalletBalance: number;
  availableBalance: number;
  unrealizedProfit: number;
  balances: BinanceAccountBalance[];
  makerCommission?: number;
  takerCommission?: number;
  canTrade?: boolean;
}

export interface LiveTicker {
  symbol: string;
  price: number;
  change24h: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  lastUpdated: number;
}

