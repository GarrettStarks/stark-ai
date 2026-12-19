import { financeCategoryFor, listAssets } from "@/lib/assets";
import { addDays, chicagoToday } from "@/lib/dates";
import { getSupabase } from "@/lib/supabase/browser";

export type AccountKind = "asset" | "liability";
export type AccountSource = "manual" | "closet" | "assets";
export type ChartRange = "1W" | "1M" | "3M" | "YTD" | "1Y" | "ALL";

export const ASSET_CATEGORIES = [
  { id: "cash", label: "Cash" },
  { id: "investments", label: "Investments" },
  { id: "crypto", label: "Crypto" },
  { id: "real_estate", label: "Real estate" },
  { id: "vehicles", label: "Vehicles" },
  { id: "personal", label: "Personal items" },
  { id: "closet", label: "Closet" },
  { id: "other", label: "Other" },
] as const;

export const ASSETS_OWNED_CATEGORIES = new Set(["closet", "vehicles", "real_estate", "personal"]);

export const LIABILITY_CATEGORIES = [
  { id: "loans", label: "Loans" },
  { id: "credit_cards", label: "Credit cards" },
  { id: "mortgage", label: "Mortgage" },
  { id: "other", label: "Other" },
] as const;

export type FinanceAccount = {
  id: string;
  userId: string;
  kind: AccountKind;
  category: string;
  name: string;
  subtitle: string | null;
  currentValue: number;
  currency: string;
  source: AccountSource;
  sourceKey: string | null;
  sortOrder: number;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AccountValuePoint = {
  accountId: string;
  loggedOn: string;
  value: number;
};

export type NetWorthPoint = {
  day: string;
  assets: number;
  liabilities: number;
  netWorth: number;
};

export type CategoryBucket = {
  id: string;
  label: string;
  kind: AccountKind;
  total: number;
  count: number;
  accounts: FinanceAccount[];
};

const ACCOUNT_COLUMNS =
  "id, user_id, kind, category, name, subtitle, current_value, currency, source, source_key, sort_order, archived_at, created_at, updated_at";

function client() {
  const supabase = getSupabase();
  if (!supabase) throw new Error("Your account is not connected.");
  return supabase;
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function money(value: unknown): number {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return 0;
  return Math.round(number * 100) / 100;
}

function asAccount(row: Record<string, unknown>): FinanceAccount {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    kind: row.kind === "liability" ? "liability" : "asset",
    category: String(row.category ?? "other"),
    name: String(row.name ?? "Account"),
    subtitle: text(row.subtitle),
    currentValue: money(row.current_value),
    currency: String(row.currency ?? "USD"),
    source: row.source === "closet" ? "closet" : row.source === "assets" ? "assets" : "manual",
    sourceKey: text(row.source_key),
    sortOrder: Number(row.sort_order ?? 0) || 0,
    archivedAt: text(row.archived_at),
    createdAt: String(row.created_at ?? ""),
    updatedAt: String(row.updated_at ?? ""),
  };
}

export function formatUsd(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(value);
}

export function formatSignedUsd(value: number) {
  const abs = formatUsd(Math.abs(value));
  if (value > 0) return `▲ ${abs}`;
  if (value < 0) return `▼ ${abs}`;
  return abs;
}

export function categoryLabel(kind: AccountKind, category: string) {
  const list = kind === "asset" ? ASSET_CATEGORIES : LIABILITY_CATEGORIES;
  return list.find((item) => item.id === category)?.label ?? category.replace(/_/g, " ");
}

export async function requireUserId(): Promise<string> {
  const supabase = client();
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Sign in to manage finance.");
  return data.user.id;
}

export async function listAccounts(includeArchived = false): Promise<FinanceAccount[]> {
  const supabase = client();
  let query = supabase.from("finance_accounts").select(ACCOUNT_COLUMNS).order("sort_order").order("created_at");
  if (!includeArchived) query = query.is("archived_at", null);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((row) => asAccount(row as Record<string, unknown>));
}

/** Est. Closet total from owned items (retail, else cost) × quantity. Bundle children are skipped. */
export async function closetAssetTotal(): Promise<{ total: number; itemCount: number }> {
  const supabase = client();
  const { data, error } = await supabase
    .from("closet_items")
    .select("price_paid, retail_value, quantity, status, bundle_parent_id, gift_hidden")
    .eq("status", "owned")
    .is("bundle_parent_id", null);
  if (error) throw error;

  let total = 0;
  let itemCount = 0;
  for (const row of data ?? []) {
    if (row.gift_hidden === true) continue;
    const unit = money(row.retail_value ?? row.price_paid);
    const qty = Math.max(1, Math.round(Number(row.quantity) || 1));
    if (unit <= 0) continue;
    total += unit * qty;
    itemCount += qty;
  }
  return { total: Math.round(total * 100) / 100, itemCount };
}

/** Ensure the auto Closet asset exists and mirrors the current Closet valuation. */
export async function syncClosetAccount(): Promise<FinanceAccount> {
  const userId = await requireUserId();
  const supabase = client();
  const { total, itemCount } = await closetAssetTotal();

  const { data: existing, error: findError } = await supabase
    .from("finance_accounts")
    .select(ACCOUNT_COLUMNS)
    .eq("user_id", userId)
    .eq("source_key", "closet")
    .maybeSingle();
  if (findError) throw findError;

  const subtitle = itemCount === 1 ? "1 item · auto" : `${itemCount} items · auto`;

  if (existing) {
    const { data, error } = await supabase
      .from("finance_accounts")
      .update({
        current_value: total,
        subtitle,
        archived_at: null,
        category: "closet",
        kind: "asset",
        name: "Closet",
      })
      .eq("id", existing.id)
      .select(ACCOUNT_COLUMNS)
      .single();
    if (error) throw error;
    return asAccount(data as Record<string, unknown>);
  }

  const { data, error } = await supabase
    .from("finance_accounts")
    .insert({
      user_id: userId,
      kind: "asset",
      category: "closet",
      name: "Closet",
      subtitle,
      current_value: total,
      currency: "USD",
      source: "closet",
      source_key: "closet",
      sort_order: 900,
    })
    .select(ACCOUNT_COLUMNS)
    .single();
  if (error) throw error;
  return asAccount(data as Record<string, unknown>);
}

/** Mirror active Assets with a market value into this user's Finance accounts. */
export async function syncAssetAccounts(): Promise<void> {
  const userId = await requireUserId();
  const supabase = client();
  const assets = (await listAssets(true)).filter((asset) => asset.active && asset.estimatedMarketValue != null);
  const liveKeys = new Set(assets.map((asset) => asset.id));

  const { data: existingRows, error: existingError } = await supabase
    .from("finance_accounts")
    .select(ACCOUNT_COLUMNS)
    .eq("user_id", userId)
    .eq("source", "assets");
  if (existingError) throw existingError;

  const existingByKey = new Map(
    (existingRows ?? []).map((row) => {
      const account = asAccount(row as Record<string, unknown>);
      return [account.sourceKey ?? "", account] as const;
    }),
  );

  const { data: manuals, error: manualError } = await supabase
    .from("finance_accounts")
    .select(ACCOUNT_COLUMNS)
    .eq("user_id", userId)
    .eq("source", "manual")
    .eq("kind", "asset")
    .is("archived_at", null);
  if (manualError) throw manualError;
  const leftoverManuals = (manuals ?? []).map((row) => asAccount(row as Record<string, unknown>));

  for (const asset of assets) {
    const category = financeCategoryFor(asset);
    const value = asset.estimatedMarketValue ?? 0;
    const subtitle = "Synced from Assets";
    const current = existingByKey.get(asset.id);

    if (current) {
      const { error } = await supabase
        .from("finance_accounts")
        .update({
          current_value: value,
          subtitle,
          archived_at: null,
          category,
          kind: "asset",
          name: asset.name,
        })
        .eq("id", current.id);
      if (error) throw error;
      await logAccountValue(current.id, value);
      continue;
    }

    const match = leftoverManuals.find(
      (account) =>
        account.category === category &&
        (account.name === asset.name ||
          account.name.toLowerCase().includes(asset.model?.toLowerCase() ?? "___") ||
          asset.name.toLowerCase().includes(account.name.toLowerCase())),
    );

    if (match) {
      const { error } = await supabase
        .from("finance_accounts")
        .update({
          source: "assets",
          source_key: asset.id,
          current_value: value,
          subtitle,
          archived_at: null,
          category,
          kind: "asset",
          name: asset.name,
        })
        .eq("id", match.id);
      if (error) throw error;
      leftoverManuals.splice(leftoverManuals.indexOf(match), 1);
      await logAccountValue(match.id, value);
      await supabase.from("assets").update({ finance_account_id: match.id }).eq("id", asset.id).is("finance_account_id", null);
      continue;
    }

    const { data, error } = await supabase
      .from("finance_accounts")
      .insert({
        user_id: userId,
        kind: "asset",
        category,
        name: asset.name,
        subtitle,
        current_value: value,
        currency: "USD",
        source: "assets",
        source_key: asset.id,
        sort_order: category === "real_estate" ? 700 : category === "vehicles" ? 710 : 720,
      })
      .select("id")
      .single();
    if (error) throw error;
    await logAccountValue(String(data.id), value);
    await supabase.from("assets").update({ finance_account_id: data.id }).eq("id", asset.id).is("finance_account_id", null);
  }

  for (const account of existingByKey.values()) {
    if (account.sourceKey && liveKeys.has(account.sourceKey)) continue;
    if (account.archivedAt) continue;
    const { error } = await supabase
      .from("finance_accounts")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", account.id);
    if (error) throw error;
  }
}

export function isSyncedAccount(account: Pick<FinanceAccount, "source">) {
  return account.source === "closet" || account.source === "assets";
}

export async function createAccount(input: {
  kind: AccountKind;
  category: string;
  name: string;
  subtitle?: string | null;
  currentValue: number;
}): Promise<FinanceAccount> {
  const userId = await requireUserId();
  const supabase = client();
  const name = input.name.trim();
  const category = input.category.trim();
  if (!name) throw new Error("Name is required.");
  if (!category) throw new Error("Category is required.");
  if (input.kind === "asset" && ASSETS_OWNED_CATEGORIES.has(category)) {
    throw new Error("That category is managed in Assets or Closet.");
  }

  const { data, error } = await supabase
    .from("finance_accounts")
    .insert({
      user_id: userId,
      kind: input.kind,
      category,
      name,
      subtitle: text(input.subtitle ?? null),
      current_value: money(input.currentValue),
      currency: "USD",
      source: "manual",
    })
    .select(ACCOUNT_COLUMNS)
    .single();
  if (error) throw error;
  const account = asAccount(data as Record<string, unknown>);
  await logAccountValue(account.id, account.currentValue);
  return account;
}

export async function updateAccount(
  id: string,
  patch: {
    name?: string;
    subtitle?: string | null;
    category?: string;
    currentValue?: number;
  },
): Promise<FinanceAccount> {
  const supabase = client();
  const body: Record<string, unknown> = {};
  if (patch.name != null) {
    const name = patch.name.trim();
    if (!name) throw new Error("Name is required.");
    body.name = name;
  }
  if (patch.subtitle !== undefined) body.subtitle = text(patch.subtitle);
  if (patch.category != null) {
    const category = patch.category.trim();
    if (!category) throw new Error("Category is required.");
    body.category = category;
  }
  if (patch.currentValue != null) body.current_value = money(patch.currentValue);

  const { data: existing, error: existingError } = await supabase
    .from("finance_accounts")
    .select("source")
    .eq("id", id)
    .single();
  if (existingError) throw existingError;
  if (existing.source === "closet" && (patch.name != null || patch.category != null || patch.currentValue != null)) {
    throw new Error("Closet is calculated automatically.");
  }
  if (existing.source === "assets" && (patch.name != null || patch.category != null || patch.currentValue != null)) {
    throw new Error("This value is synced from Assets.");
  }

  const { data, error } = await supabase.from("finance_accounts").update(body).eq("id", id).select(ACCOUNT_COLUMNS).single();
  if (error) throw error;
  const account = asAccount(data as Record<string, unknown>);
  if (patch.currentValue != null) await logAccountValue(account.id, account.currentValue);
  return account;
}

export async function archiveAccount(id: string): Promise<void> {
  const supabase = client();
  const { data: existing, error: existingError } = await supabase
    .from("finance_accounts")
    .select("source")
    .eq("id", id)
    .single();
  if (existingError) throw existingError;
  if (existing.source === "closet") throw new Error("Closet cannot be removed.");
  if (existing.source === "assets") throw new Error("Assets accounts cannot be removed here.");

  const { error } = await supabase.from("finance_accounts").update({ archived_at: new Date().toISOString() }).eq("id", id);
  if (error) throw error;
}

export async function logAccountValue(accountId: string, value: number, day = chicagoToday()): Promise<void> {
  const userId = await requireUserId();
  const supabase = client();
  const { error } = await supabase.from("finance_account_values").upsert(
    {
      user_id: userId,
      account_id: accountId,
      logged_on: day,
      value: money(value),
    },
    { onConflict: "account_id,logged_on" },
  );
  if (error) throw error;
}

/** Write today's snapshot for every active account (refresh / open finance). */
export async function ensureDailyLog(accounts?: FinanceAccount[], day = chicagoToday()): Promise<void> {
  const list = accounts ?? (await listAccounts());
  const userId = await requireUserId();
  if (!list.length) return;
  const supabase = client();
  const rows = list.map((account) => ({
    user_id: userId,
    account_id: account.id,
    logged_on: day,
    value: account.currentValue,
  }));
  const { error } = await supabase.from("finance_account_values").upsert(rows, { onConflict: "account_id,logged_on" });
  if (error) throw error;
}

export async function listAccountValues(fromDay?: string): Promise<AccountValuePoint[]> {
  const supabase = client();
  let query = supabase
    .from("finance_account_values")
    .select("account_id, logged_on, value")
    .order("logged_on", { ascending: true });
  if (fromDay) query = query.gte("logged_on", fromDay);
  const { data, error } = await query;
  if (error) throw error;
  return (data ?? []).map((row) => ({
    accountId: String(row.account_id),
    loggedOn: String(row.logged_on),
    value: money(row.value),
  }));
}

export function rangeStart(range: ChartRange, today = chicagoToday()): string | null {
  if (range === "ALL") return null;
  if (range === "1W") return addDays(today, -6);
  if (range === "1M") return addDays(today, -29);
  if (range === "3M") return addDays(today, -89);
  if (range === "1Y") return addDays(today, -364);
  const [year] = today.split("-");
  return `${year}-01-01`;
}

export function buildNetWorthSeries(
  accounts: FinanceAccount[],
  points: AccountValuePoint[],
  range: ChartRange,
  today = chicagoToday(),
): NetWorthPoint[] {
  const start = rangeStart(range, today);
  const activeIds = new Set(accounts.map((account) => account.id));
  const byDay = new Map<string, Map<string, number>>();

  for (const point of points) {
    if (!activeIds.has(point.accountId)) continue;
    if (start && point.loggedOn < start) continue;
    if (point.loggedOn > today) continue;
    let dayMap = byDay.get(point.loggedOn);
    if (!dayMap) {
      dayMap = new Map();
      byDay.set(point.loggedOn, dayMap);
    }
    dayMap.set(point.accountId, point.value);
  }

  // Carry last known value forward so sparse logs still chart.
  const days = [...byDay.keys()].sort();
  if (!days.includes(today) && accounts.length) days.push(today);

  const last = new Map<string, number>();
  for (const account of accounts) last.set(account.id, account.currentValue);

  // Seed with earliest known value per account before the window.
  for (const point of points) {
    if (!activeIds.has(point.accountId)) continue;
    if (start && point.loggedOn >= start) continue;
    last.set(point.accountId, point.value);
  }

  const kindById = new Map(accounts.map((account) => [account.id, account.kind]));
  const series: NetWorthPoint[] = [];

  for (const day of days) {
    if (start && day < start) continue;
    const dayMap = byDay.get(day);
    if (dayMap) {
      for (const [accountId, value] of dayMap) last.set(accountId, value);
    }
    // On today, prefer live account balances.
    if (day === today) {
      for (const account of accounts) last.set(account.id, account.currentValue);
    }
    let assets = 0;
    let liabilities = 0;
    for (const [accountId, value] of last) {
      if (kindById.get(accountId) === "liability") liabilities += value;
      else assets += value;
    }
    series.push({
      day,
      assets: Math.round(assets * 100) / 100,
      liabilities: Math.round(liabilities * 100) / 100,
      netWorth: Math.round((assets - liabilities) * 100) / 100,
    });
  }

  return series;
}

export function totalsFromAccounts(accounts: FinanceAccount[]) {
  let assets = 0;
  let liabilities = 0;
  for (const account of accounts) {
    if (account.kind === "liability") liabilities += account.currentValue;
    else assets += account.currentValue;
  }
  return {
    assets: Math.round(assets * 100) / 100,
    liabilities: Math.round(liabilities * 100) / 100,
    netWorth: Math.round((assets - liabilities) * 100) / 100,
  };
}

export function groupByCategory(accounts: FinanceAccount[], kind: AccountKind): CategoryBucket[] {
  const defs = kind === "asset" ? ASSET_CATEGORIES : LIABILITY_CATEGORIES;
  const map = new Map<string, FinanceAccount[]>();
  for (const account of accounts.filter((item) => item.kind === kind)) {
    const list = map.get(account.category) ?? [];
    list.push(account);
    map.set(account.category, list);
  }

  const buckets: CategoryBucket[] = [];
  for (const def of defs) {
    const list = map.get(def.id);
    if (!list?.length) continue;
    map.delete(def.id);
    buckets.push({
      id: def.id,
      label: def.label,
      kind,
      total: list.reduce((sum, item) => sum + item.currentValue, 0),
      count: list.length,
      accounts: list,
    });
  }
  for (const [id, list] of map) {
    buckets.push({
      id,
      label: categoryLabel(kind, id),
      kind,
      total: list.reduce((sum, item) => sum + item.currentValue, 0),
      count: list.length,
      accounts: list,
    });
  }
  return buckets.sort((a, b) => b.total - a.total);
}

export function changeForRange(series: NetWorthPoint[], key: keyof Pick<NetWorthPoint, "netWorth" | "assets" | "liabilities">) {
  if (series.length < 2) return { amount: 0, percent: 0 };
  const first = series[0][key];
  const last = series[series.length - 1][key];
  const amount = Math.round((last - first) * 100) / 100;
  const percent = first === 0 ? 0 : Math.round((amount / Math.abs(first)) * 1000) / 10;
  return { amount, percent };
}
