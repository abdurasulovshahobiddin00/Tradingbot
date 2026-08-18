import { Candle, BacktestConfig, BacktestResult, BacktestEquityPoint, TradeLog, Position } from '../types';
import { analyzeSMC, calculateRiskPositionSize } from './smc-engine';

export function runSMCBacktest(
  candles: Candle[],
  config: BacktestConfig
): BacktestResult {
  const {
    symbol,
    timeframe,
    riskPercent = 1.0,
    riskRewardRatio = 3.0,
    initialBalance = 10000,
    feePercent = 0.05,
    slippagePercent = 0.02
  } = config;

  let currentBalance = initialBalance;
  let peakEquity = initialBalance;
  let maxDrawdownPercent = 0;

  const trades: TradeLog[] = [];
  const equityCurve: BacktestEquityPoint[] = [
    {
      timestamp: candles[0]?.timestamp || Date.now(),
      date: new Date(candles[0]?.timestamp || Date.now()).toLocaleDateString(),
      equity: initialBalance,
      drawdownPercent: 0
    }
  ];

  let openPosition: Position | null = null;
  const warmup = 35; // candles required for indicators & SMC

  for (let i = warmup; i < candles.length; i++) {
    const historicalSlice = candles.slice(0, i + 1);
    const currentCandle = candles[i];
    const prevCandle = candles[i - 1];

    // 1. Check if existing open position hit SL or TP in current candle
    if (openPosition) {
      const isLong = openPosition.side === 'LONG';
      let exitPrice: number | null = null;
      let exitReason: 'TP_HIT' | 'SL_HIT' | null = null;

      if (isLong) {
        if (currentCandle.low <= openPosition.stopLoss) {
          // Hit Stop Loss
          exitPrice = openPosition.stopLoss * (1 - slippagePercent / 100);
          exitReason = 'SL_HIT';
        } else if (currentCandle.high >= openPosition.takeProfit) {
          // Hit Take Profit
          exitPrice = openPosition.takeProfit * (1 - slippagePercent / 100);
          exitReason = 'TP_HIT';
        }
      } else {
        // Short Position
        if (currentCandle.high >= openPosition.stopLoss) {
          // Hit Stop Loss
          exitPrice = openPosition.stopLoss * (1 + slippagePercent / 100);
          exitReason = 'SL_HIT';
        } else if (currentCandle.low <= openPosition.takeProfit) {
          // Hit Take Profit
          exitPrice = openPosition.takeProfit * (1 + slippagePercent / 100);
          exitReason = 'TP_HIT';
        }
      }

      if (exitPrice !== null && exitReason !== null) {
        const grossPnl = isLong
          ? (exitPrice - openPosition.entryPrice) * openPosition.amount
          : (openPosition.entryPrice - exitPrice) * openPosition.amount;

        const totalFees = (openPosition.notionalValue + (openPosition.amount * exitPrice)) * (feePercent / 100);
        const netPnl = grossPnl - totalFees;
        const pnlPercent = (netPnl / openPosition.notionalValue) * 100;

        currentBalance += netPnl;
        if (currentBalance > peakEquity) peakEquity = currentBalance;
        const currentDrawdown = ((peakEquity - currentBalance) / peakEquity) * 100;
        if (currentDrawdown > maxDrawdownPercent) maxDrawdownPercent = currentDrawdown;

        const tradeLog: TradeLog = {
          id: `bt-trade-${trades.length + 1}`,
          symbol,
          side: openPosition.side,
          entryPrice: openPosition.entryPrice,
          exitPrice: Number(exitPrice.toFixed(exitPrice < 10 ? 4 : 2)),
          amount: openPosition.amount,
          notionalValue: openPosition.notionalValue,
          pnl: Number(netPnl.toFixed(2)),
          pnlPercentage: Number(pnlPercent.toFixed(2)),
          riskRewardRatio,
          result: netPnl > 0 ? 'WIN' : 'LOSS',
          strategy: openPosition.strategy || 'SMC_ORDER_BLOCK',
          reason: exitReason === 'TP_HIT' ? '1:3 TP Target Reached' : 'Stop Loss Triggered',
          exitReason,
          openedAt: openPosition.openedAt,
          closedAt: new Date(currentCandle.timestamp).toISOString(),
          isPaperTrade: true,
          tradeDurationMinutes: Math.round((currentCandle.timestamp - new Date(openPosition.openedAt).getTime()) / 60000)
        };

        trades.push(tradeLog);
        openPosition = null;

        equityCurve.push({
          timestamp: currentCandle.timestamp,
          date: new Date(currentCandle.timestamp).toLocaleDateString(),
          equity: Number(currentBalance.toFixed(2)),
          drawdownPercent: Number(currentDrawdown.toFixed(2)),
          tradePnl: Number(netPnl.toFixed(2))
        });
      }
    }

    // 2. Scan for new SMC trade setups if no open position
    if (!openPosition && i < candles.length - 1) {
      const { signals } = analyzeSMC(symbol, timeframe, historicalSlice, {
        riskPercent,
        riskRewardRatio
      });

      if (signals.length > 0) {
        const signal = signals[0];
        const entryPrice = currentCandle.close * (1 + (signal.side === 'BUY' ? slippagePercent : -slippagePercent) / 100);
        const { riskAmount, lotSize, notionalValue } = calculateRiskPositionSize(
          currentBalance,
          riskPercent,
          entryPrice,
          signal.stopLoss
        );

        if (lotSize > 0 && notionalValue > 0) {
          openPosition = {
            id: `bt-pos-${i}`,
            symbol,
            side: signal.side === 'BUY' ? 'LONG' : 'SHORT',
            entryPrice: Number(entryPrice.toFixed(entryPrice < 10 ? 4 : 2)),
            currentPrice: entryPrice,
            stopLoss: signal.stopLoss,
            takeProfit: signal.takeProfit,
            amount: lotSize,
            notionalValue,
            pnl: 0,
            pnlPercentage: 0,
            riskAmount,
            riskRewardRatio,
            status: 'OPEN',
            openedAt: new Date(currentCandle.timestamp).toISOString(),
            isPaperTrade: true,
            strategy: signal.strategy
          };
        }
      }
    }
  }

  // Calculate statistics
  const totalTrades = trades.length;
  const wins = trades.filter(t => t.result === 'WIN');
  const losses = trades.filter(t => t.result === 'LOSS');
  const winCount = wins.length;
  const lossCount = losses.length;
  const winRate = totalTrades > 0 ? Number(((winCount / totalTrades) * 100).toFixed(1)) : 0;

  const totalGrossWin = wins.reduce((sum, t) => sum + t.pnl, 0);
  const totalGrossLoss = Math.abs(losses.reduce((sum, t) => sum + t.pnl, 0));
  const profitFactor = totalGrossLoss > 0 ? Number((totalGrossWin / totalGrossLoss).toFixed(2)) : totalGrossWin > 0 ? 99 : 0;

  const netProfit = Number((currentBalance - initialBalance).toFixed(2));
  const netProfitPercent = Number(((netProfit / initialBalance) * 100).toFixed(2));

  const avgWin = winCount > 0 ? Number((totalGrossWin / winCount).toFixed(2)) : 0;
  const avgLoss = lossCount > 0 ? Number((totalGrossLoss / lossCount).toFixed(2)) : 0;

  // Simple Sharpe Approximation
  const returns = trades.map(t => t.pnlPercentage);
  const avgReturn = returns.length > 0 ? returns.reduce((a, b) => a + b, 0) / returns.length : 0;
  const variance = returns.length > 1
    ? returns.reduce((acc, r) => acc + Math.pow(r - avgReturn, 2), 0) / (returns.length - 1)
    : 1;
  const stdDev = Math.sqrt(variance) || 1;
  const sharpeRatio = Number((avgReturn / stdDev).toFixed(2));

  return {
    config,
    summary: {
      totalTrades,
      winCount,
      lossCount,
      winRate,
      initialBalance,
      finalEquity: Number(currentBalance.toFixed(2)),
      netProfit,
      netProfitPercent,
      profitFactor,
      maxDrawdownPercent: Number(maxDrawdownPercent.toFixed(2)),
      avgWin,
      avgLoss,
      avgRiskRewardRatio: riskRewardRatio,
      sharpeRatio
    },
    equityCurve,
    trades,
    candlesAnalyzed: candles.length,
    executedAt: new Date().toISOString()
  };
}
