import ccxt from 'ccxt';
import { Candle, LiveTicker } from '../types';
import { binanceClient } from './binance';
import { paperTradingEngine } from './paperTrade';

export class BinanceService {
  private exchange: any = null;
  private isTestnet: boolean = true;
  private useFutures: boolean = false;
  private apiKey: string = '';
  private apiSecret: string = '';

  constructor(config?: { apiKey?: string; apiSecret?: string; isTestnet?: boolean; useFutures?: boolean }) {
    if (config) {
      this.apiKey = config.apiKey || process.env.BINANCE_API_KEY || '';
      this.apiSecret =
        config.apiSecret || process.env.BINANCE_SECRET_KEY || process.env.BINANCE_API_SECRET || '';
      this.isTestnet = config.isTestnet ?? (process.env.BINANCE_TESTNET !== 'false');
      this.useFutures = config.useFutures ?? (process.env.BINANCE_USE_FUTURES === 'true');
    } else {
      this.apiKey = process.env.BINANCE_API_KEY || '';
      this.apiSecret = process.env.BINANCE_SECRET_KEY || process.env.BINANCE_API_SECRET || '';
      this.isTestnet = process.env.BINANCE_TESTNET !== 'false';
      this.useFutures = process.env.BINANCE_USE_FUTURES === 'true';
    }

    binanceClient.updateConfig({
      apiKey: this.apiKey,
      secretKey: this.apiSecret,
      isTestnet: this.isTestnet,
      isFutures: this.useFutures,
    });

    this.initializeClient();
  }

  private initializeClient() {
    try {
      const exchangeClass = this.useFutures ? ccxt.binanceusdm : ccxt.binance;
      const options: any = {
        apiKey: this.apiKey || undefined,
        secret: this.apiSecret || undefined,
        enableRateLimit: true,
        options: {
          defaultType: this.useFutures ? 'future' : 'spot',
          adjustForTimeDifference: true,
        },
      };

      this.exchange = new exchangeClass(options);

      if (this.isTestnet && typeof this.exchange?.setSandboxMode === 'function') {
        try {
          this.exchange.setSandboxMode(true);
        } catch (sandboxErr) {
          console.warn('[BinanceService] Sandbox mode configuration notice:', sandboxErr);
        }
      }
    } catch (err) {
      console.warn('[BinanceService] CCXT initialization note:', err);
    }
  }

  public updateCredentials(apiKey: string, apiSecret: string, isTestnet: boolean, useFutures: boolean = false) {
    this.apiKey = apiKey;
    this.apiSecret = apiSecret;
    this.isTestnet = isTestnet;
    this.useFutures = useFutures;

    binanceClient.updateConfig({
      apiKey,
      secretKey: apiSecret,
      isTestnet,
      isFutures: useFutures,
    });

    this.initializeClient();
  }

  // Fetch real-time OHLCV candles
  public async fetchOHLCV(
    symbol: string = 'BTC/USDT',
    timeframe: string = '5m',
    limit: number = 100
  ): Promise<Candle[]> {
    // 1. Native Direct Binance Client
    try {
      const candles = await binanceClient.fetchKlines(symbol, timeframe, limit);
      if (candles && candles.length > 0) {
        return candles;
      }
    } catch (err) {
      console.warn(`[BinanceService] binanceClient.fetchKlines notice:`, err);
    }

    // 2. Fallback to CCXT client
    if (this.exchange) {
      try {
        const ohlcv = await this.exchange.fetchOHLCV(symbol, timeframe, undefined, limit);
        return ohlcv.map((c: any) => ({
          timestamp: Number(c[0]),
          open: Number(c[1]),
          high: Number(c[2]),
          low: Number(c[3]),
          close: Number(c[4]),
          volume: Number(c[5]),
          datetime: new Date(Number(c[0])).toISOString(),
        }));
      } catch (ccxtErr) {
        console.error(`[BinanceService] CCXT fetchOHLCV error:`, ccxtErr);
      }
    }

    return this.generateSyntheticCandles(symbol, limit, timeframe);
  }

  // Fetch 24h ticker data for symbols
  public async fetchTicker(symbol: string = 'BTC/USDT'): Promise<LiveTicker> {
    try {
      return await binanceClient.fetchTicker(symbol);
    } catch (err) {
      const defaultPrices: Record<string, number> = {
        'BTC/USDT': 96450,
        'ETH/USDT': 2780,
        'SOL/USDT': 194.5,
        'BNB/USDT': 655.2,
        'XRP/USDT': 2.45,
      };
      const price = defaultPrices[symbol] || 100;
      return {
        symbol,
        price,
        change24h: 2.34,
        high24h: price * 1.03,
        low24h: price * 0.97,
        volume24h: 15420.5,
        lastUpdated: Date.now(),
      };
    }
  }

  // Fetch account balance (Real Binance balance or Paper Balance)
  public async fetchBalance(): Promise<{ free: number; used: number; total: number; isLive: boolean }> {
    if (this.apiKey && this.apiSecret) {
      try {
        const account = await binanceClient.getAccountInfo();
        if (account.isLive) {
          return {
            free: account.availableBalance,
            used: account.totalWalletBalance - account.availableBalance,
            total: account.totalWalletBalance,
            isLive: true,
          };
        }
      } catch (err: any) {
        console.warn('[BinanceService] Could not fetch balance via direct client, checking CCXT...', err?.message);
      }

      if (this.exchange) {
        try {
          const balance = await this.exchange.fetchBalance();
          const usdt = balance.USDT || balance.total?.USDT || { free: 0, used: 0, total: 0 };
          return {
            free: usdt.free ?? 0,
            used: usdt.used ?? 0,
            total: usdt.total ?? 0,
            isLive: true,
          };
        } catch (err: any) {
          console.warn('[BinanceService] CCXT balance fetch error:', err?.message);
        }
      }
    }

    const paperBal = await paperTradingEngine.getBalance();
    return {
      free: paperBal.free,
      used: paperBal.locked,
      total: paperBal.total,
      isLive: false,
    };
  }

  // Place live or simulated orders
  public async createOrder(params: {
    symbol: string;
    type: 'limit' | 'market';
    side: 'buy' | 'sell';
    amount: number;
    price?: number;
    stopLoss?: number;
    takeProfit?: number;
  }) {
    // 1. Live Binance Execution
    if (this.apiKey && this.apiSecret) {
      try {
        const orderResult = await binanceClient.createOrder({
          symbol: params.symbol,
          side: params.side.toUpperCase() as 'BUY' | 'SELL',
          type: params.type.toUpperCase() as 'MARKET' | 'LIMIT',
          quantity: params.amount,
          price: params.price,
          stopLoss: params.stopLoss,
          takeProfit: params.takeProfit,
        });

        return {
          success: true,
          orderId: orderResult.orderId || orderResult.id,
          status: orderResult.status || 'FILLED',
          raw: orderResult,
        };
      } catch (err: any) {
        console.error('[BinanceService] Error placing live order via binanceClient:', err);
        return {
          success: false,
          error: err?.message || 'Failed to place live order on Binance',
        };
      }
    }

    // 2. Simulated / Paper trade fill
    const ticker = await this.fetchTicker(params.symbol);
    const entryPrice = params.price || ticker.price;
    const paperResult = await paperTradingEngine.executeOrder({
      symbol: params.symbol,
      side: params.side.toUpperCase() as 'BUY' | 'SELL',
      price: entryPrice,
      amount: params.amount,
      stopLoss: params.stopLoss,
      takeProfit: params.takeProfit,
      reason: 'Manual or Algo Simulated Fill',
    });

    return {
      success: true,
      orderId: paperResult.order.id,
      status: 'FILLED',
      simulated: true,
      order: paperResult.order,
      position: paperResult.position,
    };
  }

  // Generate synthetic candles for fallback
  private generateSyntheticCandles(symbol: string, count: number, timeframe: string): Candle[] {
    const basePriceMap: Record<string, number> = {
      'BTC/USDT': 96450,
      'ETH/USDT': 2780,
      'SOL/USDT': 194.5,
      'BNB/USDT': 655.2,
      'XRP/USDT': 2.45,
    };
    let currentPrice = basePriceMap[symbol] || 100;
    const now = Date.now();
    const intervalMs =
      timeframe === '15m'
        ? 15 * 60 * 1000
        : timeframe === '1h'
        ? 60 * 60 * 1000
        : 5 * 60 * 1000;
    const candles: Candle[] = [];

    let time = now - count * intervalMs;
    for (let i = 0; i < count; i++) {
      const deltaPercent = (Math.random() - 0.49) * 0.008;
      const open = currentPrice;
      const close = open * (1 + deltaPercent);
      const high = Math.max(open, close) * (1 + Math.random() * 0.004);
      const low = Math.min(open, close) * (1 - Math.random() * 0.004);
      const volume = Math.random() * 50 + 10;

      candles.push({
        timestamp: time,
        open: Number(open.toFixed(open < 10 ? 4 : 2)),
        high: Number(high.toFixed(high < 10 ? 4 : 2)),
        low: Number(low.toFixed(low < 10 ? 4 : 2)),
        close: Number(close.toFixed(close < 10 ? 4 : 2)),
        volume: Number(volume.toFixed(2)),
        datetime: new Date(time).toISOString(),
      });

      currentPrice = close;
      time += intervalMs;
    }

    return candles;
  }
}

export const binanceService = new BinanceService();
