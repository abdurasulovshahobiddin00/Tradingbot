import { binanceClient } from '../../../src/lib/binance';
import { paperTradingEngine } from '../../../src/lib/paperTrade';
import { dbStore } from '../../../src/lib/supabase-client';
import { binanceService } from '../../../src/lib/binance-service';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const orders = paperTradingEngine.getOrders(50);
    const tradeHistory = dbStore.getTradeHistory();
    return Response.json({
      success: true,
      paperOrders: orders,
      tradeHistory,
    });
  } catch (err: any) {
    return Response.json(
      { success: false, error: err?.message || 'Failed to fetch orders' },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { symbol, side, amount, type = 'MARKET', price, stopLoss, takeProfit, strategy, reason } = body;

    if (!symbol || !side || !amount) {
      return Response.json(
        { success: false, error: 'Missing required parameters: symbol, side, amount' },
        { status: 400 }
      );
    }

    const settings = dbStore.getSettings();
    const isPaper = settings.mode === 'PAPER' || paperTradingEngine.isPaperTradingEnabled();

    // 1. Real Binance API Execution
    if (!isPaper && binanceClient.hasCredentials()) {
      const order = await binanceClient.createOrder({
        symbol,
        side: side.toUpperCase() as 'BUY' | 'SELL',
        type: type.toUpperCase() as 'MARKET' | 'LIMIT',
        quantity: Number(amount),
        price: price ? Number(price) : undefined,
        stopLoss: stopLoss ? Number(stopLoss) : undefined,
        takeProfit: takeProfit ? Number(takeProfit) : undefined,
      });

      dbStore.addLog(
        'SUCCESS',
        'ORDER',
        `Live Binance Order Placed: ${side} ${amount} ${symbol} (${type})`
      );

      return Response.json({
        success: true,
        isPaperTrading: false,
        order,
      });
    }

    // 2. Paper Virtual Trading Execution
    const ticker = await binanceService.fetchTicker(symbol);
    const executionPrice = price ? Number(price) : ticker.price;

    const result = await paperTradingEngine.executeOrder({
      symbol,
      side: side.toUpperCase() as 'BUY' | 'SELL',
      price: executionPrice,
      amount: Number(amount),
      stopLoss: stopLoss ? Number(stopLoss) : undefined,
      takeProfit: takeProfit ? Number(takeProfit) : undefined,
      strategy: strategy || 'MANUAL_ENTRY',
      reason: reason || 'Manual Order via API',
    });

    dbStore.addPosition(result.position);

    return Response.json({
      success: true,
      isPaperTrading: true,
      order: result.order,
      position: result.position,
      balance: result.balance,
    });
  } catch (err: any) {
    console.error('[API /api/orders Error]:', err);
    return Response.json(
      { success: false, error: err?.message || 'Order execution failed' },
      { status: 500 }
    );
  }
}
