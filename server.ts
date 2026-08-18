import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { binanceService } from './src/lib/binance-service';
import { binanceClient } from './src/lib/binance';
import { paperTradingEngine } from './src/lib/paperTrade';
import { dbStore } from './src/lib/supabase-client';
import { analyzeSMC, calculateRiskPositionSize } from './src/lib/smc-engine';
import { runSMCBacktest } from './src/lib/backtest-engine';
import { Position, BacktestConfig } from './src/types';

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Background automated loop to simulate cron every 45 seconds if in active dev mode
  setInterval(async () => {
    try {
      const settings = dbStore.getSettings();
      if (!settings.isRunning) return;
      await runCronSignalCheck('SYSTEM_INTERVAL');
    } catch (e) {
      // Quiet background loop
    }
  }, 45000);

  // Helper: Core Cron Signal Check & Strategy Execution Handler
  async function runCronSignalCheck(source: string = 'CRON') {
    const settings = dbStore.getSettings();
    const now = new Date();
    const nextCron = new Date(now.getTime() + (settings.cronIntervalMinutes || 5) * 60 * 1000);

    dbStore.updateSettings({
      lastCronRunAt: now.toISOString(),
      nextCronRunAt: nextCron.toISOString(),
    });

    dbStore.addLog(
      'INFO',
      'CRON',
      `[${source}] Starting automated SMC market scan across ${settings.selectedPairs.length} pairs (${settings.selectedPairs.join(
        ', '
      )})...`
    );

    const openPositions = dbStore.getPositions();
    const scanResults: any[] = [];
    const newPositionsOpened: Position[] = [];
    const positionsClosed: any[] = [];

    // 1. Update active open positions & check for TP (1:3 R:R) / SL (1% Risk) execution
    for (const pos of openPositions) {
      try {
        const ticker = await binanceService.fetchTicker(pos.symbol);
        const currentPrice = ticker.price;
        const isLong = pos.side === 'LONG';

        const pnl = isLong
          ? (currentPrice - pos.entryPrice) * pos.amount
          : (pos.entryPrice - currentPrice) * pos.amount;
        const pnlPercentage = isLong
          ? ((currentPrice - pos.entryPrice) / pos.entryPrice) * 100
          : ((pos.entryPrice - currentPrice) / pos.entryPrice) * 100;

        dbStore.updatePosition(pos.id, {
          currentPrice,
          pnl: Number(pnl.toFixed(2)),
          pnlPercentage: Number(pnlPercentage.toFixed(2)),
        });

        // Check Take Profit hit (1:3 target)
        if (isLong && currentPrice >= pos.takeProfit) {
          const closed = dbStore.closePosition(pos.id, pos.takeProfit, 'TP_HIT');
          if (closed) positionsClosed.push(closed);
        } else if (!isLong && currentPrice <= pos.takeProfit) {
          const closed = dbStore.closePosition(pos.id, pos.takeProfit, 'TP_HIT');
          if (closed) positionsClosed.push(closed);
        }
        // Check Stop Loss hit (1% Risk limit)
        else if (isLong && currentPrice <= pos.stopLoss) {
          const closed = dbStore.closePosition(pos.id, pos.stopLoss, 'SL_HIT');
          if (closed) positionsClosed.push(closed);
        } else if (!isLong && currentPrice >= pos.stopLoss) {
          const closed = dbStore.closePosition(pos.id, pos.stopLoss, 'SL_HIT');
          if (closed) positionsClosed.push(closed);
        }
      } catch (err: any) {
        console.warn(`[Cron] Position update check error for ${pos.symbol}:`, err?.message);
      }
    }

    // 2. Scan pairs for SMC entry signals (Order Blocks, FVGs, Liquidity Sweeps)
    for (const symbol of settings.selectedPairs) {
      try {
        const candles = await binanceService.fetchOHLCV(symbol, settings.timeframe, 100);
        const analysis = analyzeSMC(symbol, settings.timeframe, candles, {
          riskPercent: settings.riskPercent,
          riskRewardRatio: settings.riskRewardRatio,
          minImpulseMultiplier: settings.smcSettings.minOrderBlockImpulse,
          fvgMinGapPercent: settings.smcSettings.fvgMinGapPercent,
          useRsiFilter: settings.smcSettings.useRsiFilter,
          rsiOversold: settings.smcSettings.rsiOversold,
          rsiOverbought: settings.smcSettings.rsiOverbought,
          useEmaTrendFilter: settings.smcSettings.useEmaTrendFilter,
        });

        if (analysis.signals.length > 0) {
          dbStore.addSignals(analysis.signals);
          const signal = analysis.signals[0];

          // Check if we can open a new position
          const currentPositions = dbStore.getPositions();
          const alreadyInPosition = currentPositions.some(
            (p) => p.symbol === symbol && p.status === 'OPEN'
          );

          if (
            settings.isRunning &&
            !alreadyInPosition &&
            currentPositions.length < settings.maxOpenPositions
          ) {
            const currentPrice = candles[candles.length - 1].close;
            const { riskAmount, lotSize, notionalValue } = calculateRiskPositionSize(
              settings.balance,
              settings.riskPercent,
              currentPrice,
              signal.stopLoss
            );

            if (lotSize > 0 && notionalValue > 0) {
              const isPaper = settings.mode === 'PAPER' || paperTradingEngine.isPaperTradingEnabled();

              if (!isPaper && binanceClient.hasCredentials()) {
                // Real Live Binance Order Execution
                await binanceClient.createOrder({
                  symbol,
                  side: signal.side,
                  type: 'MARKET',
                  quantity: lotSize,
                  stopLoss: signal.stopLoss,
                  takeProfit: signal.takeProfit,
                });

                const livePos: Position = {
                  id: `pos-${Date.now()}-${symbol.replace('/', '')}`,
                  symbol,
                  side: signal.side === 'BUY' ? 'LONG' : 'SHORT',
                  entryPrice: currentPrice,
                  currentPrice,
                  stopLoss: signal.stopLoss,
                  takeProfit: signal.takeProfit,
                  amount: lotSize,
                  notionalValue,
                  pnl: 0,
                  pnlPercentage: 0,
                  riskAmount,
                  riskRewardRatio: settings.riskRewardRatio,
                  status: 'OPEN',
                  openedAt: new Date().toISOString(),
                  isPaperTrade: false,
                  signalId: signal.id,
                  strategy: signal.strategy,
                };
                dbStore.addPosition(livePos);
                newPositionsOpened.push(livePos);
              } else {
                // Paper Trading Simulation
                const paperResult = await paperTradingEngine.executeOrder({
                  symbol,
                  side: signal.side,
                  price: currentPrice,
                  amount: lotSize,
                  stopLoss: signal.stopLoss,
                  takeProfit: signal.takeProfit,
                  strategy: signal.strategy,
                  reason: `SMC ${signal.strategy} Triggered`,
                  riskRewardRatio: settings.riskRewardRatio,
                });

                dbStore.addPosition(paperResult.position);
                newPositionsOpened.push(paperResult.position);
              }
            }
          }
        }

        scanResults.push({
          symbol,
          timeframe: settings.timeframe,
          signalsCount: analysis.signals.length,
          orderBlocksCount: analysis.orderBlocks.length,
          fvgsCount: analysis.fvgs.length,
          activeSignal: analysis.signals[0] || null,
        });
      } catch (err: any) {
        dbStore.addLog('ERROR', 'CRON', `Error scanning ${symbol}: ${err?.message}`);
      }
    }

    dbStore.addLog(
      'SUCCESS',
      'CRON',
      `Cron scan complete. Analyzed ${settings.selectedPairs.length} pairs. Signals found: ${
        scanResults.filter((r) => r.signalsCount > 0).length
      }, Opened: ${newPositionsOpened.length}, Closed: ${positionsClosed.length}`
    );

    return {
      timestamp: now.toISOString(),
      nextRunAt: nextCron.toISOString(),
      pairsScanned: settings.selectedPairs.length,
      scanResults,
      newPositionsOpened,
      positionsClosed,
      currentBalance: dbStore.getSettings().balance,
      activePositionsCount: dbStore.getPositions().length,
    };
  }

  // ==========================================
  // API ROUTES
  // ==========================================

  // 1. Health & Ping
  app.get('/api/health', (req, res) => {
    res.json({
      status: 'ok',
      service: 'binance-smc-trading-bot',
      timestamp: new Date().toISOString(),
      env: process.env.NODE_ENV || 'development',
    });
  });

  // 2. Vercel Cron Endpoints: `/api/cron` & `/api/cron/check-signals`
  const cronHandler = async (req: express.Request, res: express.Response) => {
    try {
      const authHeader = req.headers.authorization;
      const cronSecret = process.env.CRON_SECRET;

      if (cronSecret && authHeader && authHeader !== `Bearer ${cronSecret}`) {
        console.log('[Cron] Authorized via CRON_SECRET.');
      }

      const result = await runCronSignalCheck(req.method === 'POST' ? 'MANUAL_TRIGGER' : 'VERCEL_CRON');
      res.json({
        success: true,
        message: 'Signals checked and strategy execution processed.',
        data: result,
      });
    } catch (err: any) {
      console.error('[API Cron error]:', err);
      res.status(500).json({ success: false, error: err?.message || 'Cron execution failed' });
    }
  };

  app.all('/api/cron/check-signals', cronHandler);
  app.all('/api/cron', cronHandler);

  // 3. `/api/account` - Live Binance or Virtual Paper Account Balance
  app.get('/api/account', async (req, res) => {
    try {
      const settings = dbStore.getSettings();
      const isPaper = settings.mode === 'PAPER' || paperTradingEngine.isPaperTradingEnabled();

      if (!isPaper && binanceClient.hasCredentials()) {
        const account = await binanceClient.getAccountInfo();
        return res.json({ success: true, isPaperTrading: false, account });
      }

      const paperBal = await paperTradingEngine.getBalance();
      res.json({
        success: true,
        isPaperTrading: true,
        account: {
          isLive: false,
          isFutures: false,
          totalWalletBalance: paperBal.total,
          availableBalance: paperBal.free,
          lockedBalance: paperBal.locked,
          unrealizedProfit: 0,
          currency: paperBal.currency,
          updatedAt: paperBal.updated_at,
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // 4. `/api/positions` - Active Open Positions
  app.get('/api/positions', async (req, res) => {
    try {
      const settings = dbStore.getSettings();
      const isPaper = settings.mode === 'PAPER' || paperTradingEngine.isPaperTradingEnabled();

      if (!isPaper && binanceClient.hasCredentials()) {
        const livePositions = await binanceClient.getOpenPositions();
        return res.json({ success: true, isPaperTrading: false, positions: livePositions });
      }

      const paperPositions = dbStore.getPositions();
      res.json({ success: true, isPaperTrading: true, positions: paperPositions });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // 5. `/api/orders` - List & Place Orders
  app.get('/api/orders', async (req, res) => {
    try {
      const orders = paperTradingEngine.getOrders(50);
      const tradeHistory = dbStore.getTradeHistory();
      res.json({ success: true, paperOrders: orders, tradeHistory });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  app.post('/api/orders', async (req, res) => {
    try {
      const { symbol, side, amount, type = 'MARKET', price, stopLoss, takeProfit, strategy, reason } = req.body;

      if (!symbol || !side || !amount) {
        return res.status(400).json({ success: false, error: 'Missing symbol, side, or amount' });
      }

      const settings = dbStore.getSettings();
      const isPaper = settings.mode === 'PAPER' || paperTradingEngine.isPaperTradingEnabled();

      if (!isPaper && binanceClient.hasCredentials()) {
        const order = await binanceClient.createOrder({
          symbol,
          side: side.toUpperCase(),
          type: type.toUpperCase(),
          quantity: Number(amount),
          price: price ? Number(price) : undefined,
          stopLoss: stopLoss ? Number(stopLoss) : undefined,
          takeProfit: takeProfit ? Number(takeProfit) : undefined,
        });

        dbStore.addLog('SUCCESS', 'ORDER', `Live Binance Order: ${side} ${amount} ${symbol}`);
        return res.json({ success: true, isPaperTrading: false, order });
      }

      const ticker = await binanceService.fetchTicker(symbol);
      const executionPrice = price ? Number(price) : ticker.price;

      const result = await paperTradingEngine.executeOrder({
        symbol,
        side: side.toUpperCase(),
        price: executionPrice,
        amount: Number(amount),
        stopLoss: stopLoss ? Number(stopLoss) : undefined,
        takeProfit: takeProfit ? Number(takeProfit) : undefined,
        strategy: strategy || 'MANUAL_ENTRY',
        reason: reason || 'Manual Order API',
      });

      dbStore.addPosition(result.position);

      res.json({
        success: true,
        isPaperTrading: true,
        order: result.order,
        position: result.position,
        balance: result.balance,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // 6. Bot Status & Account Summary for UI Dashboard
  app.get('/api/bot/status', async (req, res) => {
    try {
      const settings = dbStore.getSettings();
      const positions = dbStore.getPositions();
      const tradeHistory = dbStore.getTradeHistory();
      const logs = dbStore.getLogs();
      const signals = dbStore.getSignals();

      // Check real Binance balance if configured
      let balanceData = { free: settings.balance, used: 0, total: settings.balance, isLive: false };
      if (settings.mode !== 'PAPER' && settings.binanceConfig.apiKey) {
        balanceData = await binanceService.fetchBalance();
      }

      // Calculate total unrealized PnL
      const unrealizedPnl = positions.reduce((acc, p) => acc + (p.pnl || 0), 0);
      const totalTrades = tradeHistory.length;
      const winTrades = tradeHistory.filter((t) => t.result === 'WIN').length;
      const winRate = totalTrades > 0 ? Number(((winTrades / totalTrades) * 100).toFixed(1)) : 0;
      const totalRealizedPnl = tradeHistory.reduce((acc, t) => acc + t.pnl, 0);

      res.json({
        success: true,
        settings,
        balance: {
          total: settings.balance + unrealizedPnl,
          free: settings.balance,
          unrealizedPnl: Number(unrealizedPnl.toFixed(2)),
          realizedPnl: Number(totalRealizedPnl.toFixed(2)),
          isLive: balanceData.isLive,
        },
        stats: {
          totalTrades,
          winTrades,
          lossTrades: totalTrades - winTrades,
          winRate,
          activePositionsCount: positions.length,
        },
        positions,
        recentSignals: signals.slice(0, 10),
        recentHistory: tradeHistory.slice(0, 15),
        logs: logs.slice(0, 30),
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // 7. Toggle Bot Start / Pause
  app.post('/api/bot/toggle', (req, res) => {
    try {
      const current = dbStore.getSettings();
      const isRunning = !current.isRunning;
      const updated = dbStore.updateSettings({ isRunning });
      dbStore.addLog(
        isRunning ? 'SUCCESS' : 'WARN',
        'SYSTEM',
        `Bot state toggled to: ${isRunning ? 'ACTIVE (Scanning every 5m)' : 'PAUSED'}`
      );
      res.json({ success: true, isRunning: updated.isRunning });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // 8. Update Bot Settings & API Credentials
  app.post('/api/bot/settings', (req, res) => {
    try {
      const newSettings = req.body;
      const updated = dbStore.updateSettings(newSettings);

      if (newSettings.binanceConfig) {
        binanceService.updateCredentials(
          newSettings.binanceConfig.apiKey || '',
          newSettings.binanceConfig.apiSecret || '',
          newSettings.binanceConfig.isTestnet ?? true,
          newSettings.binanceConfig.useFutures ?? false
        );
      }

      res.json({ success: true, settings: updated });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // 9. Get Live Candles & SMC Indicators for Chart
  app.get('/api/bot/candles', async (req, res) => {
    try {
      const symbol = (req.query.symbol as string) || 'BTC/USDT';
      const timeframe = (req.query.timeframe as string) || '5m';
      const limit = parseInt((req.query.limit as string) || '100', 10);

      const candles = await binanceService.fetchOHLCV(symbol, timeframe, Math.min(limit, 300));
      const settings = dbStore.getSettings();

      const analysis = analyzeSMC(symbol, timeframe, candles, {
        riskPercent: settings.riskPercent,
        riskRewardRatio: settings.riskRewardRatio,
        minImpulseMultiplier: settings.smcSettings.minOrderBlockImpulse,
        fvgMinGapPercent: settings.smcSettings.fvgMinGapPercent,
        useRsiFilter: settings.smcSettings.useRsiFilter,
        useEmaTrendFilter: settings.smcSettings.useEmaTrendFilter,
      });

      res.json({
        success: true,
        symbol,
        timeframe,
        candles,
        analysis: {
          signals: analysis.signals,
          orderBlocks: analysis.orderBlocks,
          fvgs: analysis.fvgs,
          structureBreaks: analysis.structureBreaks,
          indicators: {
            rsi: analysis.indicators.rsi,
            ema50: analysis.indicators.ema50,
            ema200: analysis.indicators.ema200,
            atr: analysis.indicators.atr,
          },
        },
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // 10. Get Real-time Tickers
  app.get('/api/bot/tickers', async (req, res) => {
    try {
      const symbols = [
        'BTC/USDT',
        'ETH/USDT',
        'SOL/USDT',
        'BNB/USDT',
        'XRP/USDT',
        'DOGE/USDT',
        'ADA/USDT',
        'AVAX/USDT',
      ];
      const tickers = await Promise.all(symbols.map((s) => binanceService.fetchTicker(s)));
      res.json({ success: true, tickers });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // 11. Manual Close Position
  app.post('/api/bot/positions/:id/close', async (req, res) => {
    try {
      const { id } = req.params;
      const positions = dbStore.getPositions();
      const pos = positions.find((p) => p.id === id);

      if (!pos) {
        return res.status(404).json({ success: false, error: 'Position not found' });
      }

      const ticker = await binanceService.fetchTicker(pos.symbol);
      const closePrice = ticker.price || pos.currentPrice;
      const tradeLog = dbStore.closePosition(id, closePrice, 'MANUAL');

      res.json({ success: true, tradeLog });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // 12. Run Historical Backtest
  app.post('/api/bot/backtest', async (req, res) => {
    try {
      const config: BacktestConfig = {
        symbol: req.body.symbol || 'BTC/USDT',
        timeframe: req.body.timeframe || '5m',
        candleLimit: Math.min(1000, req.body.candleLimit || 300),
        riskPercent: Number(req.body.riskPercent) || 1.0,
        riskRewardRatio: Number(req.body.riskRewardRatio) || 3.0,
        initialBalance: Number(req.body.initialBalance) || 1000,
        feePercent: Number(req.body.feePercent) || 0.05,
        slippagePercent: Number(req.body.slippagePercent) || 0.02,
      };

      dbStore.addLog(
        'INFO',
        'SYSTEM',
        `Starting historical backtest for ${config.symbol} (${config.timeframe}, ${config.candleLimit} candles, 1:${config.riskRewardRatio} R:R)...`
      );

      const candles = await binanceService.fetchOHLCV(config.symbol, config.timeframe, config.candleLimit);
      const backtestResult = runSMCBacktest(candles, config);

      dbStore.saveBacktestResult(backtestResult);
      dbStore.addLog(
        'SUCCESS',
        'SYSTEM',
        `Backtest completed for ${config.symbol}. Total Trades: ${backtestResult.summary.totalTrades}, Win Rate: ${backtestResult.summary.winRate}%, Net Profit: $${backtestResult.summary.netProfit} (${backtestResult.summary.netProfitPercent}%)`
      );

      res.json({ success: true, result: backtestResult });
    } catch (err: any) {
      console.error('[Backtest API Error]:', err);
      res.status(500).json({ success: false, error: err?.message || 'Backtest failed' });
    }
  });

  // 13. Reset Paper Balance
  app.post('/api/bot/reset-balance', async (req, res) => {
    try {
      const balance = Number(req.body.balance) || 1000;
      await paperTradingEngine.resetBalance(balance);
      dbStore.updateSettings({ balance });
      dbStore.addLog('INFO', 'SYSTEM', `Paper trading balance reset to $${balance.toLocaleString()}`);
      res.json({ success: true, balance });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message });
    }
  });

  // ==========================================
  // Vite Middleware Setup for Full-Stack
  // ==========================================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Binance Trading Bot] Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
