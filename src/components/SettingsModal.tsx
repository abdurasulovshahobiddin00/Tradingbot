import React, { useState } from 'react';
import { X, Save, Key, Database, Sliders, Shield, Copy, Check, Terminal } from 'lucide-react';
import { BotSettings } from '../types';
import { SUPABASE_SQL_SCHEMA } from '../lib/supabase-client';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  settings: BotSettings;
  onSaveSettings: (settings: Partial<BotSettings>) => Promise<void>;
  onResetBalance: (amount: number) => Promise<void>;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  settings,
  onSaveSettings,
  onResetBalance,
}) => {
  const [activeTab, setActiveTab] = useState<'strategy' | 'binance' | 'supabase' | 'vercel'>('strategy');

  // Form states
  const [mode, setMode] = useState(settings.mode);
  const [riskPercent, setRiskPercent] = useState(settings.riskPercent);
  const [riskRewardRatio, setRiskRewardRatio] = useState(settings.riskRewardRatio);
  const [maxOpenPositions, setMaxOpenPositions] = useState(settings.maxOpenPositions);
  const [timeframe, setTimeframe] = useState(settings.timeframe);
  const [selectedPairs, setSelectedPairs] = useState<string[]>(settings.selectedPairs);

  // Binance API
  const [apiKey, setApiKey] = useState(settings.binanceConfig.apiKey || '');
  const [apiSecret, setApiSecret] = useState(settings.binanceConfig.apiSecret || '');
  const [isTestnet, setIsTestnet] = useState(settings.binanceConfig.isTestnet);
  const [useFutures, setUseFutures] = useState(settings.binanceConfig.useFutures);

  // Supabase
  const [supabaseUrl, setSupabaseUrl] = useState(settings.supabaseConfig.url || '');
  const [supabaseAnonKey, setSupabaseAnonKey] = useState(settings.supabaseConfig.anonKey || '');
  const [copiedSql, setCopiedSql] = useState(false);

  // Saving indicator
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState(false);

  const availableAllPairs = ['BTC/USDT', 'ETH/USDT', 'SOL/USDT', 'BNB/USDT', 'XRP/USDT', 'DOGE/USDT', 'ADA/USDT', 'AVAX/USDT'];

  if (!isOpen) return null;

  const togglePair = (pair: string) => {
    if (selectedPairs.includes(pair)) {
      if (selectedPairs.length > 1) {
        setSelectedPairs(selectedPairs.filter((p) => p !== pair));
      }
    } else {
      setSelectedPairs([...selectedPairs, pair]);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await onSaveSettings({
        mode,
        riskPercent: Number(riskPercent),
        riskRewardRatio: Number(riskRewardRatio),
        maxOpenPositions: Number(maxOpenPositions),
        timeframe,
        selectedPairs,
        binanceConfig: {
          apiKey,
          apiSecret,
          isTestnet,
          useFutures,
        },
        supabaseConfig: {
          url: supabaseUrl,
          anonKey: supabaseAnonKey,
          connected: Boolean(supabaseUrl && supabaseAnonKey),
        },
      });
      setSaveSuccess(true);
      setTimeout(() => setSaveSuccess(false), 2500);
    } catch (e) {
      console.error(e);
    } finally {
      setIsSaving(false);
    }
  };

  const handleCopySql = () => {
    navigator.clipboard.writeText(SUPABASE_SQL_SCHEMA);
    setCopiedSql(true);
    setTimeout(() => setCopiedSql(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-zinc-950/80 backdrop-blur-md overflow-y-auto">
      <div className="bg-zinc-900 border border-zinc-800 rounded-2xl w-full max-w-3xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-zinc-800 bg-zinc-950/70">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-orange-500/10 border border-orange-500/20 text-orange-400 flex items-center justify-center">
              <Sliders className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-zinc-100 leading-none">Bot Configuration & Integrations</h2>
              <p className="text-[11px] text-zinc-500 mt-1">Manage SMC strategy risk, Binance CCXT keys, Supabase DB & Vercel Cron</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center px-6 border-b border-zinc-800 bg-zinc-950/40 gap-2">
          <button
            onClick={() => setActiveTab('strategy')}
            className={`py-3 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors ${
              activeTab === 'strategy'
                ? 'border-orange-500 text-orange-400'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Shield className="w-3.5 h-3.5" /> Strategy & Risk
          </button>
          <button
            onClick={() => setActiveTab('binance')}
            className={`py-3 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors ${
              activeTab === 'binance'
                ? 'border-orange-500 text-orange-400'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Key className="w-3.5 h-3.5" /> Binance API (CCXT)
          </button>
          <button
            onClick={() => setActiveTab('supabase')}
            className={`py-3 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors ${
              activeTab === 'supabase'
                ? 'border-orange-500 text-orange-400'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Database className="w-3.5 h-3.5" /> Supabase Database
          </button>
          <button
            onClick={() => setActiveTab('vercel')}
            className={`py-3 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-colors ${
              activeTab === 'vercel'
                ? 'border-orange-500 text-orange-400'
                : 'border-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" /> Vercel Cron Guide
          </button>
        </div>

        {/* Tab Contents */}
        <div className="p-6 overflow-y-auto space-y-5 flex-1">
          {/* TAB 1: STRATEGY & RISK */}
          {activeTab === 'strategy' && (
            <div className="space-y-5">
              <div className="bg-zinc-950/70 p-4 rounded-xl border border-zinc-800 space-y-4">
                <h3 className="text-xs font-bold text-zinc-200 uppercase tracking-wider">Trading Mode</h3>
                <div className="grid grid-cols-3 gap-3">
                  {(['PAPER', 'TESTNET', 'LIVE'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMode(m)}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        mode === m
                          ? 'bg-orange-500/10 border-orange-500/50 text-orange-400 font-bold shadow-sm'
                          : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                      }`}
                    >
                      <div className="text-xs font-bold">
                        {m === 'PAPER' ? 'Paper Trading' : m === 'TESTNET' ? 'Binance Testnet' : 'Live Binance'}
                      </div>
                      <div className="text-[10px] text-zinc-500 mt-1">
                        {m === 'PAPER'
                          ? 'Zero risk simulated $10k'
                          : m === 'TESTNET'
                          ? 'Binance sandbox API'
                          : 'Real capital live execution'}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Risk Settings */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-1.5">
                    Risk Per Trade (% Account)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      max="5"
                      value={riskPercent}
                      onChange={(e) => setRiskPercent(parseFloat(e.target.value) || 1)}
                      className="w-full bg-zinc-950 border border-zinc-800 text-zinc-100 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:border-orange-500"
                    />
                    <span className="absolute right-3 top-2 text-zinc-500 text-xs font-mono">%</span>
                  </div>
                  <p className="text-[10px] text-zinc-500 mt-1">Dynamically calculates lot size to risk exactly 1%</p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-1.5">
                    Risk-to-Reward Ratio (R:R)
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      step="0.5"
                      min="1"
                      max="10"
                      value={riskRewardRatio}
                      onChange={(e) => setRiskRewardRatio(parseFloat(e.target.value) || 3)}
                      className="w-full bg-zinc-950 border border-zinc-800 text-zinc-100 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:border-orange-500"
                    />
                    <span className="absolute right-3 top-2 text-zinc-500 text-xs font-mono">1:X</span>
                  </div>
                  <p className="text-[10px] text-zinc-500 mt-1">Standard SMC 1:3 Take-Profit target</p>
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-1.5">
                    Max Concurrent Positions
                  </label>
                  <input
                    type="number"
                    min="1"
                    max="10"
                    value={maxOpenPositions}
                    onChange={(e) => setMaxOpenPositions(parseInt(e.target.value, 10) || 3)}
                    className="w-full bg-zinc-950 border border-zinc-800 text-zinc-100 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:border-orange-500"
                  />
                  <p className="text-[10px] text-zinc-500 mt-1">Cap total simultaneous open trades</p>
                </div>
              </div>

              {/* Monitored Pairs Multi-Select */}
              <div>
                <label className="block text-xs font-bold text-zinc-300 mb-2">
                  Monitored Trading Pairs
                </label>
                <div className="flex flex-wrap gap-2">
                  {availableAllPairs.map((pair) => {
                    const isSelected = selectedPairs.includes(pair);
                    return (
                      <button
                        key={pair}
                        type="button"
                        onClick={() => togglePair(pair)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all ${
                          isSelected
                            ? 'bg-orange-500/10 text-orange-400 border border-orange-500/40 shadow-sm'
                            : 'bg-zinc-950 text-zinc-400 border border-zinc-800 hover:border-zinc-700'
                        }`}
                      >
                        {pair} {isSelected && '✓'}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Reset Balance Button */}
              <div className="pt-3 border-t border-zinc-800 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold text-zinc-200">Reset Paper Balance</div>
                  <div className="text-[11px] text-zinc-500">Restore virtual testing balance back to $10,000</div>
                </div>
                <button
                  type="button"
                  onClick={() => onResetBalance(10000)}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-zinc-800 hover:bg-zinc-750 text-zinc-200 border border-zinc-700"
                >
                  Reset to $10,000
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: BINANCE API (CCXT) */}
          {activeTab === 'binance' && (
            <div className="space-y-4">
              <div className="bg-orange-500/10 border border-orange-500/20 p-3.5 rounded-xl text-xs text-orange-400 space-y-1">
                <div className="font-bold flex items-center gap-1.5">
                  <Shield className="w-4 h-4" /> CCXT Binance Connectivity
                </div>
                <p className="text-[11px] text-orange-400/80">
                  Public market data (OHLCV candles & tickers) works without API keys. Enter your Binance API key and secret below if you want to execute live or testnet orders directly.
                </p>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-1">Binance API Key</label>
                  <input
                    type="password"
                    placeholder="Enter Binance API Key..."
                    value={apiKey}
                    onChange={(e) => setApiKey(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 text-zinc-100 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:border-orange-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-1">Binance API Secret</label>
                  <input
                    type="password"
                    placeholder="Enter Binance Secret Key..."
                    value={apiSecret}
                    onChange={(e) => setApiSecret(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 text-zinc-100 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:border-orange-500"
                  />
                </div>

                <div className="flex items-center gap-6 pt-2">
                  <label className="flex items-center gap-2 cursor-pointer text-xs text-zinc-300">
                    <input
                      type="checkbox"
                      checked={isTestnet}
                      onChange={(e) => setIsTestnet(e.target.checked)}
                      className="rounded border-zinc-800 text-orange-500 focus:ring-0"
                    />
                    <span>Enable Binance Testnet Sandbox</span>
                  </label>

                  <label className="flex items-center gap-2 cursor-pointer text-xs text-zinc-300">
                    <input
                      type="checkbox"
                      checked={useFutures}
                      onChange={(e) => setUseFutures(e.target.checked)}
                      className="rounded border-zinc-800 text-orange-500 focus:ring-0"
                    />
                    <span>USDT-M Futures (Default is Spot)</span>
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: SUPABASE DATABASE */}
          {activeTab === 'supabase' && (
            <div className="space-y-4">
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-1">Supabase Project URL</label>
                  <input
                    type="text"
                    placeholder="https://xyzcompany.supabase.co"
                    value={supabaseUrl}
                    onChange={(e) => setSupabaseUrl(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 text-zinc-100 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:border-orange-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-zinc-300 mb-1">Supabase Anon Key / Service Role</label>
                  <input
                    type="password"
                    placeholder="eyJhbGciOiJIUzI1NiIsIn..."
                    value={supabaseAnonKey}
                    onChange={(e) => setSupabaseAnonKey(e.target.value)}
                    className="w-full bg-zinc-950 border border-zinc-800 text-zinc-100 rounded-lg px-3 py-2 text-xs font-mono focus:outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              {/* SQL Schema Generator */}
              <div className="bg-zinc-950 p-4 rounded-xl border border-zinc-800 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-zinc-200">Supabase SQL Table Schema</span>
                  <button
                    onClick={handleCopySql}
                    className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 border border-zinc-700 flex items-center gap-1 transition-colors"
                  >
                    {copiedSql ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                    <span>{copiedSql ? 'Copied!' : 'Copy SQL Schema'}</span>
                  </button>
                </div>
                <p className="text-[11px] text-zinc-500">
                  Copy and run this SQL query directly in your Supabase project SQL Editor to provision tables for bot settings, signals, positions, and logs.
                </p>
                <pre className="text-[10px] text-zinc-400 bg-zinc-900 p-2.5 rounded-lg font-mono overflow-x-auto max-h-36 border border-zinc-800">
                  {SUPABASE_SQL_SCHEMA.slice(0, 500)}...
                </pre>
              </div>
            </div>
          )}

          {/* TAB 4: VERCEL CRON GUIDE */}
          {activeTab === 'vercel' && (
            <div className="space-y-4 text-xs text-zinc-300 leading-relaxed">
              <div className="bg-zinc-950 p-4 rounded-xl border border-zinc-800 space-y-2.5">
                <h3 className="font-bold text-zinc-100 text-sm flex items-center gap-2">
                  <Terminal className="w-4 h-4 text-orange-400" /> Vercel Cron Job Configuration
                </h3>
                <p className="text-zinc-400 text-xs">
                  This bot includes a turnkey <code className="text-orange-400 font-mono">vercel.json</code> file configuring automatic signal checks every 5 minutes:
                </p>
                <div className="bg-zinc-900 p-3 rounded-lg border border-zinc-800 font-mono text-[11px] text-orange-300">
                  {`{
  "crons": [
    {
      "path": "/api/cron/check-signals",
      "schedule": "*/5 * * * *"
    }
  ]
}`}
                </div>
              </div>

              <div className="bg-zinc-950 p-4 rounded-xl border border-zinc-800 space-y-2">
                <h4 className="font-bold text-zinc-200 text-xs">How Vercel Triggers Works:</h4>
                <ul className="list-disc list-inside space-y-1 text-zinc-400 text-[11px]">
                  <li>Vercel invokes <code className="text-zinc-200 font-mono">GET /api/cron/check-signals</code> every 5 minutes.</li>
                  <li>The endpoint fetches live OHLCV Binance candles for all configured pairs.</li>
                  <li>Detects SMC Order Blocks, Fair Value Gaps, and market structure.</li>
                  <li>Checks active positions for 1:3 Take-Profit or 1% Stop-Loss execution.</li>
                  <li>Opens new positions dynamically sized to strictly 1% account risk.</li>
                </ul>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-6 py-4 border-t border-zinc-800 bg-zinc-950/70">
          <div className="text-xs text-zinc-400">
            {saveSuccess && <span className="text-emerald-400 font-bold">✓ Settings saved successfully</span>}
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-semibold text-zinc-400 hover:text-zinc-200 bg-zinc-800 hover:bg-zinc-750 rounded-lg transition-colors"
            >
              Cancel
            </button>
            <button
              id="btn-save-settings-submit"
              onClick={handleSave}
              disabled={isSaving}
              className="px-4 py-1.5 text-xs font-bold text-zinc-950 bg-orange-400 hover:bg-orange-300 rounded-lg flex items-center gap-1.5 transition-colors disabled:opacity-50 shadow-sm"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{isSaving ? 'Saving...' : 'Save Settings'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
