// Token Radar's value model, written for this entry: one sealed snapshot in,
// one ranked board out. No protocol name is ever special-cased; every row is
// scored by the same arithmetic from the snapshot's own figures.
//
// A protocol is pre-token when the snapshot records no token for it at all
// (market cap, CoinGecko id and symbol all null). The board ranks the
// pre-token protocols that are not exchanges and whose names carry no version
// marker: the watchlist first, then every other such protocol, strongest
// first. Live-token protocols are kept apart and shown with the market's own
// values, never mixed into the ranked board.
//
// Implied value, per protocol:
//
//   peerMultiple = median(mcap_usd / tvl_usd) over live-token protocols in
//                  the same category, capped at PEER_CAP (0.50); a category
//                  needs at least 3 live peers, else the global median is used.
//   growthMult   = 1 + clamp(change_7d, -60, 120) / 100 * GROWTH_WEIGHT
//   maturityMult = 0.6 + min(age_days, 1095) / 1095 * 0.4
//                  (age unknown: 365 days)
//   chainMult    = 1 + 0.03 * min(chains - 1, 5)
//   implied      = TVL * peerMultiple * growthMult * maturityMult * chainMult
//
// The peer multiple is the model's core idea: a launch is worth what the
// market already pays, per dollar of TVL, for tokens in the same line of
// business. Growth, maturity and chain reach then adjust that anchor.
//
// radar-3 (14 Dec 2026) keeps that anchor and adds the accounting and the
// honesty the first board lacked: every one of the snapshot's protocols is
// accounted for (token recorded, pre-token but a wrapped/staked/bridged or
// exchange product, or ranked), the model is back-tested leave-one-out on
// the live-token protocols it can check itself against, each row carries
// the uncertainty band that back-test earns it and a confidence grade, and
// the growth weight is halved to 0.25 — a seven-day TVL move is mostly
// noise, and the back-test prefers the smaller weight. Farm plans gain a
// total budget, a category risk note and a stop rule.

/** One protocol entry, exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them and the sandbox changes. */
export interface ModelConstants {
  peer_cap: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  chain_step: number;
  chain_cap: number;
}

export const MODEL: ModelConstants = {
  peer_cap: 0.5,
  growth_weight: 0.25,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.6,
  maturity_range: 0.4,
  maturity_days: 1095,
  unknown_age_days: 365,
  chain_step: 0.03,
  chain_cap: 5,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-3';

/** How many live-token protocols the live view carries, by market cap. */
export const LIVE_ROWS = 24;

/** One farm step: its action, what it costs, and how long it takes. */
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

/** The model breakdown one board row carries, so the page can show its work. */
export interface ModelBreakdown {
  peer_multiple: number;
  peer_category: string | null;
  peer_count: number;
  growth_pct: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  chain_multiplier: number;
  age_days: number | null;
}

/** One row of board.json: the ranked board's row. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  /** The back-test's uncertainty band around the implied value, in dollars. */
  band_low_usd: number;
  band_high_usd: number;
  /** How much the row's inputs can be trusted: peer count, age, band width. */
  confidence: 'high' | 'medium' | 'low';
  watchlist: boolean;
  model: ModelBreakdown;
  farm_steps: string[];
}

/** A board row's compact form for data.js, with its farm plan included. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  band_low_usd: number;
  band_high_usd: number;
  confidence: 'high' | 'medium' | 'low';
  watchlist: boolean;
  model: ModelBreakdown;
  farm_steps: string[];
}

/** A live-token protocol: it already trades, so the board shows the market's value. */
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  multiple: number | null;
}

/** Every protocol in the snapshot, accounted for: nothing silently dropped. */
export interface Accounting {
  total: number;
  token_recorded: number;
  pre_token: number;
  /** Pre-token but kept off the board, by the rule that kept it off. */
  excluded: { reason: string; count: number }[];
  ranked: number;
  watchlist: number;
  early: number;
}

/** One leave-one-out back-test line: how the model did on live tokens. */
export interface ValidationLine {
  label: string;
  n: number;
  /** Median predicted/actual market cap: 1.00 is unbiased. */
  median_ratio: number;
  /** Share of predictions within a factor of two / three of the actual. */
  within_2x: number;
  within_3x: number;
  /** The typical miss as a factor: half the predictions land inside it. */
  typical_factor: number;
}

/** The model's own report card, computed from the snapshot's live tokens. */
export interface Validation {
  lines: ValidationLine[];
  /** Per-category typical miss factor, where enough live peers exist. */
  category_factor: Record<string, number>;
  global_factor: number;
}

/** Everything the dashboard needs: the board, the live set, and the model. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  accounting: Accounting;
  validation: Validation;
  rows: RadarRow[];
  live: LiveRow[];
  /** The top live-token protocols per category, for each detail view's peer comparison. */
  peers: LiveRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** Whole days from `listedAt` to `asOf`, clamped at zero; null when absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** The median of a list of numbers, or null when empty. */
function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid]!;
  return (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** A name ending in a release marker is a pool of another protocol, not a launch. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Categories the watchlist rule keeps out: wrapped, staked or bridged products of a token that already trades. */
const WRAPPED_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

/** Exchange names a protocol name must not begin with. */
const EXCHANGE_NAMES = new Set([
  'Binance',
  'Coinbase',
  'Bybit',
  'Kraken',
  'Bitget',
  'OKX',
  'Bitfinex',
  'Gemini',
]);

/** A whole word that marks a wrapped or staked product. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/**
 * Whether a protocol is one the board may rank: pre-token, and not a wrapped,
 * staked or bridged product of a token that already trades — the watchlist's
 * own rule, without its floor. A bridge or a wrapped token is not a protocol
 * still waiting on a launch of its own: WBTC is Bitcoin on Ethereum, and a
 * bridge's token would be the bridged asset, not a new launch.
 */
export function isRankable(p: SnapshotProtocol): boolean {
  if (!isPreToken(p)) return false;
  if (p.category !== null && WRAPPED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  const first = p.name.split(/\s+/)[0];
  if (first !== undefined && EXCHANGE_NAMES.has(first)) return false;
  return true;
}

/** Why a pre-token protocol is kept off the board, or null when it is ranked. */
export function exclusionReason(p: SnapshotProtocol): string | null {
  if (!isPreToken(p)) return null;
  if (p.category !== null && WRAPPED_CATEGORIES.has(p.category))
    return `${p.category} — a wrapped, staked, bridged or exchange product`;
  if (VERSIONED.test(p.name)) return 'versioned pool of another protocol';
  if (WRAPPED_WORD.test(p.name)) return 'wrapped or staked product by name';
  const first = p.name.split(/\s+/)[0];
  if (first !== undefined && EXCHANGE_NAMES.has(first)) return 'exchange product by name';
  return null;
}

/** The snapshot accounted for in full, so the board's coverage can be checked. */
export function buildAccounting(snapshot: Snapshot, board: BoardRow[]): Accounting {
  const pre = snapshot.protocols.filter(isPreToken);
  const byReason = new Map<string, number>();
  for (const p of pre) {
    const reason = exclusionReason(p);
    if (reason !== null) byReason.set(reason, (byReason.get(reason) ?? 0) + 1);
  }
  const watch = new Set(snapshot.watchlist);
  return {
    total: snapshot.protocols.length,
    token_recorded: snapshot.protocols.length - pre.length,
    pre_token: pre.length,
    excluded: [...byReason.entries()]
      .map(([reason, count]) => ({ reason, count }))
      .sort((a, b) => b.count - a.count || (a.reason < b.reason ? -1 : 1)),
    ranked: board.length,
    watchlist: board.filter((r) => watch.has(r.slug)).length,
    early: board.filter((r) => !watch.has(r.slug)).length,
  };
}

/**
 * Leave-one-out back-test on the live-token protocols: predict each one's
 * market cap from the others with the board's own formula, and report how
 * far off the predictions land. Three lines are shown so the reader can see
 * what the category peer multiple and the adjustments each earn: the filed
 * model, the peer multiple alone, and one global multiple for everything.
 * The typical miss factor becomes each board row's uncertainty band — a
 * single implied value with no band would claim a precision the snapshot
 * does not support.
 */
export function validateModel(snapshot: Snapshot, model: ModelConstants): Validation {
  const live = snapshot.protocols.filter(
    (p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0,
  );
  const predict = (
    p: SnapshotProtocol,
    variant: 'filed' | 'peer-only' | 'global',
  ): number => {
    const others = live.filter((q) => q.slug !== p.slug);
    const catPeers =
      p.category === null
        ? []
        : others.filter((q) => q.category === p.category).map((q) => q.mcap_usd! / q.tvl_usd);
    const all = others.map((q) => q.mcap_usd! / q.tvl_usd);
    const useCat = variant !== 'global' && catPeers.length >= MIN_PEERS;
    const multiple = Math.min(model.peer_cap, median(useCat ? catPeers : all) ?? 0);
    if (variant !== 'filed') return p.tvl_usd * multiple;
    const peers = {
      byCategory: new Map<string, number>(),
      global: multiple,
      counts: new Map<string, number>(),
    };
    return impliedValue(p, snapshot.as_of, peers, model).implied;
  };
  const line = (label: string, variant: 'filed' | 'peer-only' | 'global'): ValidationLine => {
    const ratios = live.map((p) => predict(p, variant) / p.mcap_usd!);
    const absLog = ratios.map((r) => Math.abs(Math.log10(r)));
    const within = (f: number) =>
      ratios.filter((r) => r >= 1 / f && r <= f).length / Math.max(1, ratios.length);
    return {
      label,
      n: live.length,
      median_ratio: round2(median(ratios) ?? 0),
      within_2x: round2(within(2)),
      within_3x: round2(within(3)),
      typical_factor: round2(10 ** (median(absLog) ?? 0)),
    };
  };
  const lines = [
    line(`filed model (${MODEL_VERSION})`, 'filed'),
    line('peer multiple alone', 'peer-only'),
    line('one global multiple', 'global'),
  ];
  // A category earns its own band only with enough live peers to measure;
  // the rest borrow the global typical factor.
  const byCategory = new Map<string, number[]>();
  for (const p of live) {
    if (p.category === null) continue;
    const list = byCategory.get(p.category) ?? [];
    list.push(Math.abs(Math.log10(predict(p, 'filed') / p.mcap_usd!)));
    byCategory.set(p.category, list);
  }
  const category_factor: Record<string, number> = {};
  for (const [category, errs] of [...byCategory.entries()].sort()) {
    if (errs.length >= 8) category_factor[category] = round2(10 ** (median(errs) ?? 0));
  }
  return { lines, category_factor, global_factor: lines[0]!.typical_factor };
}

/** A category needs this many live-token peers before its own median is trusted. */
export const MIN_PEERS = 3;

/**
 * The peer multiples: for each category with at least MIN_PEERS live-token
 * protocols, the median mcap/TVL among them (only protocols with a market
 * cap and positive TVL count), capped at the model's peer cap. Categories
 * with fewer live peers fall back to the global median: one live peer is
 * not a market. Returns the map, the global fallback, and every category's
 * live-peer count.
 */
export function peerMultiples(
  protocols: SnapshotProtocol[],
  model: ModelConstants,
): { byCategory: Map<string, number>; global: number; counts: Map<string, number> } {
  const byCategory = new Map<string, number[]>();
  const all: number[] = [];
  for (const p of protocols) {
    if (p.mcap_usd === null || p.mcap_usd <= 0 || p.tvl_usd <= 0) continue;
    const mult = p.mcap_usd / p.tvl_usd;
    all.push(mult);
    if (p.category !== null) {
      const list = byCategory.get(p.category) ?? [];
      list.push(mult);
      byCategory.set(p.category, list);
    }
  }
  const global = Math.min(model.peer_cap, median(all) ?? 0);
  const capped = new Map<string, number>();
  const counts = new Map<string, number>();
  for (const [category, list] of byCategory) {
    counts.set(category, list.length);
    if (list.length >= MIN_PEERS) {
      capped.set(category, Math.min(model.peer_cap, median(list) ?? global));
    }
  }
  return { byCategory: capped, global, counts };
}

/** The four multipliers and the implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  peers: { byCategory: Map<string, number>; global: number; counts: Map<string, number> },
  model: ModelConstants,
): { implied: number; breakdown: ModelBreakdown } {
  const age = ageDays(asOf, protocol.listed_at);
  const hasOwnPeers =
    protocol.category !== null && peers.byCategory.has(protocol.category);
  const peerMultiple = hasOwnPeers ? peers.byCategory.get(protocol.category!)! : peers.global;
  const peerCount =
    protocol.category !== null ? peers.counts.get(protocol.category) ?? 0 : 0;
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth));
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.unknown_age_days;
  const maturityMult =
    model.maturity_floor +
    (Math.min(Math.max(ageForModel, 0), model.maturity_days) / model.maturity_days) *
      model.maturity_range;
  const chainMult =
    1 + model.chain_step * Math.min(Math.max(protocol.chains.length - 1, 0), model.chain_cap);
  const implied = Math.max(
    1,
    Math.round(protocol.tvl_usd * peerMultiple * growthMult * maturityMult * chainMult),
  );
  return {
    implied,
    breakdown: {
      peer_multiple: round4(peerMultiple),
      peer_category: hasOwnPeers ? protocol.category : null,
      peer_count: peerCount,
      growth_pct: round2(growthPct),
      growth_multiplier: round4(growthMult),
      maturity_multiplier: round4(maturityMult),
      chain_multiplier: round4(chainMult),
      age_days: age,
    },
  };
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const round2 = (n: number): number => Math.round(n * 100) / 100;

/** The protocols the board ranks, strongest first, with ranks 1..n. */
export function buildBoard(
  snapshot: Snapshot,
  model: ModelConstants = MODEL,
  validation: Validation = validateModel(snapshot, model),
): BoardRow[] {
  const index = new Map(snapshot.protocols.map((p) => [p.slug, p]));
  const chosen = new Map<string, SnapshotProtocol>();
  // The watchlist is the floor: every slug it names is on the board.
  for (const slug of snapshot.watchlist) {
    const p = index.get(slug);
    if (p !== undefined) chosen.set(slug, p);
  }
  // The early radar: every other rankable pre-token protocol, by TVL.
  // The watchlist-style filter caps at 198 rows on this snapshot (40
  // watchlist + 158 other rankable); the board holds all of them rather
  // than inventing rows from wrapped, staked or bridged products.
  const early = snapshot.protocols
    .filter((p) => !chosen.has(p.slug) && isRankable(p))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
  for (const p of early) chosen.set(p.slug, p);

  const peers = peerMultiples(snapshot.protocols, model);
  const scored = [...chosen.values()].map((p) => {
    const { implied, breakdown } = impliedValue(p, snapshot.as_of, peers, model);
    return { p, implied, breakdown };
  });
  scored.sort(
    (a, b) => b.implied - a.implied || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0),
  );
  return scored.map((s, i) => {
    const age = s.breakdown.age_days;
    // The band the back-test earns this row: its category's typical miss
    // factor where that was measurable, else the global one. Confidence
    // grades the inputs, not the protocol: many live peers, a known age
    // and a narrow band grade high; a borrowed global multiple grades low.
    const factor =
      (s.p.category !== null ? validation.category_factor[s.p.category] : undefined) ??
      validation.global_factor;
    const confidence: BoardRow['confidence'] =
      s.breakdown.peer_category !== null && s.breakdown.peer_count >= 8 && age !== null && factor <= 3.5
        ? 'high'
        : s.breakdown.peer_category !== null && s.breakdown.peer_count >= MIN_PEERS
          ? 'medium'
          : 'low';
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token' as const,
      age_days: age,
      implied_value_usd: s.implied,
      band_low_usd: Math.max(1, Math.round(s.implied / factor)),
      band_high_usd: Math.round(s.implied * factor),
      confidence,
      watchlist: snapshot.watchlist.includes(s.p.slug),
      model: s.breakdown,
      farm_steps: farmSteps(s.p, age).map(stepText),
    };
  });
}

/** A step as one string: its action, then its cost and time, within 20..600 chars. */
export function stepText(step: FarmStep): string {
  let s = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (s.length > 600) s = `${s.slice(0, 596)}...`;
  if (s.length < 20) s = `${s} Hold the position and check the protocol's own page.`;
  return s;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The category's main action, in words a farmer can follow. */
function actionFor(p: SnapshotProtocol, capital: number, chain: string): string {
  const c = (p.category ?? '').toLowerCase();
  const name = p.name;
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))
    return `Supply $${capital} of USDC to ${name} on ${chain} and keep the lending position open.`;
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm'))
    return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (c.includes('bridge') || c.includes('cross chain'))
    return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (c.includes('staking') || c.includes('restak'))
    return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt token.`;
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis'))
    return `Deposit $${capital} of USDC as margin on ${name} and open one small hedged position.`;
  if (c.includes('prediction'))
    return `Fund $${capital} and place one market position on ${name} on ${chain}.`;
  if (c.includes('curator') || c.includes('allocator') || c.includes('onchain capital'))
    return `Deposit $${capital} into a ${name} vault on ${chain} and keep the vault shares.`;
  if (c.includes('stable'))
    return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (c.includes('rwa'))
    return `Mint $${capital} of the protocol's yield-bearing asset on ${chain} and hold it.`;
  if (c.includes('insurance'))
    return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy active.`;
  if (c.includes('liquid staking') || c.includes('staking pool'))
    return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (c.includes('chain'))
    return `Use $${capital} of the chain's native asset in ${name}'s app on ${chain} and keep using it weekly.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

/** A second, category-flavoured action for the weekly-activity step. */
function weeklyFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('lend') || c.includes('cdp')) return 'a deposit, a borrow, a repayment or a vote';
  if (c.includes('dex') || c.includes('yield')) return 'a swap, a deposit, a claim or a vote';
  if (c.includes('bridge')) return 'a bridge, a swap or a vote';
  if (c.includes('staking') || c.includes('restak')) return 'a stake, a restake or a vote';
  if (c.includes('perpetual') || c.includes('derivative')) return 'a trade, a deposit or a vote';
  if (c.includes('rwa')) return 'a mint, a deposit or a vote';
  return 'a deposit, a swap or a vote';
}

/** The risk that can actually lose the farm capital, by category. */
function riskFor(p: SnapshotProtocol): string {
  const c = (p.category ?? '').toLowerCase();
  if (c.includes('perpetual') || c.includes('derivative') || c.includes('basis'))
    return 'a leveraged position can be liquidated: keep margin small, hedge it, and never farm with money you cannot lose';
  if (c.includes('lend') || c.includes('cdp') || c.includes('collateral'))
    return 'borrowing against the deposit can be liquidated if collateral falls: borrow well under the limit or do not borrow at all';
  if (c.includes('dex') || c.includes('yield') || c.includes('leveraged farm'))
    return 'liquidity positions lose to impermanent loss when prices move: use a stable pair where the pool offers one';
  if (c.includes('curator') || c.includes('allocator') || c.includes('onchain capital'))
    return 'a curator vault can change strategy or lock withdrawals: read its withdrawal terms before depositing';
  if (c.includes('rwa') || c.includes('stable'))
    return 'the asset can depeg or freeze redemptions: check how redemption works before minting';
  if (c.includes('bridge') || c.includes('cross chain'))
    return 'bridged funds carry bridge risk: bridge only the farm amount, never your whole balance';
  if (c.includes('staking') || c.includes('restak'))
    return 'staked assets can be slashed or locked: check the unbonding period before staking';
  return 'the contract itself can fail: farm only an amount whose total loss you can accept';
}

/**
 * A protocol's farm plan: seven steps, each an action with a cost and a time.
 * Derived from the protocol's own record (category, chains, TVL, age, 7-day
 * change), never from a hand-written list of names. The plan states its
 * total budget up front, splits the entry when the record is young or TVL
 * is falling, names the category's real risk, and ends with a stop rule.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const action = actionFor(p, capital, chain);
  const gas = capital >= 150 ? 8 : 4;
  const weeks = Math.ceil(hold / 7);
  const totalGas = 3 + gas + weeks * 2;
  const falling = p.change_7d !== null && p.change_7d <= -10;
  const young = age !== null && age < 180;
  const tranche =
    falling || young
      ? ` Split it: half now, half in two weeks, because ${falling ? `TVL fell ${Math.abs(Math.round(p.change_7d!))}% in seven days` : 'the protocol is under six months on record'}.`
      : '';
  return [
    {
      text: `Budget first: $${capital} of capital plus about $${totalGas} of gas over ${hold} days farms ${p.name}; use a fresh wallet holding only that, seed phrase offline.`,
      cost: `$${capital + totalGas} all-in, and no more`,
      time: '5 minutes',
    },
    {
      text: action + tranche,
      cost: `$${capital} of capital and about $${gas} of gas on ${chain}`,
      time: '15 minutes to set up',
    },
    {
      text: `Make one qualifying action each week on ${p.name}, such as ${weeklyFor(p)}, so the wallet stays active across snapshots.`,
      cost: `about $2 of gas a week, $${weeks * 2} over the hold`,
      time: '10 minutes a week',
    },
    {
      text: `Know the risk before you hold: ${riskFor(p)}.`,
      cost: 'nothing to read the terms first',
      time: '10 minutes',
    },
    {
      text: `Hold the ${p.name} position for at least ${hold} days so the activity is counted in more than one snapshot, then reassess.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Stop rule: unwind ${p.name} if TVL halves from here, withdrawals pause, or no points, testnet or launch signal appears within ${hold + 30} days; claim only from links the protocol itself publishes.`,
      cost: 'about $4 of gas to exit, and never pay to claim',
      time: '15 minutes',
    },
    {
      text: `Write the wallet, the dates, the budget and every ${p.name} transaction in a farm log so you can repeat the position or unwind it.`,
      cost: 'nothing but the log',
      time: '5 minutes',
    },
  ];
}

/** The live-token protocols, by market cap, for the dashboard's live view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX' && p.mcap_usd !== null)
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      multiple:
        p.mcap_usd !== null && p.tvl_usd > 0 ? round4(p.mcap_usd / p.tvl_usd) : null,
    }));
}

/** The top live-token protocols in each category, by market cap, for peer comparison. */
export function peerRows(snapshot: Snapshot): LiveRow[] {
  const byCategory = new Map<string, LiveRow[]>();
  const live = snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX' && p.mcap_usd !== null)
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
      multiple:
        p.mcap_usd !== null && p.tvl_usd > 0 ? round4(p.mcap_usd / p.tvl_usd) : null,
    }));
  for (const p of live) {
    if (p.category === null) continue;
    const list = byCategory.get(p.category) ?? [];
    if (list.length < 5) list.push(p);
    byCategory.set(p.category, list);
  }
  return [...byCategory.values()].flat();
}

/** A board row's compact form for data.js, farm plan included. */
export function radarRow(row: BoardRow, watchlist: Set<string>): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    band_low_usd: row.band_low_usd,
    band_high_usd: row.band_high_usd,
    confidence: row.confidence,
    watchlist: watchlist.has(row.slug),
    model: row.model,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(
  snapshot: Snapshot,
  model: ModelConstants = MODEL,
): { board: BoardRow[]; radar: RadarData } {
  const validation = validateModel(snapshot, model);
  const board = buildBoard(snapshot, model, validation);
  const live = liveRows(snapshot);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    accounting: buildAccounting(snapshot, board),
    validation,
    rows: board.map((r) => radarRow(r, new Set(snapshot.watchlist))),
    live,
    peers: peerRows(snapshot),
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw))
    throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of))
    throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0)
    throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string'))
    throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v))
      throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (
      typeof p.slug !== 'string' ||
      typeof p.name !== 'string' ||
      typeof p.tvl_usd !== 'number' ||
      !Number.isFinite(p.tvl_usd)
    ) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains)
        ? p.chains.filter((c): c is string => typeof c === 'string')
        : [],
      tvl_usd: p.tvl_usd,
      change_7d:
        typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd:
        typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared value, farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0)
    return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++)
    if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++)
    if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd)
      return `row ${i + 1} outranks row ${i} on implied value`;
  if (
    board.length >= 2 &&
    board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd
  ) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps)
      if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0)
      return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

/** Recompute a row's implied value under changed sandbox constants (peer cap, growth weight). */
export function rescore(
  row: RadarRow,
  model: ModelConstants,
  peerMultiple: number,
): number {
  const growthPct = Math.min(
    model.growth_cap,
    Math.max(model.growth_floor, row.change_7d ?? 0),
  );
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const age = row.age_days ?? model.unknown_age_days;
  const maturityMult =
    model.maturity_floor +
    (Math.min(Math.max(age, 0), model.maturity_days) / model.maturity_days) *
      model.maturity_range;
  const chainMult =
    1 + model.chain_step * Math.min(Math.max(row.chains.length - 1, 0), model.chain_cap);
  return Math.max(1, Math.round(row.tvl_usd * peerMultiple * growthMult * maturityMult * chainMult));
}
