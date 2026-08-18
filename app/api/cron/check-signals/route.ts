import { binanceService } from '@/src/lib/binance-service';
import { dbStore } from '@/src/lib/supabase-client';
import { analyzeSMC, calculateRiskPositionSize } from '@/src/lib/smc-engine';
import { Position } from '@/src/types';

export const dynamic = 'force-dynamic';

// Next.js App Router Route Handler for Vercel Cron: /api/cron/check-signals
export async function GET(request: Request) {
  return handleCronSignalCheck(request, 'VERCEL_CRON');
}

export async function POST(request: Request) {
  return handleCronSignalCheck(request, 'MANUAL_TRIGGER');
}

async function handleCronSignalCheck(request: Request, source: string) {
  try {
    const authHeader = request.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET;

    if (cronSecret && authHeader && authHeader !== `Bearer ${cronSecret}`) {
      // Optional Vercel Cron Secret validation
    }

    const settings = dbStore.getSettings();
    const now = new Date();
    const nextCron = new Date(now.getTime() + (settings.cronIntervalMinutes || 5) * 60 * 1000);

    dbStore.updateSettings({
      lastCronRunAt: now.toISOString(),
      nextCronRunAt: nextCron.toISOString(),
    });

    dbStore.addLog('INFO', 'CRON', `[${source}] Vercel Cron scanning ${settings.selectedPairs.length} pairs...`);

    const openPositions = dbStore.getPositions();
    const scanResults: any[] = [];
    const newPositionsOpened: Position[] = [];
    const positionsClosed: any[] = [];

    // 1. Check open positions for TP (1:3 R:R) or SL hit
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

        // 1:3 Take Profit check
        if (isLong && currentPrice >= pos.takeProfit) {
          const closed = dbStore.closePosition(pos.id, pos.takeProfit, 'TP_HIT');
          if (closed) positionsClosed.push(closed);
        } else if (!isLong && currentPrice <= pos.takeProfit) {
          const closed = dbStore.closePosition(pos.id, pos.takeProfit, 'TP_HIT');
          if (closed) positionsClosed.push(closed);
        }
        // Stop Loss check
        else if (isLong && currentPrice <= pos.stopLoss) {
          const closed = dbStore.closePosition(pos.id, pos.stopLoss, 'SL_HIT');
          if (closed) positionsClosed.push(closed);
        } else if (!isLong && currentPrice >= pos.stopLoss) {
          const closed = dbStore.closePosition(pos.id, pos.stopLoss, 'SL_HIT');
          if (closed) positionsClosed.push(closed);
        }
      } catch (err) {
        // continue
      }
    }

    // 2. Scan pairs for SMC entry setups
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

          const currentPositions = dbStore.getPositions();
          const alreadyInPosition = currentPositions.some((p) => p.symbol === symbol && p.status === 'OPEN');

          if (settings.isRunning && !alreadyInPosition && currentPositions.length < settings.maxOpenPositions) {
            const currentPrice = candles[candles.length - 1].close;
            const { riskAmount, lotSize, notionalValue } = calculateRiskPositionSize(
              settings.balance,
              settings.riskPercent,
              currentPrice,
              signal.stopLoss
            );

            if (lotSize > 0 && notionalValue > 0) {
              const newPos: Position = {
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
                isPaperTrade: settings.mode === 'PAPER',
                signalId: signal.id,
                strategy: signal.strategy,
              };

              if (settings.mode !== 'PAPER') {
                await binanceService.createOrder({
                  symbol,
                  type: 'market',
                  side: signal.side === 'BUY' ? 'buy' : 'sell',
                  amount: lotSize,
                  stopLoss: signal.stopLoss,
                  takeProfit: signal.takeProfit,
                });
              }

              dbStore.addPosition(newPos);
              newPositionsOpened.push(newPos);
            }
          }
        }

        scanResults.push({
          symbol,
          timeframe: settings.timeframe,
          signalsCount: analysis.signals.length,
          activeSignal: analysis.signals[0] || null,
        });
      } catch (err: any) {
        dbStore.addLog('ERROR', 'CRON', `Error scanning ${symbol}: ${err?.message}`);
      }
    }

    return Response.json({
      success: true,
      message: 'Signals checked and strategy execution processed.',
      data: {
        timestamp: now.toISOString(),
        nextRunAt: nextCron.toISOString(),
        pairsScanned: settings.selectedPairs.length,
        scanResults,
        newPositionsOpened,
        positionsClosed,
        currentBalance: dbStore.getSettings().balance,
        activePositionsCount: dbStore.getPositions().length,
      },
    });
  } catch (err: any) {
    return Response.json({ success: false, error: err?.message }, { status: 500 });
  }
}
