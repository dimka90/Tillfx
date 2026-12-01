import { describe, expect, it, vi } from 'vitest';
import {
  initiateSwitchBankOfframp,
  initiateSwitchBankOnramp,
  listSwitchNigerianBanks,
  resolveSwitchBankAccount,
} from './switch';

function mockFetchJson(data: unknown) {
  return vi.fn(async () =>
    new Response(JSON.stringify({ success: true, message: 'ok', data }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  ) as unknown as typeof fetch;
}

describe('Switch celo:usdt client', () => {
  it('uses singular /institution and nested beneficiary for lookup & initiate', async () => {
    process.env.SWITCH_API_KEY = 'test-service-key';

    const banksFetch = mockFetchJson([{ code: '000013', name: 'Guaranty Trust Bank' }]);
    const banks = await listSwitchNigerianBanks(banksFetch);
    expect(banks).toHaveLength(1);
    expect((banksFetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0]).toContain(
      '/institution?country=NG&channel=BANK',
    );

    const lookupFetch = mockFetchJson({ account_name: 'ADA OKAFOR' });
    const resolved = await resolveSwitchBankAccount(
      { bankCode: '000013', accountNumber: '0123456789' },
      lookupFetch,
    );
    expect(resolved.accountName).toBe('ADA OKAFOR');
    const lookupBody = JSON.parse(
      ((lookupFetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1] as RequestInit)
        .body as string,
    );
    expect(lookupBody).toEqual({
      country: 'NG',
      beneficiary: { bank_code: '000013', account_number: '0123456789' },
    });

    const onrampFetch = mockFetchJson({
      reference: 'TFX-123',
      rate: 1455,
      source: { amount: 1500 },
      destination: { amount: 1.03 },
      deposit: {
        bank_name: 'Wema Bank',
        account_number: '9988776655',
        account_name: 'TillFX Merchant',
      },
    });
    const onramp = await initiateSwitchBankOnramp(
      {
        reference: 'TFX-123',
        amountNgn: 1500,
        walletAddress: '0xc2eC7f941DA344A70203Efd433185A92641E4C1d',
        holderName: 'Demo Roasters',
      },
      onrampFetch,
    );
    expect(onramp.accountNumber).toBe('9988776655');
    const onrampBody = JSON.parse(
      ((onrampFetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1] as RequestInit)
        .body as string,
    );
    expect(onrampBody.exact_output).toBe(false);
    expect(onrampBody.beneficiary).toEqual({
      holder_type: 'BUSINESS',
      holder_name: 'Demo Roasters',
      wallet_address: '0xc2eC7f941DA344A70203Efd433185A92641E4C1d',
    });

    const offrampFetch = mockFetchJson({
      reference: 'TFX-OUT-1',
      rate: 1440,
      destination: { amount: 7200 },
      deposit: {
        address: '0x1111111111111111111111111111111111111111',
        amount: 5,
      },
    });
    const offramp = await initiateSwitchBankOfframp(
      {
        reference: 'TFX-OUT-1',
        amountUsdt: 5,
        bankCode: '000013',
        accountNumber: '0123456789',
        accountName: 'ADA OKAFOR',
        refundAddress: '0xc2eC7f941DA344A70203Efd433185A92641E4C1d',
      },
      offrampFetch,
    );
    expect(offramp.depositAddress).toBe('0x1111111111111111111111111111111111111111');
    const offrampBody = JSON.parse(
      ((offrampFetch as unknown as ReturnType<typeof vi.fn>).mock.calls[0][1] as RequestInit)
        .body as string,
    );
    expect(offrampBody.beneficiary).toEqual({
      holder_type: 'INDIVIDUAL',
      holder_name: 'ADA OKAFOR',
      bank_code: '000013',
      account_number: '0123456789',
    });
  });
});
