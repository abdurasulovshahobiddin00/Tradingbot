import { Candle, OrderBlock, FVG, StructureBreak, SMCSignal, TradeSide } from '../types';

export interface SMCEngineOptions {
  riskPercent?: number; // e.g. 1.0 = 1%
  riskRewardRatio?: number; // e.g. 3.0 = 1:3 R:R
  minImpulseMultiplier?: number; // e.g. 1.5x ATR
  fvgMinGapPercent?: number; // e.g. 0.1%
  useRsiFilter?: boolean;
  rsiOversold?: number;
  rsiOverbought?: number;
  useEmaTrendFilter?: boolean;
}

// Indicator helpers
export function calculateEMA(candles: Candle[], period: number): number[] {
  const k = 2 / (period + 1);
  const emaValues: number[] = [];
  
  if (candles.length < period) return candles.map(c => c.close);
  
  // First EMA is SMA of first 'period' candles
  let sum = 0;
  for (let i = 0; i < period; i++) {
    sum += candles[i].close;
    emaValues.push(sum / (i + 1));
  }
  
  let currentEma = sum / period;
  emaValues[period - 1] = currentEma;
  
  for (let i = period; i < candles.length; i++) {
    currentEma = candles[i].close * k + currentEma * (1 - k);
    emaValues.push(currentEma);
  }
  
  return emaValues;
}

export function calculateRSI(candles: Candle[], period: number = 14): number[] {
  const rsi: number[] = [];
  if (candles.length <= period) {
    return candles.map(() => 50);
  }

  const changes: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    changes.push(candles[i].close - candles[i - 1].close);
  }

  let gains = 0;
  let losses = 0;

  for (let i = 0; i < period; i++) {
    if (changes[i] >= 0) gains += changes[i];
    else losses += Math.abs(changes[i]);
  }

  let avgGain = gains / period;
  let avgLoss = losses / period;

  for (let i = 0; i < period; i++) {
    rsi.push(50);
  }

  const firstRS = avgLoss === 0 ? 100 : avgGain / avgLoss;
  rsi.push(100 - (100 / (1 + firstRS)));

  for (let i = period; i < changes.length; i++) {
    const change = changes[i];
    const gain = change > 0 ? change : 0;
    const loss = change < 0 ? Math.abs(change) : 0;

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;

    if (avgLoss === 0) {
      rsi.push(100);
    } else {
      const rs = avgGain / avgLoss;
      rsi.push(100 - (100 / (1 + rs)));
    }
  }

  return rsi;
}

export function calculateATR(candles: Candle[], period: number = 14): number[] {
  const tr: number[] = [];
  const atr: number[] = [];

  for (let i = 0; i < candles.length; i++) {
    if (i === 0) {
      tr.push(candles[i].high - candles[i].low);
    } else {
      const highLow = candles[i].high - candles[i].low;
      const highPrevClose = Math.abs(candles[i].high - candles[i - 1].close);
      const lowPrevClose = Math.abs(candles[i].low - candles[i - 1].close);
      tr.push(Math.max(highLow, highPrevClose, lowPrevClose));
    }
  }

  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    if (i < period) {
      sum += tr[i];
      atr.push(sum / (i + 1));
    } else if (i === period) {
      sum += tr[i];
      let val = sum / period;
      atr.push(val);
    } else {
      const prevAtr = atr[i - 1];
      const currentAtr = (prevAtr * (period - 1) + tr[i]) / period;
      atr.push(currentAtr);
    }
  }

  return atr;
}

// Find Fractals (Swing Highs and Lows)
export function findSwingPoints(candles: Candle[], lookback: number = 2) {
  const swingHighs: Array<{ index: number; price: number; timestamp: number }> = [];
  const swingLows: Array<{ index: number; price: number; timestamp: number }> = [];

  for (let i = lookback; i < candles.length - lookback; i++) {
    let isHigh = true;
    let isLow = true;

    for (let j = 1; j <= lookback; j++) {
      if (candles[i].high <= candles[i - j].high || candles[i].high <= candles[i + j].high) {
        isHigh = false;
      }
      if (candles[i].low >= candles[i - j].low || candles[i].low >= candles[i + j].low) {
        isLow = false;
      }
    }

    if (isHigh) {
      swingHighs.push({ index: i, price: candles[i].high, timestamp: candles[i].timestamp });
    }
    if (isLow) {
      swingLows.push({ index: i, price: candles[i].low, timestamp: candles[i].timestamp });
    }
  }

  return { swingHighs, swingLows };
}

// Find Fair Value Gaps (FVG)
export function findFairValueGaps(candles: Candle[], minGapPercent: number = 0.05): FVG[] {
  const fvgs: FVG[] = [];

  for (let i = 2; i < candles.length; i++) {
    const c1 = candles[i - 2];
    const c2 = candles[i - 1];
    const c3 = candles[i];

    // Bullish FVG: Candle 1 High < Candle 3 Low
    if (c3.low > c1.high) {
      const gapPercent = ((c3.low - c1.high) / c1.high) * 100;
      if (gapPercent >= minGapPercent) {
        // Check if mitigated by future candles
        let filled = false;
        for (let j = i + 1; j < candles.length; j++) {
          if (candles[j].low <= c1.high) {
            filled = true;
            break;
          }
        }
        fvgs.push({
          id: `fvg-bull-${c2.timestamp}-${i}`,
          type: 'BULLISH',
          top: c3.low,
          bottom: c1.high,
          timestamp: c2.timestamp,
          candleIndex: i - 1,
          filled
        });
      }
    }

    // Bearish FVG: Candle 1 Low > Candle 3 High
    if (c3.high < c1.low) {
      const gapPercent = ((c1.low - c3.high) / c1.low) * 100;
      if (gapPercent >= minGapPercent) {
        let filled = false;
        for (let j = i + 1; j < candles.length; j++) {
          if (candles[j].high >= c1.low) {
            filled = true;
            break;
          }
        }
        fvgs.push({
          id: `fvg-bear-${c2.timestamp}-${i}`,
          type: 'BEARISH',
          top: c1.low,
          bottom: c3.high,
          timestamp: c2.timestamp,
          candleIndex: i - 1,
          filled
        });
      }
    }
  }

  return fvgs;
}

// Detect Order Blocks (OB)
export function findOrderBlocks(candles: Candle[], atrList: number[], minImpulseMultiplier: number = 1.5): OrderBlock[] {
  const orderBlocks: OrderBlock[] = [];
  const minLookback = 3;

  for (let i = minLookback; i < candles.length - 2; i++) {
    const prevCandle = candles[i];
    const nextCandle = candles[i + 1];
    const atr = atrList[i] || (candles[i].high - candles[i].low);

    const isPrevBearish = prevCandle.close < prevCandle.open;
    const isPrevBullish = prevCandle.close > prevCandle.open;

    const nextBody = Math.abs(nextCandle.close - nextCandle.open);
    const hasDisplacement = nextBody >= atr * minImpulseMultiplier;

    // Bullish Order Block: Last bearish candle before strong displacement upwards
    if (isPrevBearish && nextCandle.close > nextCandle.open && hasDisplacement && nextCandle.close > prevCandle.high) {
      let mitigated = false;
      for (let j = i + 2; j < candles.length; j++) {
        if (candles[j].low <= prevCandle.low) {
          mitigated = true; // Invalidated below OB low
          break;
        }
      }

      orderBlocks.push({
        id: `ob-bull-${prevCandle.timestamp}`,
        type: 'BULLISH',
        high: prevCandle.high,
        low: prevCandle.low,
        startTimestamp: prevCandle.timestamp,
        candleIndex: i,
        mitigated,
        strength: Math.min(100, Math.round((nextBody / atr) * 40))
      });
    }

    // Bearish Order Block: Last bullish candle before strong displacement downwards
    if (isPrevBullish && nextCandle.close < nextCandle.open && hasDisplacement && nextCandle.close < prevCandle.low) {
      let mitigated = false;
      for (let j = i + 2; j < candles.length; j++) {
        if (candles[j].high >= prevCandle.high) {
          mitigated = true; // Invalidated above OB high
          break;
        }
      }

      orderBlocks.push({
        id: `ob-bear-${prevCandle.timestamp}`,
        type: 'BEARISH',
        high: prevCandle.high,
        low: prevCandle.low,
        startTimestamp: prevCandle.timestamp,
        candleIndex: i,
        mitigated,
        strength: Math.min(100, Math.round((nextBody / atr) * 40))
      });
    }
  }

  return orderBlocks;
}

// Detect Structure Breaks (BOS / CHoCH)
export function findStructureBreaks(candles: Candle[], swingPoints: ReturnType<typeof findSwingPoints>): StructureBreak[] {
  const breaks: StructureBreak[] = [];
  const { swingHighs, swingLows } = swingPoints;

  // Track recent breaks of swing highs (Bullish BOS)
  for (const sh of swingHighs) {
    for (let i = sh.index + 1; i < candles.length; i++) {
      if (candles[i].close > sh.price) {
        breaks.push({
          id: `bos-bull-${sh.timestamp}-${candles[i].timestamp}`,
          type: 'BOS',
          direction: 'BULLISH',
          priceLevel: sh.price,
          timestamp: sh.timestamp,
          brokenAtTimestamp: candles[i].timestamp
        });
        break;
      }
    }
  }

  // Track recent breaks of swing lows (Bearish BOS)
  for (const sl of swingLows) {
    for (let i = sl.index + 1; i < candles.length; i++) {
      if (candles[i].close < sl.price) {
        breaks.push({
          id: `bos-bear-${sl.timestamp}-${candles[i].timestamp}`,
          type: 'BOS',
          direction: 'BEARISH',
          priceLevel: sl.price,
          timestamp: sl.timestamp,
          brokenAtTimestamp: candles[i].timestamp
        });
        break;
      }
    }
  }

  return breaks;
}

// SMC Main Signal Generator
export function analyzeSMC(
  symbol: string,
  timeframe: string,
  candles: Candle[],
  options: SMCEngineOptions = {}
): {
  signals: SMCSignal[];
  orderBlocks: OrderBlock[];
  fvgs: FVG[];
  structureBreaks: StructureBreak[];
  indicators: {
    rsi: number[];
    ema50: number[];
    ema200: number[];
    atr: number[];
  };
} {
  const riskPercent = options.riskPercent ?? 1.0;
  const riskRewardRatio = options.riskRewardRatio ?? 3.0; // 1:3 R:R
  const minImpulse = options.minImpulseMultiplier ?? 1.4;
  const fvgGap = options.fvgMinGapPercent ?? 0.08;
  const useRsi = options.useRsiFilter ?? true;
  const rsiOversold = options.rsiOversold ?? 35;
  const rsiOverbought = options.rsiOverbought ?? 65;
  const useEma = options.useEmaTrendFilter ?? true;

  if (!candles || candles.length < 30) {
    return {
      signals: [],
      orderBlocks: [],
      fvgs: [],
      structureBreaks: [],
      indicators: { rsi: [], ema50: [], ema200: [], atr: [] }
    };
  }

  const ema50 = calculateEMA(candles, 50);
  const ema200 = calculateEMA(candles, 200);
  const rsi = calculateRSI(candles, 14);
  const atr = calculateATR(candles, 14);

  const swingPoints = findSwingPoints(candles, 3);
  const orderBlocks = findOrderBlocks(candles, atr, minImpulse);
  const fvgs = findFairValueGaps(candles, fvgGap);
  const structureBreaks = findStructureBreaks(candles, swingPoints);

  const signals: SMCSignal[] = [];
  const latestIndex = candles.length - 1;
  const currentCandle = candles[latestIndex];
  const currentPrice = currentCandle.close;
  const currentAtr = atr[latestIndex] || (currentCandle.high - currentCandle.low);
  const currentRsi = rsi[latestIndex] ?? 50;
  const currentEma50 = ema50[latestIndex] ?? currentPrice;
  const currentEma200 = ema200[latestIndex] ?? currentPrice;

  const isEmaBullish = currentPrice >= currentEma50 || currentEma50 >= currentEma200;
  const isEmaBearish = currentPrice <= currentEma50 || currentEma50 <= currentEma200;

  // 1. Scan for Bullish SMC setups (Order Block retest or FVG mitigation)
  // Active unmitigated bullish OBs within the last 40 candles
  const recentBullishOBs = orderBlocks
    .filter(ob => ob.type === 'BULLISH' && !ob.mitigated && latestIndex - ob.candleIndex <= 40)
    .sort((a, b) => b.candleIndex - a.candleIndex);

  const recentBullishFVGs = fvgs
    .filter(fvg => fvg.type === 'BULLISH' && !fvg.filled && latestIndex - fvg.candleIndex <= 30)
    .sort((a, b) => b.candleIndex - a.candleIndex);

  // Check if current price is reacting to Bullish OB zone
  for (const ob of recentBullishOBs) {
    const inZone = currentCandle.low <= ob.high && currentPrice >= ob.low;
    const justBounced = currentPrice >= ob.high && candles[latestIndex - 1]?.low <= ob.high;

    if (inZone || justBounced) {
      if (useRsi && currentRsi > rsiOverbought) continue; // Skip if overbought
      if (useEma && !isEmaBullish) continue; // Skip if heavily against trend

      const stopLoss = Math.min(ob.low - 0.2 * currentAtr, currentPrice * 0.99);
      const riskDistance = currentPrice - stopLoss;
      if (riskDistance <= 0) continue;

      const takeProfit = currentPrice + (riskDistance * riskRewardRatio); // 1:3 R:R
      const confidence = Math.min(95, Math.round(65 + (ob.strength * 0.2) + (currentRsi < 45 ? 10 : 0)));

      signals.push({
        id: `sig-bull-ob-${symbol}-${currentCandle.timestamp}`,
        symbol,
        timeframe,
        timestamp: currentCandle.timestamp,
        side: 'BUY',
        strategy: 'ORDER_BLOCK',
        entryPrice: Number(currentPrice.toFixed(currentPrice < 10 ? 4 : 2)),
        stopLoss: Number(stopLoss.toFixed(currentPrice < 10 ? 4 : 2)),
        takeProfit: Number(takeProfit.toFixed(currentPrice < 10 ? 4 : 2)),
        riskRewardRatio,
        confidence,
        status: 'TRIGGERED',
        reason: `Bullish SMC Order Block bounce at $${ob.high.toFixed(2)} (Displacement OB with ${ob.strength}% strength, 1:${riskRewardRatio} R:R target).`,
        orderBlock: ob,
        rsi: Math.round(currentRsi),
        ema50: currentEma50,
        ema200: currentEma200
      });
      break; // One signal per type
    }
  }

  // 2. Scan for Bearish SMC setups (Order Block rejection or FVG fill)
  const recentBearishOBs = orderBlocks
    .filter(ob => ob.type === 'BEARISH' && !ob.mitigated && latestIndex - ob.candleIndex <= 40)
    .sort((a, b) => b.candleIndex - a.candleIndex);

  for (const ob of recentBearishOBs) {
    const inZone = currentCandle.high >= ob.low && currentPrice <= ob.high;
    const justRejected = currentPrice <= ob.low && candles[latestIndex - 1]?.high >= ob.low;

    if (inZone || justRejected) {
      if (useRsi && currentRsi < rsiOversold) continue; // Skip if oversold
      if (useEma && !isEmaBearish) continue; // Skip if heavily against trend

      const stopLoss = Math.max(ob.high + 0.2 * currentAtr, currentPrice * 1.01);
      const riskDistance = stopLoss - currentPrice;
      if (riskDistance <= 0) continue;

      const takeProfit = currentPrice - (riskDistance * riskRewardRatio); // 1:3 R:R
      const confidence = Math.min(95, Math.round(65 + (ob.strength * 0.2) + (currentRsi > 55 ? 10 : 0)));

      signals.push({
        id: `sig-bear-ob-${symbol}-${currentCandle.timestamp}`,
        symbol,
        timeframe,
        timestamp: currentCandle.timestamp,
        side: 'SELL',
        strategy: 'ORDER_BLOCK',
        entryPrice: Number(currentPrice.toFixed(currentPrice < 10 ? 4 : 2)),
        stopLoss: Number(stopLoss.toFixed(currentPrice < 10 ? 4 : 2)),
        takeProfit: Number(takeProfit.toFixed(currentPrice < 10 ? 4 : 2)),
        riskRewardRatio,
        confidence,
        status: 'TRIGGERED',
        reason: `Bearish SMC Order Block rejection at $${ob.low.toFixed(2)} (Displacement OB with ${ob.strength}% strength, 1:${riskRewardRatio} R:R target).`,
        orderBlock: ob,
        rsi: Math.round(currentRsi),
        ema50: currentEma50,
        ema200: currentEma200
      });
      break;
    }
  }

  // 3. If no OB signal, check FVG Imbalance Reversal
  if (signals.length === 0) {
    for (const fvg of recentBullishFVGs) {
      const inFvg = currentCandle.low <= fvg.top && currentPrice >= fvg.bottom;
      if (inFvg) {
        const stopLoss = Math.min(fvg.bottom - 0.15 * currentAtr, currentPrice * 0.99);
        const riskDist = currentPrice - stopLoss;
        if (riskDist <= 0) continue;
        const takeProfit = currentPrice + (riskDist * riskRewardRatio);

        signals.push({
          id: `sig-bull-fvg-${symbol}-${currentCandle.timestamp}`,
          symbol,
          timeframe,
          timestamp: currentCandle.timestamp,
          side: 'BUY',
          strategy: 'FVG',
          entryPrice: Number(currentPrice.toFixed(currentPrice < 10 ? 4 : 2)),
          stopLoss: Number(stopLoss.toFixed(currentPrice < 10 ? 4 : 2)),
          takeProfit: Number(takeProfit.toFixed(currentPrice < 10 ? 4 : 2)),
          riskRewardRatio,
          confidence: 72,
          status: 'TRIGGERED',
          reason: `Bullish Fair Value Gap mitigation between $${fvg.bottom.toFixed(2)} and $${fvg.top.toFixed(2)}.`,
          fvg,
          rsi: Math.round(currentRsi),
          ema50: currentEma50,
          ema200: currentEma200
        });
        break;
      }
    }
  }

  return {
    signals,
    orderBlocks,
    fvgs,
    structureBreaks,
    indicators: {
      rsi,
      ema50,
      ema200,
      atr
    }
  };
}

// Calculate dynamic position size based on exact 1% (or custom) account risk
export function calculateRiskPositionSize(
  accountBalance: number,
  riskPercent: number,
  entryPrice: number,
  stopLossPrice: number
): {
  riskAmount: number;
  stopLossDistance: number;
  lotSize: number;
  notionalValue: number;
} {
  const safeBalance = Math.max(10, accountBalance);
  const safeRiskPercent = Math.min(10, Math.max(0.1, riskPercent));
  const riskAmount = safeBalance * (safeRiskPercent / 100);

  const stopLossDistance = Math.abs(entryPrice - stopLossPrice);
  if (stopLossDistance <= 0) {
    const defaultAmount = (riskAmount * 10) / entryPrice;
    return {
      riskAmount,
      stopLossDistance: entryPrice * 0.01,
      lotSize: Number(defaultAmount.toFixed(4)),
      notionalValue: Number((defaultAmount * entryPrice).toFixed(2))
    };
  }

  const lotSize = riskAmount / stopLossDistance;
  const notionalValue = lotSize * entryPrice;

  return {
    riskAmount: Number(riskAmount.toFixed(2)),
    stopLossDistance: Number(stopLossDistance.toFixed(4)),
    lotSize: Number(lotSize.toFixed(4)),
    notionalValue: Number(notionalValue.toFixed(2))
  };
}
