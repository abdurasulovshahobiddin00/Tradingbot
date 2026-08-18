import { PaperBalance, PaperOrder, Position, TradeLog } from '../types';
import { supabaseClient } from './supabase-client';

export interface ExecutePaperOrderParams {
  symbol: string;
  side: 'BUY' | 'SELL';
  price: number;
  amount: number;
  stopLoss?: number;
  takeProfit?: number;
  strategy?: string;
  reason?: string;
  riskRewardRatio?: number;
}

export class PaperTradingEngine {
  private initialBalance: number;
  private isEnabled: boolean;
  private balance: PaperBalance;
  private orders: PaperOrder[] = [];
  private openPositions: Position[] = [];

  constructor() {
    this.initialBalance = parseFloat(process.env.INITIAL_PAPER_BALANCE || '1000') || 1000;
    this.isEnabled =
      process.env.PAPER_TRADING_ENABLED === undefined
        ? true
        : process.env.PAPER_TRADING_ENABLED === 'true';

    this.balance = {
      id: 'default',
      total: this.initialBalance,
      free: this.initialBalance,
      locked: 0,
      currency: 'USDT',
      updated_at: new Date().toISOString(),
    };

    // Load initial balance from Supabase if connected
    this.syncFromSupabase();
  }

  public isPaperTradingEnabled(): boolean {
    return this.isEnabled;
  }

  public setPaperTradingEnabled(enabled: boolean) {
    this.isEnabled = enabled;
  }

  /**
   * Sync balance and state from Supabase paper_balance table
   */
  public async syncFromSupabase(): Promise<void> {
    if (!supabaseClient.isReady()) return;

    try {
      const client = supabaseClient.getClient();
      if (!client) return;

      // 1. Fetch Paper Balance
      const { data: balanceData, error: balanceError } = await client
        .from('paper_balance')
        .select('*')
        .eq('id', 'default')
        .single();

      if (!balanceError && balanceData) {
        this.balance = {
          id: balanceData.id,
          total: parseFloat(balanceData.total),
          free: parseFloat(balanceData.free),
          locked: parseFloat(balanceData.locked || '0'),
          currency: balanceData.currency || 'USDT',
          updated_at: balanceData.updated_at,
        };
      } else {
        // Initialize balance row in Supabase
        await client.from('paper_balance').upsert({
          id: 'default',
          total: this.initialBalance,
          free: this.initialBalance,
          locked: 0,
          currency: 'USDT',
          updated_at: new Date().toISOString(),
        });
      }

      // 2. Fetch Recent Paper Orders
      const { data: ordersData, error: ordersError } = await client
        .from('paper_orders')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);

      if (!ordersError && ordersData) {
        this.orders = ordersData.map((o: any) => ({
          id: o.id,
          symbol: o.symbol,
          side: o.side,
          position_side: o.position_side,
          type: o.type,
          price: parseFloat(o.price),
          amount: parseFloat(o.amount),
          notional_value: parseFloat(o.notional_value),
          stop_loss: o.stop_loss ? parseFloat(o.stop_loss) : undefined,
          take_profit: o.take_profit ? parseFloat(o.take_profit) : undefined,
          status: o.status,
          pnl: o.pnl ? parseFloat(o.pnl) : undefined,
          pnl_percentage: o.pnl_percentage ? parseFloat(o.pnl_percentage) : undefined,
          strategy: o.strategy,
          reason: o.reason,
          created_at: o.created_at,
          closed_at: o.closed_at,
        }));
      }
    } catch (err: any) {
      console.warn('[PaperTradingEngine] Supabase sync notice:', err?.message);
    }
  }

  /**
   * Get Current Virtual Paper Balance
   */
  public async getBalance(): Promise<PaperBalance> {
    return { ...this.balance };
  }

  /**
   * Reset Virtual Balance (e.g. back to $1,000)
   */
  public async resetBalance(amount: number = 1000): Promise<PaperBalance> {
    this.balance = {
      id: 'default',
      total: amount,
      free: amount,
      locked: 0,
      currency: 'USDT',
      updated_at: new Date().toISOString(),
    };
    this.openPositions = [];

    // Persist to Supabase
    if (supabaseClient.isReady()) {
      const client = supabaseClient.getClient();
      if (client) {
        await client.from('paper_balance').upsert({
          id: 'default',
          total: amount,
          free: amount,
          locked: 0,
          currency: 'USDT',
          updated_at: new Date().toISOString(),
        });
      }
    }

    return { ...this.balance };
  }

  /**
   * Execute Virtual Paper Entry Order
   */
  public async executeOrder(params: ExecutePaperOrderParams): Promise<{
    order: PaperOrder;
    position: Position;
    balance: PaperBalance;
  }> {
    const notionalValue = Number((params.price * params.amount).toFixed(2));
    const positionSide = params.side === 'BUY' ? 'LONG' : 'SHORT';
    const isLong = positionSide === 'LONG';

    // Verify virtual margin
    if (notionalValue > this.balance.free * 5) {
      // Allowing up to 5x leverage in paper trading
      throw new Error(`Insufficient virtual balance ($${this.balance.free.toFixed(2)}) for order size $${notionalValue.toFixed(2)}`);
    }

    // Deduct margin
    const marginReq = notionalValue;
    this.balance.free = Math.max(0, this.balance.free - marginReq);
    this.balance.locked += marginReq;
    this.balance.updated_at = new Date().toISOString();

    const orderId = `paper-ord-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const paperOrder: PaperOrder = {
      id: orderId,
      symbol: params.symbol,
      side: params.side,
      position_side: positionSide,
      type: 'MARKET',
      price: params.price,
      amount: params.amount,
      notional_value: notionalValue,
      stop_loss: params.stopLoss,
      take_profit: params.takeProfit,
      status: 'FILLED',
      strategy: params.strategy || 'SMC_ORDER_BLOCK',
      reason: params.reason || 'Virtual Entry Order',
      created_at: new Date().toISOString(),
    };

    const positionId = `pos-paper-${Date.now()}-${params.symbol.replace('/', '')}`;
    const riskAmount = params.stopLoss
      ? Math.abs(params.price - params.stopLoss) * params.amount
      : this.balance.total * 0.01;

    const newPosition: Position = {
      id: positionId,
      symbol: params.symbol,
      side: positionSide,
      entryPrice: params.price,
      currentPrice: params.price,
      stopLoss: params.stopLoss || (isLong ? params.price * 0.99 : params.price * 1.01),
      takeProfit: params.takeProfit || (isLong ? params.price * 1.03 : params.price * 0.97),
      amount: params.amount,
      notionalValue,
      pnl: 0,
      pnlPercentage: 0,
      riskAmount: Number(riskAmount.toFixed(2)),
      riskRewardRatio: params.riskRewardRatio || 3.0,
      status: 'OPEN',
      openedAt: new Date().toISOString(),
      isPaperTrade: true,
      strategy: params.strategy,
    };

    this.orders.unshift(paperOrder);
    this.openPositions.push(newPosition);

    // Save to Supabase
    if (supabaseClient.isReady()) {
      const client = supabaseClient.getClient();
      if (client) {
        // Record in paper_orders
        await client.from('paper_orders').insert({
          id: paperOrder.id,
          symbol: paperOrder.symbol,
          side: paperOrder.side,
          position_side: paperOrder.position_side,
          type: paperOrder.type,
          price: paperOrder.price,
          amount: paperOrder.amount,
          notional_value: paperOrder.notional_value,
          stop_loss: paperOrder.stop_loss,
          take_profit: paperOrder.take_profit,
          status: paperOrder.status,
          strategy: paperOrder.strategy,
          reason: paperOrder.reason,
          created_at: paperOrder.created_at,
        });

        // Update paper_balance
        await client.from('paper_balance').upsert({
          id: 'default',
          total: this.balance.total,
          free: this.balance.free,
          locked: this.balance.locked,
          currency: 'USDT',
          updated_at: this.balance.updated_at,
        });

        // Also record in positions table
        await client.from('positions').insert({
          id: newPosition.id,
          symbol: newPosition.symbol,
          side: newPosition.side,
          entry_price: newPosition.entryPrice,
          current_price: newPosition.currentPrice,
          stop_loss: newPosition.stopLoss,
          take_profit: newPosition.takeProfit,
          amount: newPosition.amount,
          notional_value: newPosition.notionalValue,
          pnl: 0,
          pnl_percentage: 0,
          risk_amount: newPosition.riskAmount,
          risk_reward_ratio: newPosition.riskRewardRatio,
          status: 'OPEN',
          is_paper_trade: true,
          opened_at: newPosition.openedAt,
        });
      }
    }

    return { order: paperOrder, position: newPosition, balance: this.balance };
  }

  /**
   * Close a Virtual Position (Manual, TP hit, or SL hit)
   */
  public async closePosition(
    positionId: string,
    closePrice: number,
    exitReason: 'TP_HIT' | 'SL_HIT' | 'MANUAL' = 'MANUAL'
  ): Promise<{ tradeLog: TradeLog; balance: PaperBalance } | null> {
    const idx = this.openPositions.findIndex((p) => p.id === positionId);
    if (idx === -1) return null;

    const pos = this.openPositions[idx];
    const isLong = pos.side === 'LONG';

    const pnl = isLong
      ? (closePrice - pos.entryPrice) * pos.amount
      : (pos.entryPrice - closePrice) * pos.amount;

    const pnlPercentage = isLong
      ? ((closePrice - pos.entryPrice) / pos.entryPrice) * 100
      : ((pos.entryPrice - closePrice) / pos.entryPrice) * 100;

    const result = pnl > 0 ? 'WIN' : pnl < 0 ? 'LOSS' : 'BREAKEVEN';

    // Release margin and adjust balance
    this.balance.locked = Math.max(0, this.balance.locked - pos.notionalValue);
    this.balance.total = Number((this.balance.total + pnl).toFixed(2));
    this.balance.free = Number((this.balance.total - this.balance.locked).toFixed(2));
    this.balance.updated_at = new Date().toISOString();

    const tradeLog: TradeLog = {
      id: `trade-paper-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      symbol: pos.symbol,
      side: pos.side,
      entryPrice: pos.entryPrice,
      exitPrice: closePrice,
      amount: pos.amount,
      notionalValue: pos.notionalValue,
      pnl: Number(pnl.toFixed(2)),
      pnlPercentage: Number(pnlPercentage.toFixed(2)),
      riskRewardRatio: pos.riskRewardRatio,
      result,
      strategy: pos.strategy || 'SMC_ORDER_BLOCK',
      reason: `Simulated Exit: ${exitReason}`,
      exitReason,
      isPaperTrade: true,
      openedAt: pos.openedAt,
      closedAt: new Date().toISOString(),
    };

    const closingOrder: PaperOrder = {
      id: `paper-ord-${Date.now()}-close`,
      symbol: pos.symbol,
      side: isLong ? 'SELL' : 'BUY',
      position_side: pos.side,
      type: exitReason === 'TP_HIT' ? 'TAKE_PROFIT' : exitReason === 'SL_HIT' ? 'STOP_LOSS' : 'MARKET',
      price: closePrice,
      amount: pos.amount,
      notional_value: pos.amount * closePrice,
      status: 'FILLED',
      pnl: tradeLog.pnl,
      pnl_percentage: tradeLog.pnlPercentage,
      strategy: pos.strategy,
      reason: exitReason,
      created_at: new Date().toISOString(),
      closed_at: new Date().toISOString(),
    };

    // Remove from open list
    this.openPositions.splice(idx, 1);
    this.orders.unshift(closingOrder);

    // Update Supabase
    if (supabaseClient.isReady()) {
      const client = supabaseClient.getClient();
      if (client) {
        await client.from('paper_orders').insert({
          id: closingOrder.id,
          symbol: closingOrder.symbol,
          side: closingOrder.side,
          position_side: closingOrder.position_side,
          type: closingOrder.type,
          price: closingOrder.price,
          amount: closingOrder.amount,
          notional_value: closingOrder.notional_value,
          status: closingOrder.status,
          pnl: closingOrder.pnl,
          pnl_percentage: closingOrder.pnl_percentage,
          strategy: closingOrder.strategy,
          reason: closingOrder.reason,
          created_at: closingOrder.created_at,
          closed_at: closingOrder.closed_at,
        });

        await client.from('paper_balance').upsert({
          id: 'default',
          total: this.balance.total,
          free: this.balance.free,
          locked: this.balance.locked,
          currency: 'USDT',
          updated_at: this.balance.updated_at,
        });

        await client.from('trade_logs').insert({
          id: tradeLog.id,
          symbol: tradeLog.symbol,
          side: tradeLog.side,
          entry_price: tradeLog.entryPrice,
          exit_price: tradeLog.exitPrice,
          amount: tradeLog.amount,
          notional_value: tradeLog.notionalValue,
          pnl: tradeLog.pnl,
          pnl_percentage: tradeLog.pnlPercentage,
          risk_reward_ratio: tradeLog.riskRewardRatio,
          result: tradeLog.result,
          strategy: tradeLog.strategy,
          reason: tradeLog.reason,
          exit_reason: tradeLog.exitReason,
          is_paper_trade: true,
          opened_at: tradeLog.openedAt,
          closed_at: tradeLog.closedAt,
        });

        await client
          .from('positions')
          .update({
            status: 'CLOSED',
            closed_at: tradeLog.closedAt,
            close_price: closePrice,
            close_reason: exitReason,
          })
          .eq('id', positionId);
      }
    }

    return { tradeLog, balance: this.balance };
  }

  /**
   * Monitor and evaluate open paper positions against current market prices
   */
  public async evaluatePositions(priceMap: Record<string, number>): Promise<{
    updatedPositions: Position[];
    closedTrades: TradeLog[];
  }> {
    const closedTrades: TradeLog[] = [];

    for (let i = this.openPositions.length - 1; i >= 0; i--) {
      const pos = this.openPositions[i];
      const currentPrice = priceMap[pos.symbol] || priceMap[pos.symbol.replace('/', '')];
      if (!currentPrice) continue;

      const isLong = pos.side === 'LONG';
      const pnl = isLong
        ? (currentPrice - pos.entryPrice) * pos.amount
        : (pos.entryPrice - currentPrice) * pos.amount;
      const pnlPercentage = isLong
        ? ((currentPrice - pos.entryPrice) / pos.entryPrice) * 100
        : ((pos.entryPrice - currentPrice) / pos.entryPrice) * 100;

      pos.currentPrice = currentPrice;
      pos.pnl = Number(pnl.toFixed(2));
      pos.pnlPercentage = Number(pnlPercentage.toFixed(2));

      // Check Take-Profit Hit (1:3 Target)
      if ((isLong && currentPrice >= pos.takeProfit) || (!isLong && currentPrice <= pos.takeProfit)) {
        const closed = await this.closePosition(pos.id, pos.takeProfit, 'TP_HIT');
        if (closed) closedTrades.push(closed.tradeLog);
      }
      // Check Stop-Loss Hit (1% Max Loss)
      else if ((isLong && currentPrice <= pos.stopLoss) || (!isLong && currentPrice >= pos.stopLoss)) {
        const closed = await this.closePosition(pos.id, pos.stopLoss, 'SL_HIT');
        if (closed) closedTrades.push(closed.tradeLog);
      }
    }

    return {
      updatedPositions: [...this.openPositions],
      closedTrades,
    };
  }

  public getOpenPositions(): Position[] {
    return [...this.openPositions];
  }

  public getOrders(limit: number = 50): PaperOrder[] {
    return this.orders.slice(0, limit);
  }
}

export const paperTradingEngine = new PaperTradingEngine();
