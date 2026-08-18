import React, { useRef, useEffect, useState } from 'react';
import { Candle, OrderBlock, FVG, StructureBreak, Position, SMCSignal } from '../types';

interface TradingViewChartProps {
  candles: Candle[];
  symbol: string;
  timeframe: string;
  orderBlocks: OrderBlock[];
  fvgs: FVG[];
  structureBreaks: StructureBreak[];
  activePosition?: Position;
  signal?: SMCSignal;
  onSelectPair: (pair: string) => void;
  onSelectTimeframe: (tf: string) => void;
  availablePairs: string[];
}

export const TradingViewChart: React.FC<TradingViewChartProps> = ({
  candles,
  symbol,
  timeframe,
  orderBlocks,
  fvgs,
  structureBreaks,
  activePosition,
  signal,
  onSelectPair,
  onSelectTimeframe,
  availablePairs,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [hoveredCandle, setHoveredCandle] = useState<{ candle: Candle; index: number; x: number; y: number } | null>(null);
  const [showOrderBlocks, setShowOrderBlocks] = useState(true);
  const [showFVG, setShowFVG] = useState(true);

  // Available Timeframes
  const timeframes = ['1m', '5m', '15m', '1h', '4h'];

  // Render Canvas Chart
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !candles || candles.length === 0) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    // Clear background (Zinc 950)
    ctx.fillStyle = '#09090b';
    ctx.fillRect(0, 0, width, height);

    // Padding & dimensions
    const paddingRight = 75;
    const paddingBottom = 30;
    const paddingTop = 25;
    const chartWidth = width - paddingRight;
    const chartHeight = height - paddingBottom - paddingTop;

    const candleCount = candles.length;
    const candleWidth = Math.max(3, chartWidth / candleCount);
    const candleGap = Math.max(1, candleWidth * 0.25);
    const bodyWidth = Math.max(2, candleWidth - candleGap);

    // Find min & max prices
    let minPrice = Infinity;
    let maxPrice = -Infinity;

    for (const c of candles) {
      if (c.low < minPrice) minPrice = c.low;
      if (c.high > maxPrice) maxPrice = c.high;
    }

    // Include OBs and positions in price bounds if visible
    if (activePosition) {
      minPrice = Math.min(minPrice, activePosition.stopLoss, activePosition.takeProfit);
      maxPrice = Math.max(maxPrice, activePosition.stopLoss, activePosition.takeProfit);
    }

    const priceRange = maxPrice - minPrice || 1;
    const buffer = priceRange * 0.05;
    const adjustedMin = minPrice - buffer;
    const adjustedMax = maxPrice + buffer;
    const adjustedRange = adjustedMax - adjustedMin;

    const getY = (price: number) => {
      return paddingTop + chartHeight - ((price - adjustedMin) / adjustedRange) * chartHeight;
    };

    const getX = (index: number) => {
      return index * candleWidth + candleWidth / 2;
    };

    // 1. Draw Grid Lines
    ctx.strokeStyle = '#27272a'; // Zinc 800
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);

    const gridSteps = 5;
    for (let i = 0; i <= gridSteps; i++) {
      const priceVal = adjustedMin + (adjustedRange / gridSteps) * i;
      const y = getY(priceVal);

      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(chartWidth, y);
      ctx.stroke();

      // Price labels on right axis
      ctx.fillStyle = '#71717a'; // Zinc 500
      ctx.font = '10px monospace';
      ctx.textAlign = 'left';
      ctx.fillText(priceVal.toFixed(priceVal < 10 ? 4 : 2), chartWidth + 8, y + 3);
    }

    ctx.setLineDash([]); // Reset dash

    // 2. Draw Order Blocks (SMC Zones)
    if (showOrderBlocks) {
      for (const ob of orderBlocks) {
        if (ob.candleIndex >= candleCount) continue;
        const startX = getX(Math.max(0, ob.candleIndex));
        const endX = chartWidth;
        const topY = getY(ob.high);
        const bottomY = getY(ob.low);
        const obHeight = Math.max(2, bottomY - topY);

        if (ob.type === 'BULLISH') {
          // Bullish Demand Block (Emerald)
          ctx.fillStyle = ob.mitigated ? 'rgba(16, 185, 129, 0.06)' : 'rgba(16, 185, 129, 0.18)';
          ctx.fillRect(startX, topY, endX - startX, obHeight);
          ctx.strokeStyle = ob.mitigated ? 'rgba(16, 185, 129, 0.25)' : 'rgba(16, 185, 129, 0.7)';
          ctx.lineWidth = 1;
          ctx.strokeRect(startX, topY, endX - startX, obHeight);

          // Label
          ctx.fillStyle = 'rgba(16, 185, 129, 0.9)';
          ctx.font = '9px sans-serif';
          ctx.fillText(`Bullish OB (${ob.strength}%)`, startX + 4, topY + 11);
        } else {
          // Bearish Supply Block (Rose)
          ctx.fillStyle = ob.mitigated ? 'rgba(244, 63, 94, 0.06)' : 'rgba(244, 63, 94, 0.18)';
          ctx.fillRect(startX, topY, endX - startX, obHeight);
          ctx.strokeStyle = ob.mitigated ? 'rgba(244, 63, 94, 0.25)' : 'rgba(244, 63, 94, 0.7)';
          ctx.lineWidth = 1;
          ctx.strokeRect(startX, topY, endX - startX, obHeight);

          // Label
          ctx.fillStyle = 'rgba(244, 63, 94, 0.9)';
          ctx.font = '9px sans-serif';
          ctx.fillText(`Bearish OB (${ob.strength}%)`, startX + 4, topY + 11);
        }
      }
    }

    // 3. Draw Fair Value Gaps (FVG)
    if (showFVG) {
      for (const fvg of fvgs) {
        if (fvg.candleIndex >= candleCount) continue;
        const startX = getX(fvg.candleIndex);
        const endX = chartWidth;
        const topY = getY(fvg.top);
        const bottomY = getY(fvg.bottom);
        const fvgHeight = Math.max(1, bottomY - topY);

        ctx.fillStyle = fvg.type === 'BULLISH' ? 'rgba(249, 115, 22, 0.12)' : 'rgba(234, 88, 12, 0.12)';
        ctx.fillRect(startX, topY, endX - startX, fvgHeight);

        ctx.strokeStyle = fvg.type === 'BULLISH' ? 'rgba(249, 115, 22, 0.45)' : 'rgba(234, 88, 12, 0.45)';
        ctx.setLineDash([2, 2]);
        ctx.strokeRect(startX, topY, endX - startX, fvgHeight);
        ctx.setLineDash([]);
      }
    }

    // 4. Draw Candlesticks
    candles.forEach((candle, i) => {
      const x = getX(i);
      const isGreen = candle.close >= candle.open;

      const openY = getY(candle.open);
      const closeY = getY(candle.close);
      const highY = getY(candle.high);
      const lowY = getY(candle.low);

      const bodyTop = Math.min(openY, closeY);
      const bodyHeight = Math.max(1.5, Math.abs(closeY - openY));

      const color = isGreen ? '#10b981' : '#f43f5e';

      // Wick
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, highY);
      ctx.lineTo(x, lowY);
      ctx.stroke();

      // Body
      ctx.fillStyle = color;
      ctx.fillRect(x - bodyWidth / 2, bodyTop, bodyWidth, bodyHeight);
    });

    // 5. Draw Active Position Trade Setup (Entry, SL, 1:3 TP)
    if (activePosition) {
      const entryY = getY(activePosition.entryPrice);
      const slY = getY(activePosition.stopLoss);
      const tpY = getY(activePosition.takeProfit);

      // Entry line (Orange / Cyan)
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(0, entryY);
      ctx.lineTo(chartWidth, entryY);
      ctx.stroke();

      ctx.fillStyle = '#f97316';
      ctx.font = '10px monospace';
      ctx.fillText(`ENTRY: $${activePosition.entryPrice}`, chartWidth - 115, entryY - 4);

      // Stop Loss line (Rose)
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(0, slY);
      ctx.lineTo(chartWidth, slY);
      ctx.stroke();

      ctx.fillStyle = '#f43f5e';
      ctx.fillText(`SL (1% Risk): $${activePosition.stopLoss}`, chartWidth - 130, slY - 4);

      // Take Profit line (Emerald 1:3 R:R)
      ctx.strokeStyle = '#10b981';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.moveTo(0, tpY);
      ctx.lineTo(chartWidth, tpY);
      ctx.stroke();

      ctx.fillStyle = '#10b981';
      ctx.fillText(`TP (1:3 Target): $${activePosition.takeProfit}`, chartWidth - 140, tpY - 4);

      ctx.setLineDash([]);
    }

    // 6. Draw Crosshair if hovering
    if (hoveredCandle) {
      const { x, y, candle } = hoveredCandle;
      ctx.strokeStyle = 'rgba(113, 113, 122, 0.5)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);

      // Vertical line
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height - paddingBottom);
      ctx.stroke();

      // Horizontal line
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(chartWidth, y);
      ctx.stroke();

      ctx.setLineDash([]);

      // Timestamp at bottom
      ctx.fillStyle = '#a1a1aa';
      ctx.font = '9px monospace';
      ctx.textAlign = 'center';
      const timeStr = new Date(candle.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      ctx.fillText(timeStr, x, height - 10);
    }
  }, [candles, orderBlocks, fvgs, structureBreaks, activePosition, hoveredCandle, showOrderBlocks, showFVG]);

  // Handle Canvas Resize
  useEffect(() => {
    const handleResize = () => {
      const container = containerRef.current;
      const canvas = canvasRef.current;
      if (container && canvas) {
        canvas.width = container.clientWidth;
        canvas.height = 420;
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Handle Mouse Hover
  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || candles.length === 0) return;

    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const chartWidth = canvas.width - 75;
    const candleWidth = chartWidth / candles.length;
    const index = Math.floor(x / candleWidth);

    if (index >= 0 && index < candles.length) {
      setHoveredCandle({
        candle: candles[index],
        index,
        x: index * candleWidth + candleWidth / 2,
        y
      });
    }
  };

  const handleMouseLeave = () => {
    setHoveredCandle(null);
  };

  const latestCandle = candles[candles.length - 1];
  const activeCandle = hoveredCandle ? hoveredCandle.candle : latestCandle;

  return (
    <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-4 sm:p-5 shadow-sm">
      {/* Chart Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        {/* Pair & Timeframe Selector */}
        <div className="flex items-center gap-2 flex-wrap">
          {/* Pair selector dropdown */}
          <div className="relative">
            <select
              id="select-chart-pair"
              value={symbol}
              onChange={(e) => onSelectPair(e.target.value)}
              className="bg-zinc-950 border border-zinc-800 text-zinc-100 text-xs font-bold rounded-lg px-3 py-1.5 focus:outline-none focus:border-orange-500 font-mono cursor-pointer"
            >
              {availablePairs.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          {/* Timeframe pill selector */}
          <div className="flex items-center bg-zinc-950 p-0.5 rounded-lg border border-zinc-800">
            {timeframes.map((tf) => (
              <button
                key={tf}
                onClick={() => onSelectTimeframe(tf)}
                className={`px-2.5 py-1 text-xs font-mono font-bold rounded-md transition-colors ${
                  timeframe === tf
                    ? 'bg-orange-500 text-zinc-950 shadow-sm'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          {/* Live Price Tag */}
          {latestCandle && (
            <div className="flex items-center gap-1.5 px-3 py-1 bg-zinc-950 rounded-lg border border-zinc-800">
              <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider">Live:</span>
              <span className="text-xs font-bold font-mono text-zinc-100">
                ${latestCandle.close.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 4 })}
              </span>
            </div>
          )}
        </div>

        {/* SMC Overlays Toggle */}
        <div className="flex items-center gap-2 text-xs">
          <button
            onClick={() => setShowOrderBlocks(!showOrderBlocks)}
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border flex items-center gap-1.5 transition-colors ${
              showOrderBlocks
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                : 'bg-zinc-950 text-zinc-500 border-zinc-800'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
            Order Blocks ({orderBlocks.length})
          </button>

          <button
            onClick={() => setShowFVG(!showFVG)}
            className={`px-2.5 py-1 rounded-md text-[11px] font-semibold border flex items-center gap-1.5 transition-colors ${
              showFVG
                ? 'bg-orange-500/10 text-orange-400 border-orange-500/20'
                : 'bg-zinc-950 text-zinc-500 border-zinc-800'
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-orange-400" />
            FVG ({fvgs.length})
          </button>
        </div>
      </div>

      {/* OHLCV Bar Info */}
      {activeCandle && (
        <div className="flex items-center gap-4 text-xs font-mono text-zinc-400 mb-2 px-1 flex-wrap">
          <div>
            <span className="text-zinc-500 text-[10px] font-bold uppercase">O:</span>{' '}
            <span className="text-zinc-200">${activeCandle.open}</span>
          </div>
          <div>
            <span className="text-zinc-500 text-[10px] font-bold uppercase">H:</span>{' '}
            <span className="text-zinc-200">${activeCandle.high}</span>
          </div>
          <div>
            <span className="text-zinc-500 text-[10px] font-bold uppercase">L:</span>{' '}
            <span className="text-zinc-200">${activeCandle.low}</span>
          </div>
          <div>
            <span className="text-zinc-500 text-[10px] font-bold uppercase">C:</span>{' '}
            <span className={activeCandle.close >= activeCandle.open ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
              ${activeCandle.close}
            </span>
          </div>
          <div>
            <span className="text-zinc-500 text-[10px] font-bold uppercase">Vol:</span>{' '}
            <span className="text-zinc-300">{activeCandle.volume.toFixed(2)}</span>
          </div>
          {hoveredCandle && (
            <div className="text-zinc-500 text-[11px]">
              {new Date(activeCandle.timestamp).toLocaleString()}
            </div>
          )}
        </div>
      )}

      {/* Chart Canvas Area */}
      <div ref={containerRef} className="relative w-full rounded-xl overflow-hidden bg-zinc-950 border border-zinc-800">
        <canvas
          ref={canvasRef}
          onMouseMove={handleMouseMove}
          onMouseLeave={handleMouseLeave}
          className="w-full cursor-crosshair block"
        />

        {/* Legend Overlay at Top Left */}
        <div className="absolute top-2.5 left-2.5 bg-zinc-900/90 backdrop-blur-md px-3 py-2 rounded-lg border border-zinc-800 text-[11px] text-zinc-300 pointer-events-none space-y-1">
          <div className="font-bold text-zinc-100 font-mono flex items-center gap-2">
            <span>{symbol}</span>
            <span className="text-zinc-500 font-normal">({timeframe})</span>
          </div>
          <div className="flex items-center gap-3 text-[10px] text-zinc-400 font-medium">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 bg-emerald-500 rounded-sm" /> Bullish OB
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 bg-rose-500 rounded-sm" /> Bearish OB
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 bg-orange-500 rounded-sm" /> FVG
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
