import { binanceClient } from '../../../src/lib/binance';
import { paperTradingEngine } from '../../../src/lib/paperTrade';
import { dbStore } from '../../../src/lib/supabase-client';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const settings = dbStore.getSettings();
    const isPaper = settings.mode === 'PAPER' || paperTradingEngine.isPaperTradingEnabled();

    if (!isPaper && binanceClient.hasCredentials()) {
      const livePositions = await binanceClient.getOpenPositions();
      return Response.json({
        success: true,
        isPaperTrading: false,
        positions: livePositions,
      });
    }

    const paperPositions = dbStore.getPositions();
    return Response.json({
      success: true,
      isPaperTrading: true,
      positions: paperPositions,
    });
  } catch (err: any) {
    return Response.json(
      { success: false, error: err?.message || 'Failed to fetch positions' },
      { status: 500 }
    );
  }
}
