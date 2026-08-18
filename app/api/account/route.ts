import { binanceService } from '../../../src/lib/binance-service';
import { binanceClient } from '../../../src/lib/binance';
import { paperTradingEngine } from '../../../src/lib/paperTrade';
import { dbStore } from '../../../src/lib/supabase-client';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const settings = dbStore.getSettings();
    const isPaper = settings.mode === 'PAPER' || paperTradingEngine.isPaperTradingEnabled();

    if (!isPaper && binanceClient.hasCredentials()) {
      const liveAccount = await binanceClient.getAccountInfo();
      return Response.json({
        success: true,
        isPaperTrading: false,
        account: liveAccount,
      });
    }

    const paperBalance = await paperTradingEngine.getBalance();
    return Response.json({
      success: true,
      isPaperTrading: true,
      account: {
        isLive: false,
        isFutures: false,
        totalWalletBalance: paperBalance.total,
        availableBalance: paperBalance.free,
        lockedBalance: paperBalance.locked,
        unrealizedProfit: 0,
        currency: paperBalance.currency,
        updatedAt: paperBalance.updated_at,
      },
    });
  } catch (err: any) {
    return Response.json(
      { success: false, error: err?.message || 'Failed to fetch account info' },
      { status: 500 }
    );
  }
}
