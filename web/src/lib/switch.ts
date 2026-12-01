/**
 * Switch (api.onswitch.xyz) Direct Nigerian Naira Bank On-Ramp & Off-Ramp client for Celo Mainnet.
 * Live-verified asset: `celo:usdt` (NGN BANK <-> USD₮ on Celo Mainnet).
 */

const COUNTRY = 'NG';
const CURRENCY = 'NGN';
const CHANNEL = 'BANK';

export interface SwitchBank {
  name: string;
  code: string;
}

export interface SwitchOnrampResult {
  reference: string;
  bankName: string | null;
  accountNumber: string;
  accountName: string | null;
  amountNgn: number;
  expectedUsdt: number | null;
  rate: number | null;
  expiresAt: string | null;
  raw?: unknown;
}

export interface SwitchOfframpResult {
  reference: string;
  depositAddress: string;
  depositAmountUsdt: number | null;
  destinationNgn: number | null;
  rate: number | null;
  expiresAt: string | null;
  raw?: unknown;
}

export function getSwitchConfig() {
  const apiKey = process.env.SWITCH_API_KEY?.trim() ?? '';
  const baseUrl = (process.env.SWITCH_BASE_URL?.trim() || 'https://api.onswitch.xyz').replace(
    /\/+$/,
    '',
  );
  const asset = process.env.SWITCH_ASSET?.trim() || 'celo:usdt';
  return { apiKey, baseUrl, asset, configured: Boolean(apiKey) };
}

async function callSwitch<T>(
  method: 'GET' | 'POST',
  path: string,
  body?: Record<string, unknown>,
  fetchImpl: typeof fetch = fetch,
): Promise<T> {
  const { apiKey, baseUrl } = getSwitchConfig();
  if (!apiKey) {
    throw new Error('SWITCH_API_KEY is not configured in .env');
  }

  const res = await fetchImpl(`${baseUrl}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'x-service-key': apiKey,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });

  const json = (await res.json().catch(() => null)) as {
    success?: boolean;
    message?: string;
    data?: T;
  } | null;

  if (!res.ok || json?.success === false) {
    throw new Error(json?.message || `Switch API error (${res.status}) on ${path}`);
  }
  return (json?.data ?? json) as T;
}

export async function getSwitchCeloRates(fetchImpl: typeof fetch = fetch) {
  const { asset } = getSwitchConfig();
  const [onramp, offramp] = await Promise.all([
    callSwitch<{ rate?: number }>(
      'POST',
      '/onramp/rate',
      { country: COUNTRY, currency: CURRENCY, asset, channel: CHANNEL },
      fetchImpl,
    ),
    callSwitch<{ rate?: number }>(
      'POST',
      '/offramp/rate',
      { country: COUNTRY, currency: CURRENCY, asset, channel: CHANNEL },
      fetchImpl,
    ),
  ]);

  return {
    asset,
    onrampNgnPerUsdt: onramp.rate ?? null,
    offrampNgnPerUsdt: offramp.rate ?? null,
  };
}

export async function listSwitchNigerianBanks(
  fetchImpl: typeof fetch = fetch,
): Promise<SwitchBank[]> {
  const query = new URLSearchParams({ country: COUNTRY, channel: CHANNEL });
  const data = await callSwitch<
    SwitchBank[] | { institutions?: SwitchBank[]; banks?: SwitchBank[] }
  >('GET', `/institutions?${query.toString()}`, undefined, fetchImpl);

  if (Array.isArray(data)) return data;
  return data.institutions ?? data.banks ?? [];
}

export async function resolveSwitchBankAccount(
  params: { bankCode: string; accountNumber: string },
  fetchImpl: typeof fetch = fetch,
): Promise<{ accountName: string | null }> {
  const data = await callSwitch<{ account_name?: string; accountName?: string }>(
    'POST',
    '/lookup',
    {
      country: COUNTRY,
      bank_code: params.bankCode,
      account_number: params.accountNumber,
    },
    fetchImpl,
  );
  return { accountName: data.account_name ?? data.accountName ?? null };
}

/**
 * Initiates a Direct Nigerian Bank Transfer checkout that settles `celo:usdt` straight into the merchant's Celo wallet.
 */
export async function initiateSwitchBankOnramp(
  params: {
    reference: string;
    amountNgn: number;
    walletAddress: string;
    holderName?: string;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<SwitchOnrampResult> {
  const { asset } = getSwitchConfig();
  const data = await callSwitch<{
    reference?: string;
    rate?: number;
    source?: { amount?: number };
    destination?: { amount?: number };
    deposit?: {
      bank_name?: string;
      account_number?: string;
      account_name?: string;
      expires_at?: string;
    };
  }>(
    'POST',
    '/onramp/initiate',
    {
      country: COUNTRY,
      currency: CURRENCY,
      asset,
      channel: CHANNEL,
      amount: params.amountNgn,
      reference: params.reference,
      wallet_address: params.walletAddress,
      holder_name: params.holderName ?? 'TillFX Merchant',
    },
    fetchImpl,
  );

  if (!data.deposit?.account_number) {
    throw new Error('Switch did not return a virtual Naira bank account number.');
  }

  return {
    reference: data.reference ?? params.reference,
    bankName: data.deposit.bank_name ?? null,
    accountNumber: data.deposit.account_number,
    accountName: data.deposit.account_name ?? null,
    amountNgn: data.source?.amount ?? params.amountNgn,
    expectedUsdt: data.destination?.amount ?? null,
    rate: data.rate ?? null,
    expiresAt: data.deposit.expires_at ?? null,
    raw: data,
  };
}

/**
 * Initiates a Direct Nigerian Bank Cash-Out (`celo:usdt` -> Nigerian bank account in NGN).
 */
export async function initiateSwitchBankOfframp(
  params: {
    reference: string;
    amountUsdt: number;
    bankCode: string;
    accountNumber: string;
    accountName: string;
    refundAddress: string;
  },
  fetchImpl: typeof fetch = fetch,
): Promise<SwitchOfframpResult> {
  const { asset } = getSwitchConfig();
  const data = await callSwitch<{
    reference?: string;
    rate?: number;
    destination?: { amount?: number };
    deposit?: {
      address?: string;
      amount?: number;
      expires_at?: string;
    };
  }>(
    'POST',
    '/offramp/initiate',
    {
      country: COUNTRY,
      currency: CURRENCY,
      asset,
      channel: CHANNEL,
      amount: params.amountUsdt,
      reference: params.reference,
      refund_address: params.refundAddress,
      beneficiary: {
        bank_code: params.bankCode,
        account_number: params.accountNumber,
        account_name: params.accountName,
      },
    },
    fetchImpl,
  );

  if (!data.deposit?.address) {
    throw new Error('Switch did not return a Celo USD₮ deposit address for bank cash-out.');
  }

  return {
    reference: data.reference ?? params.reference,
    depositAddress: data.deposit.address,
    depositAmountUsdt: data.deposit.amount ?? params.amountUsdt,
    destinationNgn: data.destination?.amount ?? null,
    rate: data.rate ?? null,
    expiresAt: data.deposit.expires_at ?? null,
    raw: data,
  };
}
