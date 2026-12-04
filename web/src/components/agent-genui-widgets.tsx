'use client';

import { useState, type FormEvent } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Sparkles,
  X,
} from 'lucide-react';
import type { AgentActionPayload, GenUIWizardStep } from '@/app/api/agent/chat/route';

type WizardAction = Extract<AgentActionPayload, { type: 'genui_wizard' }>;
type SimulatorAction = Extract<AgentActionPayload, { type: 'genui_fx_simulator' }>;
type MenuAction = Extract<AgentActionPayload, { type: 'genui_action_menu' }>;

export function GenUIActionMenuCard({
  action,
  disabled,
  onSelectPrompt,
}: {
  action: MenuAction;
  disabled?: boolean;
  onSelectPrompt: (prompt: string) => void;
}) {
  const [pickedIndex, setPickedIndex] = useState<number | null>(null);

  return (
    <div className="mt-3 w-full max-w-[540px] overflow-hidden rounded-[22px] border border-[#e7ebea] bg-white p-5 shadow-[0_2px_18px_rgba(17,21,20,0.04)]">
      <h3 className="font-display px-2 pb-3 text-[16.5px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
        {action.heading}
      </h3>
      <div className="divide-y divide-[#f1f3f2]">
        {action.items.map((item, idx) => {
          const picked = pickedIndex === idx;
          return (
            <button
              key={item.label}
              type="button"
              disabled={disabled || pickedIndex !== null}
              onClick={() => {
                setPickedIndex(idx);
                onSelectPrompt(item.prompt);
              }}
              className={`group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-2.5 py-3 text-left transition-colors ${
                picked
                  ? 'bg-[#eef8f3]'
                  : 'hover:bg-[#f5f7f6] disabled:cursor-default disabled:opacity-60'
              }`}
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <span
                  className={`grid h-6 w-6 shrink-0 place-items-center rounded-md font-mono text-[12px] font-medium ${
                    picked
                      ? 'bg-[var(--brand)] text-white'
                      : 'bg-[#f2f4f3] text-[#5c6663] group-hover:bg-white'
                  }`}
                >
                  {picked ? <Check className="h-3.5 w-3.5" strokeWidth={2.6} /> : idx + 1}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-[14.5px] font-medium tracking-[-0.01em] text-[var(--ink)]">
                    {item.label}
                  </p>
                  <p className="mt-0.5 truncate text-[12.5px] font-normal text-[#6d7774]">
                    {item.hint}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-[#9aa3a0] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--ink)]" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function GenUIWizardCard({
  action,
  disabled,
  onComplete,
}: {
  action: WizardAction;
  disabled?: boolean;
  onComplete: (prompt: string) => void;
}) {
  const [stepIdx, setStepIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [currencyByStep, setCurrencyByStep] = useState<Record<string, 'NGN' | 'USD'>>({});
  const [customInput, setCustomInput] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [accountInput, setAccountInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<'active' | 'submitted' | 'dismissed'>('active');
  const [summaryLabel, setSummaryLabel] = useState<string | null>(null);

  const steps = action.steps;
  const currentStep: GenUIWizardStep | undefined = steps[stepIdx];
  const rate = action.liveRate && action.liveRate > 0 ? action.liveRate : 1450;

  function buildPromptFromAnswers(finalAnswers: Record<string, string>, finalCurrencies: Record<string, 'NGN' | 'USD'>): {
    prompt: string;
    summary: string;
  } {
    if (action.wizardId === 'deposit') {
      const rawAmt = Number(finalAnswers.amount ?? '15000');
      const cur = finalCurrencies.amount ?? 'NGN';
      const ngnAmt =
        cur === 'USD' ? Math.max(1000, Math.round(rawAmt * rate)) : Math.max(1000, Math.round(rawAmt));
      const toCngn = finalAnswers.destination === 'cngn';
      const formattedNgn = `₦${ngnAmt.toLocaleString('en-NG')}`;
      return {
        prompt: toCngn
          ? `Deposit ${formattedNgn} into my wallet and convert to cNGN`
          : `Deposit ${formattedNgn} into my wallet`,
        summary: toCngn ? `Deposit ${formattedNgn} → cNGN` : `Deposit ${formattedNgn} → USDT`,
      };
    }

    if (action.wizardId === 'withdraw') {
      const bank = finalAnswers.bank || 'OPay';
      const account = finalAnswers.accountNumber || '';
      const rawAmt = Number(finalAnswers.amount ?? '10');
      const cur = finalCurrencies.amount ?? 'USD';
      const amountLabel =
        cur === 'NGN' ? `₦${Math.round(rawAmt).toLocaleString('en-NG')}` : `$${rawAmt}`;
      return {
        prompt: `Withdraw ${amountLabel} to ${bank} ${account}`,
        summary: `Withdraw ${amountLabel} → ${bank} ${account}`,
      };
    }

    // checkout
    const rawAmt = Number(finalAnswers.amount ?? '5000');
    const cur = finalCurrencies.amount ?? 'NGN';
    const ngnAmt =
      cur === 'USD' ? Math.max(100, Math.round(rawAmt * rate)) : Math.max(100, Math.round(rawAmt));
    const description = finalAnswers.description || 'Customer checkout';
    const formattedNgn = `₦${ngnAmt.toLocaleString('en-NG')}`;
    return {
      prompt: `Create a ${formattedNgn} payment link for ${description}`,
      summary: `Pay link · ${formattedNgn} (${description})`,
    };
  }

  function advanceWith(stepId: string, value: string, currency?: 'NGN' | 'USD') {
    const nextAnswers = { ...answers, [stepId]: value };
    const nextCurrencies = currency
      ? { ...currencyByStep, [stepId]: currency }
      : currencyByStep;
    setAnswers(nextAnswers);
    setCurrencyByStep(nextCurrencies);
    setError(null);
    setCustomInput('');

    if (stepIdx + 1 < steps.length) {
      const upcoming = steps[stepIdx + 1];
      setStepIdx(stepIdx + 1);
      if (upcoming.kind === 'amount') {
        setAmountInput(nextAnswers[upcoming.id] ?? '');
      } else if (upcoming.kind === 'account_number') {
        setAccountInput(nextAnswers[upcoming.id] ?? '');
      }
      return;
    }

    const built = buildPromptFromAnswers(nextAnswers, nextCurrencies);
    setSummaryLabel(built.summary);
    setStatus('submitted');
    onComplete(built.prompt);
  }

  function goToStep(targetIdx: number) {
    if (targetIdx < 0 || targetIdx >= steps.length) return;
    setError(null);
    setStepIdx(targetIdx);
    const target = steps[targetIdx];
    if (target.kind === 'amount') {
      setAmountInput(answers[target.id] ?? '');
    } else if (target.kind === 'account_number') {
      setAccountInput(answers[target.id] ?? '');
    }
  }

  if (status === 'dismissed') {
    return (
      <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full border border-[#e6eae8] bg-white px-3.5 py-1.5 text-xs text-[#6d7774]">
        Dismissed {action.title.toLowerCase()}.
      </div>
    );
  }

  if (status === 'submitted') {
    return (
      <div className="mt-2.5 inline-flex items-center gap-2 rounded-full border border-[#cde6db] bg-[#eef8f3] px-3.5 py-1.5 text-xs font-medium text-[var(--brand)]">
        <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
        <span>{summaryLabel ?? 'Submitted'}</span>
      </div>
    );
  }

  if (!currentStep) return null;
  const step = currentStep;

  const canGoForward = Boolean(answers[step.id]) && stepIdx + 1 < steps.length;
  const activeCurrency: 'NGN' | 'USD' =
    step.kind === 'amount'
      ? (currencyByStep[step.id] ?? step.defaultCurrency)
      : 'NGN';

  function handleAmountSubmit(e: FormEvent) {
    e.preventDefault();
    if (step.kind !== 'amount') return;
    const numeric = Number(amountInput.replace(/,/g, '').trim());
    const minVal =
      activeCurrency === 'USD'
        ? (step.minUsd ?? 1)
        : (step.minNgn ?? 100);
    if (!Number.isFinite(numeric) || numeric < minVal) {
      setError(
        activeCurrency === 'USD'
          ? `Enter at least $${minVal} USD.`
          : `Enter at least ₦${minVal.toLocaleString('en-NG')}.`,
      );
      return;
    }
    advanceWith(step.id, String(numeric), activeCurrency);
  }

  function handleAccountSubmit(e: FormEvent) {
    e.preventDefault();
    if (step.kind !== 'account_number') return;
    const digits = accountInput.replace(/\D/g, '');
    if (digits.length !== 10) {
      setError('Nigerian NUBAN account numbers must be exactly 10 digits.');
      return;
    }
    advanceWith(step.id, digits);
  }

  function handleCustomChoiceSubmit(e: FormEvent) {
    e.preventDefault();
    if (step.kind !== 'choice') return;
    const clean = customInput.trim();
    if (!clean) return;
    advanceWith(step.id, clean);
  }

  const parsedNum = Number(amountInput.replace(/,/g, '').trim());
  const hasValidNum = Number.isFinite(parsedNum) && parsedNum > 0;

  return (
    <div className="mt-3 w-full max-w-[540px] overflow-hidden rounded-[22px] border border-[#e7ebea] bg-white p-5 shadow-[0_2px_18px_rgba(17,21,20,0.04)]">
      {/* Stepper Header */}
      <div className="flex items-center justify-between gap-2 pb-3">
        <div className="flex items-center gap-1.5 text-xs font-medium text-[#6d7774]">
          <button
            type="button"
            disabled={stepIdx === 0}
            onClick={() => goToStep(stepIdx - 1)}
            aria-label="Previous step"
            className="grid h-6 w-6 cursor-pointer place-items-center rounded-md text-[#6d7774] transition-colors hover:bg-[#f2f4f3] hover:text-[var(--ink)] disabled:cursor-default disabled:opacity-35"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>
          <span className="tnum text-[12.5px] font-medium text-[#5c6663]">
            Step {stepIdx + 1} of {steps.length}
          </span>
          <button
            type="button"
            disabled={!canGoForward}
            onClick={() => goToStep(stepIdx + 1)}
            aria-label="Next step"
            className="grid h-6 w-6 cursor-pointer place-items-center rounded-md text-[#6d7774] transition-colors hover:bg-[#f2f4f3] hover:text-[var(--ink)] disabled:cursor-default disabled:opacity-35"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setStatus('dismissed')}
          aria-label="Close guided form"
          className="grid h-6 w-6 cursor-pointer place-items-center rounded-md text-[#8a9490] transition-colors hover:bg-[#f2f4f3] hover:text-[var(--ink)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Question */}
      <h3 className="font-display text-[17px] font-semibold tracking-[-0.02em] text-[var(--ink)]">
        {currentStep.question}
      </h3>

      {/* Step Body: Choice */}
      {currentStep.kind === 'choice' && (
        <div className="mt-3.5">
          <div className="divide-y divide-[#f1f3f2]">
            {currentStep.options.map((opt, idx) => {
              const selected = answers[currentStep.id] === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  disabled={disabled}
                  onClick={() => advanceWith(currentStep.id, opt.value)}
                  className={`group flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-2.5 py-3 text-left transition-colors ${
                    selected ? 'bg-[#eef8f3]' : 'hover:bg-[#f5f7f6]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span
                      className={`grid h-6 w-6 shrink-0 place-items-center rounded-md font-mono text-[12px] font-medium ${
                        selected
                          ? 'bg-[var(--brand)] text-white'
                          : 'bg-[#f2f4f3] text-[#5c6663] group-hover:bg-white'
                      }`}
                    >
                      {selected ? <Check className="h-3.5 w-3.5" strokeWidth={2.6} /> : idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[14.5px] font-medium tracking-[-0.01em] text-[var(--ink)]">
                        {opt.label}
                      </p>
                      {opt.hint && (
                        <p className="mt-0.5 text-[12.5px] font-normal text-[#6d7774]">
                          {opt.hint}
                        </p>
                      )}
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-[#9aa3a0] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--ink)]" />
                </button>
              );
            })}
          </div>

          {currentStep.allowCustom && (
            <form onSubmit={handleCustomChoiceSubmit} className="mt-3">
              <div className="flex items-center gap-2 rounded-xl border border-[#e3e7e5] bg-[#fafbfa] px-3 py-2 focus-within:border-[var(--brand)] focus-within:bg-white focus-within:ring-2 focus-within:ring-[var(--brand)]/15">
                <Pencil className="h-3.5 w-3.5 shrink-0 text-[#8a9490]" />
                <input
                  type="text"
                  value={customInput}
                  onChange={(e) => setCustomInput(e.target.value)}
                  placeholder={currentStep.customPlaceholder ?? 'Or type your own'}
                  className="min-w-0 flex-1 bg-transparent text-[13.5px] text-[var(--ink)] placeholder:text-[#8f9995] outline-none"
                />
                {customInput.trim() && (
                  <button
                    type="submit"
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full bg-[var(--brand)] px-3 py-1 text-[12px] font-semibold text-white hover:bg-[#0e6b4f]"
                  >
                    Next <ArrowRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      )}

      {/* Step Body: Amount with ₦ / $ Toggle */}
      {currentStep.kind === 'amount' && (
        <form onSubmit={handleAmountSubmit} className="mt-4">
          <div className="flex items-center gap-2.5 rounded-2xl border border-[#cde6db] bg-white px-2.5 py-2 transition-all focus-within:border-[var(--brand)] focus-within:ring-2 focus-within:ring-[var(--brand)]/15">
            {currentStep.allowCurrencyToggle ? (
              <div className="flex shrink-0 items-center rounded-full bg-[#f2f4f3] p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setCurrencyByStep((prev) => ({ ...prev, [currentStep.id]: 'NGN' }));
                    setError(null);
                  }}
                  className={`grid h-7 w-7 cursor-pointer place-items-center rounded-full text-[13px] font-bold transition-colors ${
                    activeCurrency === 'NGN'
                      ? 'bg-[var(--brand)] text-white shadow-2xs'
                      : 'text-[#6d7774] hover:text-[var(--ink)]'
                  }`}
                >
                  ₦
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCurrencyByStep((prev) => ({ ...prev, [currentStep.id]: 'USD' }));
                    setError(null);
                  }}
                  className={`grid h-7 w-7 cursor-pointer place-items-center rounded-full text-[13px] font-bold transition-colors ${
                    activeCurrency === 'USD'
                      ? 'bg-[var(--brand)] text-white shadow-2xs'
                      : 'text-[#6d7774] hover:text-[var(--ink)]'
                  }`}
                >
                  $
                </button>
              </div>
            ) : (
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--brand)] text-[13px] font-bold text-white">
                {activeCurrency === 'USD' ? '$' : '₦'}
              </span>
            )}

            <input
              type="text"
              inputMode="decimal"
              value={amountInput}
              onChange={(e) => {
                setAmountInput(e.target.value.replace(/[^0-9.,]/g, ''));
                setError(null);
              }}
              placeholder={activeCurrency === 'USD' ? '10' : '15,000'}
              className="tnum min-w-0 flex-1 bg-transparent text-[19px] font-semibold text-[var(--ink)] placeholder:text-[#b2bbb7] outline-none"
              autoFocus
            />
          </div>

          {/* Quick preset pills */}
          {currentStep.presets && currentStep.presets.length > 0 && (
            <div className="mt-2.5 flex flex-wrap gap-1.5">
              {(activeCurrency === currentStep.defaultCurrency
                ? currentStep.presets
                : activeCurrency === 'USD'
                  ? [5, 10, 25, 50]
                  : [5000, 15000, 50000, 100000]
              ).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setAmountInput(String(preset));
                    setError(null);
                  }}
                  className="tnum cursor-pointer rounded-full border border-[#e6eae8] bg-[#f8faf9] px-3 py-1 font-mono text-[11.5px] font-medium text-[#525c59] transition-colors hover:border-[var(--brand)] hover:text-[var(--ink)]"
                >
                  {activeCurrency === 'USD'
                    ? `$${preset}`
                    : `₦${preset.toLocaleString('en-NG')}`}
                </button>
              ))}
            </div>
          )}

          {error && <p className="mt-2 text-xs text-[var(--danger)]">{error}</p>}

          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="tnum text-[11.5px] text-[#6d7774]">
              {hasValidNum
                ? activeCurrency === 'NGN'
                  ? `≈ $${(parsedNum / rate).toFixed(2)} USDT at ₦${Math.round(rate).toLocaleString('en-NG')}/$1`
                  : `≈ ₦${Math.round(parsedNum * rate).toLocaleString('en-NG')} at live Textile FX`
                : activeCurrency === 'NGN'
                  ? 'In naira. Tap $ to use dollars.'
                  : 'In dollars. Tap ₦ to use naira.'}
            </p>
            <button
              type="submit"
              disabled={disabled || !amountInput.trim()}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--brand)] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#0e6b4f] disabled:cursor-not-allowed disabled:opacity-55"
            >
              Continue <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      )}

      {/* Step Body: 10-digit NUBAN account number */}
      {currentStep.kind === 'account_number' && (
        <form onSubmit={handleAccountSubmit} className="mt-4">
          <div className="flex items-center justify-between gap-2 rounded-2xl border border-[#cde6db] bg-white px-3.5 py-2.5 focus-within:border-[var(--brand)] focus-within:ring-2 focus-within:ring-[var(--brand)]/15">
            <input
              type="text"
              inputMode="numeric"
              maxLength={10}
              value={accountInput}
              onChange={(e) => {
                setAccountInput(e.target.value.replace(/\D/g, '').slice(0, 10));
                setError(null);
              }}
              placeholder={currentStep.placeholder ?? '9034234108'}
              className="tnum min-w-0 flex-1 bg-transparent font-mono text-[18px] font-semibold tracking-wider text-[var(--ink)] placeholder:text-[#b2bbb7] outline-none"
              autoFocus
            />
            <span
              className={`tnum shrink-0 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold ${
                accountInput.length === 10
                  ? 'bg-[#e7f5ee] text-[var(--brand)]'
                  : 'bg-[#f2f4f3] text-[#6d7774]'
              }`}
            >
              {accountInput.length}/10
            </span>
          </div>

          {error && <p className="mt-2 text-xs text-[var(--danger)]">{error}</p>}

          <div className="mt-4 flex items-center justify-between gap-3">
            <p className="text-[11.5px] text-[#6d7774]">
              Verified via Switch Confirmation of Payee.
            </p>
            <button
              type="submit"
              disabled={disabled || accountInput.length !== 10}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[var(--brand)] px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-[#0e6b4f] disabled:cursor-not-allowed disabled:opacity-55"
            >
              Continue <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export function GenUIFxSimulatorCard({
  action,
  disabled,
  onTriggerQuote,
}: {
  action: SimulatorAction;
  disabled?: boolean;
  onTriggerQuote: (prompt: string) => void;
}) {
  const [direction, setDirection] = useState<'usdt_to_cngn' | 'cngn_to_usdt'>(action.direction);
  const [sellAmount, setSellAmount] = useState<number>(() =>
    action.direction === 'usdt_to_cngn'
      ? Math.max(1, Math.min(250, Math.round(action.initialAmount)))
      : Math.max(1500, Math.min(250000, Math.round(action.initialAmount / 500) * 500)),
  );
  const [quoted, setQuoted] = useState(false);

  const rate = action.ngnPerUsdt > 0 ? action.ngnPerUsdt : 1450;
  const isUsdtToCngn = direction === 'usdt_to_cngn';

  const minVal = isUsdtToCngn ? 1 : 1500;
  const maxVal = isUsdtToCngn ? 250 : 250000;
  const stepVal = isUsdtToCngn ? 1 : 500;

  const estimatedOut = isUsdtToCngn ? sellAmount * rate : sellAmount / rate;
  const availableBal = isUsdtToCngn ? action.usdtBalance : action.cngnBalance;
  const hasEnough = availableBal >= sellAmount;
  const sliderPct = Math.max(
    0,
    Math.min(100, ((sellAmount - minVal) / (maxVal - minVal)) * 100),
  );

  // 4 progressive conversion tiers (clicking any bar snaps the slider cleanly!)
  const tiers = isUsdtToCngn
    ? [
        { label: '$5', value: 5, heightPct: 28 },
        { label: '$25', value: 25, heightPct: 48 },
        { label: '$100', value: 100, heightPct: 72 },
        { label: '$250', value: 250, heightPct: 100 },
      ]
    : [
        { label: '₦5k', value: 5000, heightPct: 28 },
        { label: '₦25k', value: 25000, heightPct: 48 },
        { label: '₦100k', value: 100000, heightPct: 72 },
        { label: '₦250k', value: 250000, heightPct: 100 },
      ];

  const activeTierIdx = tiers.reduce((bestIdx, tier, idx) => {
    const bestDist = Math.abs(tiers[bestIdx].value - sellAmount);
    const curDist = Math.abs(tier.value - sellAmount);
    return curDist < bestDist ? idx : bestIdx;
  }, 0);

  function switchDirection(nextDir: 'usdt_to_cngn' | 'cngn_to_usdt') {
    if (nextDir === direction) return;
    setDirection(nextDir);
    setQuoted(false);
    setSellAmount(nextDir === 'usdt_to_cngn' ? 10 : 15000);
  }

  return (
    <div className="mt-3 w-full max-w-[540px] overflow-hidden rounded-[22px] border border-[#e7ebea] bg-white p-5 shadow-[0_2px_18px_rgba(17,21,20,0.04)]">
      {/* Header + Direction Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-medium text-[#6d7774]">
          <Sparkles className="h-3.5 w-3.5 text-[var(--brand)]" />
          <span>Textile FX corridor</span>
        </div>

        <div className="inline-flex rounded-full bg-[#f2f4f3] p-0.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => switchDirection('usdt_to_cngn')}
            className={`cursor-pointer rounded-full px-2.5 py-1 transition-colors ${
              isUsdtToCngn
                ? 'bg-[var(--brand)] text-white shadow-2xs'
                : 'text-[#6d7774] hover:text-[var(--ink)]'
            }`}
          >
            USDT → cNGN
          </button>
          <button
            type="button"
            onClick={() => switchDirection('cngn_to_usdt')}
            className={`cursor-pointer rounded-full px-2.5 py-1 transition-colors ${
              !isUsdtToCngn
                ? 'bg-[var(--brand)] text-white shadow-2xs'
                : 'text-[#6d7774] hover:text-[var(--ink)]'
            }`}
          >
            cNGN → USDT
          </button>
        </div>
      </div>

      {/* Big Readout Row */}
      <div className="mt-4 flex items-end justify-between gap-3">
        <div>
          <p className="text-[11.5px] text-[#6d7774]">
            {isUsdtToCngn
              ? `Selling $${sellAmount.toLocaleString('en-US')} USDT`
              : `Selling ₦${sellAmount.toLocaleString('en-NG')} cNGN`}
          </p>
          <p className="tnum mt-0.5 font-display text-[28px] font-bold leading-tight tracking-[-0.03em] text-[var(--ink)]">
            {isUsdtToCngn
              ? `₦${Math.round(estimatedOut).toLocaleString('en-NG')}`
              : `$${estimatedOut.toFixed(2)}`}
          </p>
          <p className="text-[11.5px] text-[#6d7774]">
            {isUsdtToCngn ? 'estimated cNGN received' : 'estimated USDT received'}
          </p>
        </div>

        <div className="text-right">
          <p className="text-[11px] text-[#6d7774]">Live rate</p>
          <p className="tnum font-mono text-[13px] font-semibold text-[var(--ink)]">
            ₦{rate.toFixed(2)} / $1
          </p>
          <p className="tnum mt-0.5 text-[11px] text-[#6d7774]">
            Wallet:{' '}
            <span className="font-mono font-medium text-[var(--ink)]">
              {isUsdtToCngn
                ? `$${action.usdtBalance.toFixed(2)}`
                : `₦${Math.round(action.cngnBalance).toLocaleString('en-NG')}`}
            </span>
          </p>
        </div>
      </div>

      {/* Smooth Emerald Range Slider */}
      <div className="mt-4">
        <div className="relative flex h-6 items-center">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#e6eae8]">
            <div
              className="h-full rounded-full bg-[var(--brand)] transition-all duration-100"
              style={{ width: `${sliderPct}%` }}
            />
          </div>
          <input
            type="range"
            min={minVal}
            max={maxVal}
            step={stepVal}
            value={sellAmount}
            aria-label="Conversion amount slider"
            onChange={(e) => {
              setSellAmount(Number(e.target.value));
              setQuoted(false);
            }}
            className="absolute inset-0 h-full w-full cursor-pointer appearance-none bg-transparent [&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-[var(--brand)] [&::-moz-range-thumb]:shadow-sm [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:bg-[var(--brand)] [&::-webkit-slider-thumb]:shadow-sm"
          />
        </div>
      </div>

      {/* 4-Bar Interactive Emerald Tier Visualizer */}
      <div className="mt-4 grid h-[104px] grid-cols-4 items-end gap-2.5 pt-2">
        {tiers.map((tier, idx) => {
          const isActive = idx === activeTierIdx;
          const outVal = isUsdtToCngn ? tier.value * rate : tier.value / rate;
          return (
            <button
              key={tier.label}
              type="button"
              onClick={() => {
                setSellAmount(tier.value);
                setQuoted(false);
              }}
              className="group flex h-full cursor-pointer flex-col items-center justify-end gap-1.5"
            >
              <div className="flex w-full flex-1 items-end">
                <div
                  style={{ height: `${tier.heightPct}%` }}
                  className={`flex w-full items-start justify-center rounded-t-xl pt-1.5 transition-all duration-200 ${
                    isActive
                      ? 'bg-[var(--brand)] text-white shadow-[0_4px_14px_rgba(18,128,95,0.25)]'
                      : 'bg-[#d8eee5] text-[#1f624c] group-hover:bg-[#bfe3d5]'
                  }`}
                >
                  <span className="tnum hidden font-mono text-[10px] font-semibold sm:inline">
                    {isUsdtToCngn
                      ? `₦${Math.round(outVal / 1000)}k`
                      : `$${Math.round(outVal)}`}
                  </span>
                </div>
              </div>
              <span
                className={`tnum font-mono text-[11px] font-semibold ${
                  isActive ? 'text-[var(--ink)]' : 'text-[#737e7a]'
                }`}
              >
                {tier.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Action Footer */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#f0f2f1] pt-3.5">
        <button
          type="button"
          disabled={disabled || quoted}
          onClick={() => {
            setQuoted(true);
            const prompt = isUsdtToCngn
              ? `Convert $${sellAmount} USDT to cNGN`
              : `Convert ₦${sellAmount.toLocaleString('en-NG')} cNGN to USDT`;
            onTriggerQuote(prompt);
          }}
          className="flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[var(--ink)] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#232a27] disabled:cursor-not-allowed disabled:opacity-60"
        >
          <ArrowLeftRight className="h-3.5 w-3.5" />
          {quoted
            ? 'Quote requested'
            : isUsdtToCngn
              ? `Get live quote for $${sellAmount} USDT`
              : `Get live quote for ₦${sellAmount.toLocaleString('en-NG')} cNGN`}
        </button>

        {!hasEnough && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => onTriggerQuote('Help me deposit Naira')}
            className="cursor-pointer rounded-xl border border-[#e2e7e4] bg-white px-3.5 py-2.5 text-xs font-semibold text-[var(--ink)] transition-colors hover:border-[var(--ink)]"
          >
            Deposit first
          </button>
        )}
      </div>
    </div>
  );
}
