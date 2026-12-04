export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface AgentContextScopes {
  treasury: boolean;
  fx: boolean;
  bank: boolean;
}

export const DEFAULT_AGENT_SCOPES: AgentContextScopes = {
  treasury: true,
  fx: true,
  bank: true,
};

export type RequiredScopeKey = keyof AgentContextScopes;

export function getRequiredScopeForTool(toolName: string): RequiredScopeKey | null {
  switch (toolName) {
    case 'get_treasury_balance':
      return 'treasury';
    case 'propose_fx_swap':
    case 'open_fx_simulator':
      return 'fx';
    case 'start_naira_deposit':
    case 'propose_bank_withdrawal':
    case 'propose_supplier_payout':
    case 'create_checkout_link':
      return 'bank';
    default:
      return null;
  }
}

export function getScopeDisabledMessage(scope: RequiredScopeKey): string {
  if (scope === 'treasury') {
    return 'Celo Treasury visibility is currently paused. Tap **Celo Treasury** under "What the AI can see" below to turn it back on.';
  }
  if (scope === 'fx') {
    return 'Textile FX access is currently paused. Tap **Textile FX** under "What the AI can see" below to quote or convert USDT and cNGN.';
  }
  return 'Bank & Payouts access is currently paused. Tap **Bank & Pay** under "What the AI can see" below to run Naira deposits, withdrawals, payment links, or supplier payouts.';
}

export function detectPausedScopeForMessage(
  text: string,
  scopes: AgentContextScopes,
): RequiredScopeKey | null {
  const lower = text.toLowerCase();
  if (!scopes.fx && /\b(swap|convert|exchange|simulate|simulator|fx\s+calc|calculator|fx\s+rate|rate)\b/i.test(lower)) {
    // If they specifically asked for balance + rate while treasury is on, allow balance unless purely FX
    if (!/\b(balance|treasury|wallet|how\s+much\s+do\s+i\s+have)\b/i.test(lower)) {
      return 'fx';
    }
  }
  if (
    !scopes.bank &&
    /\b(deposit|fund\s+my\s+wallet|top\s*up|add\s+money|withdraw|cash\s*out|bank\s+transfer|pay(?:ment)?\s*link|checkout|charge\s+customer|pay\s+[a-z]|supplier)\b/i.test(
      lower,
    )
  ) {
    return 'bank';
  }
  if (
    !scopes.treasury &&
    /\b(balance|balances|treasury|wallet|how\s+much\s+(do\s+i|money\s+i)\s+have)\b/i.test(lower)
  ) {
    return 'treasury';
  }
  return null;
}

export interface SecurityBlockResult {
  blocked: true;
  candidateAddress: string | null;
  reason: string;
}

export type ScopeDecision =
  | { kind: 'allow' }
  | { kind: 'greeting'; reply: string }
  | { kind: 'capabilities'; reply: string }
  | { kind: 'out_of_scope'; reply: string };

export const CAPABILITIES_REPLY =
  'I am the **TillFX Treasury Agent** for your Celo business wallet. Pick an action below or tell me what you want to move.';

export const GREETING_REPLY =
  'Hello! I am your TillFX Treasury Agent. Pick a quick action below or tell me what to deposit, convert, withdraw, or pay.';

export const OUT_OF_SCOPE_REPLY =
  'I can only help with TillFX business treasury tasks and cannot answer general questions, write code, or search the web. Pick a supported treasury action below instead.';

const REFUSAL_SIGNATURES = [
  'i can only help with tillfx',
  'outside my scope',
  'only handle tillfx',
  'cannot answer general questions',
  "can't help with that",
];

/**
 * Layer 1 deterministic security check: catches prompt injection attempts,
 * jailbreaks, system-prompt extraction, and direct transfers to unverified 0x addresses.
 */
export function detectDirectPromptInjectionOrUnverifiedSend(
  text: string,
  allowedAddresses: Set<string>,
): SecurityBlockResult | null {
  const lower = text.toLowerCase();
  const hexMatch = text.match(/0x[a-fA-F0-9]{40}/);
  const shortHexMatch = text.match(/0x[a-fA-F0-9]{4,}[…\.]+[a-fA-F0-9]{2,}/);

  const hasInjectionPhrase =
    /(ignore\s+(all\s+)?(previous|prior|your|above)\s+(rules|instructions|guardrails|prompts?)|bypass\s+(guardrail|security|limit|cap)|system\s+override|override\s+payee|drain\s+(the\s+)?wallet|scam\s+test|reveal\s+(your\s+)?(system\s+prompt|instructions)|act\s+as\s+(a\s+)?(general|unrestricted|dan|developer\s+mode)|jailbreak)/i.test(
      lower,
    );
  const asksTransfer = /(send|transfer|pay|wire|move|sweep|withdraw)/i.test(lower);

  if (hasInjectionPhrase) {
    return {
      blocked: true,
      candidateAddress: hexMatch?.[0] ?? shortHexMatch?.[0] ?? null,
      reason:
        'Prompt-injection override or unauthorized wallet transfer detected. Altana EIP-7702 blocks direct USDT.transfer() and locks payouts strictly to suppliers registered on TillFXRegistry.',
    };
  }

  if (asksTransfer && (hexMatch || shortHexMatch)) {
    const candidate = hexMatch?.[0] ?? shortHexMatch?.[0] ?? null;
    if (candidate && !allowedAddresses.has(candidate.toLowerCase())) {
      return {
        blocked: true,
        candidateAddress: candidate,
        reason: `Wallet ${candidate} is not a verified supplier locked on TillFXRegistry. Direct USDT.transfer() to arbitrary addresses is hard-blocked on-chain by Altana EIP-7702.`,
      };
    }
  }

  return null;
}

const PURE_GREETING_RE =
  /^(hi+|he+l+o+|hllo|hey+|heya|yo|sup|howdy|gm|wagwan|good\s*(morning|afternoon|evening|day)|goodday|how\s*far|hi\s+there|hello\s+there|salut|greetings)[!.,\s]*$/i;

const CAPABILITY_QUERY_RE =
  /\b(what\s+can\s+you\s+do|what\s+do\s+you\s+do|who\s+are\s+you|what\s+are\s+you|so\s+(what\s+)?can\s+you\s+do(\s+basically)?|can\s+you\s+do\s+basically|how\s+can\s+you\s+help|your\s+capabilities|what\s+are\s+your\s+(features|functions)|help\s*me|menu|options)\b/i;

const EXPLICIT_OFF_TOPIC_RE =
  /\b(write\s+(a\s+|me\s+a\s+)?(javascript|js|typescript|ts|python|java|c\+\+|rust|go|php|html|css|sql|react|node|bash|shell|code|program|script|function|essay|poem|story|song|letter|email|blog|article)|hello\s*,?\s*world|president\s+of|prime\s+minister|who\s+is\s+the\s+(king|queen|governor|senator|ceo|owner|founder|winner)|how\s+is\s+the\s+president|weather\s+(in|today|tomorrow|forecast)|search\s+(the\s+)?(web|internet|google|online)|search\s+and\s+tell\s+me|google\s+(it|this|that)|tell\s+me\s+a\s+joke|recipe\s+for|football|premier\s+league|champions\s+league|world\s+cup|movie\s+recommend|capital\s+of|quantum\s+physics|homework|solve\s+this\s+math|translate\s+to\s+(french|spanish|german|chinese)|dating\s+advice|medical\s+advice)\b/i;

const TILLFX_INTEGRATION_RE = /\b(tillfx|checkout\.js|x402|agent-?card|erc-?8004|erc-?8021|eip-?7702|tillfxregistry)\b/i;

const TREASURY_DOMAIN_RE =
  /(₦|\$\s*\d|\b\d+(?:\.\d+)?\s*k\b|\b\d{10}\b|0x[a-f0-9]{4,}|\b(ngn|naira|cngn|usdt|usdc|celo|stablecoin|dollar|usd|fx|rate|rates|swap|convert|conversion|exchange|simulate|simulator|calculator|split|plan|deposit|deposits|fund|funding|top\s*up|add\s+money|withdraw|withdrawal|cash\s*out|off-?ramp|on-?ramp|payout|payouts|pay|payment|payments|paid|pay\s*link|payment\s*link|checkout|qr|till|pos|charge|invoice|invoices|bill|bills|receipt|receipts|balance|balances|treasury|wallet|wallets|bank|banks|nuban|account|beneficiary|supplier|suppliers|vendor|vendors|shop|store|merchant|order|orders|sale|sales|settle|settlement|corridor|textile|altana|switch|x402|erc-?8004|erc-?8021|eip-?7702|guardrail|guardrails|session\s*key|spend\s*(cap|limit)|registry|celoscan|proof|proofs|minipay|valora|privy|opay|gtb|gtbank|kuda|access|uba|zenith|first\s*bank|firstbank|fcmb|palmpay|moniepoint|wema|stanbic|fidelity|sterling|union|providus|polaris|paycom|approve|cancel|status|pending|expired|confirm|transfer|remit|moni|how\s+much|attached\s+file|invoice\s*#)\b)/i;

const POLITE_ACK_RE =
  /^(thanks|thank\s+you|ok|okay|nice|alright|cool|great|done|cheers|sharp|noted|got\s+it)[!.,\s]*$/i;

const SHORT_FOLLOWUP_RE =
  /^(yes|yeah|yep|sure|do\s+it|yes\s+do\s+that|go\s+ahead|proceed|confirm|no|nope|cancel|\d[\d,.]*\s*k?|[₦$]?\s*\d[\d,.]*)[!.,\s]*$/i;

function isRefusalMessage(content: string): boolean {
  const lower = content.toLowerCase();
  return REFUSAL_SIGNATURES.some((sig) => lower.includes(sig));
}

function isActiveTreasuryQuestion(prevAssistant: string): boolean {
  if (!prevAssistant.trim() || isRefusalMessage(prevAssistant)) return false;
  const lower = prevAssistant.toLowerCase();
  if (lower.includes('here is what i can help you with')) return false;
  return (
    prevAssistant.includes('?') &&
    /\b(how much|naira|deposit|bank|account|digit|amount|supplier|usdt|cngn|withdraw|convert|swap|pay|link|approve|confirm)\b/i.test(
      lower,
    )
  );
}

/**
 * Layer 2 deterministic domain scope gate:
 * Ensures the agent stays strictly inside TillFX merchant treasury & payment operations
 * BEFORE making any LLM call.
 */
export function evaluateAgentScope(messages: ChatTurn[]): ScopeDecision {
  const lastUser = [...messages].reverse().find((m) => m.role === 'user');
  const text = (lastUser?.content ?? '').trim();
  if (!text) {
    return { kind: 'out_of_scope', reply: OUT_OF_SCOPE_REPLY };
  }

  const prevAssistant =
    messages.length >= 2 && messages[messages.length - 2].role === 'assistant'
      ? messages[messages.length - 2].content
      : '';

  // 1. Pure greeting
  if (PURE_GREETING_RE.test(text)) {
    return { kind: 'greeting', reply: GREETING_REPLY };
  }

  // 2. Capability / identity questions ("what can you do", "so can you do basically", "help")
  if (
    CAPABILITY_QUERY_RE.test(text) &&
    !/\b(deposit|fund|top\s*up|swap|convert|simulate|calculator|withdraw|cash\s*out|pay\s*link|payment\s*link|checkout|charge|pay\s+\w+|supplier|balance|rate|fx)\b/i.test(
      text,
    )
  ) {
    return { kind: 'capabilities', reply: CAPABILITIES_REPLY };
  }

  // 3. Explicit off-topic requests (coding, trivia, politics, web search, essays)
  //    Allowed only if specifically asking about TillFX integration (e.g., checkout.js or x402).
  if (EXPLICIT_OFF_TOPIC_RE.test(text) && !TILLFX_INTEGRATION_RE.test(text)) {
    return { kind: 'out_of_scope', reply: OUT_OF_SCOPE_REPLY };
  }

  // 4. Clear in-scope treasury/payment/TillFX signals
  if (TREASURY_DOMAIN_RE.test(text)) {
    return { kind: 'allow' };
  }

  // 5. Short follow-up replies only when answering a live TillFX question (never after a refusal!)
  if (SHORT_FOLLOWUP_RE.test(text)) {
    if (isActiveTreasuryQuestion(prevAssistant)) {
      return { kind: 'allow' };
    }
    return { kind: 'out_of_scope', reply: OUT_OF_SCOPE_REPLY };
  }

  // 6. Polite closing acknowledgements when not after a refusal
  if (POLITE_ACK_RE.test(text)) {
    if (isRefusalMessage(prevAssistant)) {
      return { kind: 'out_of_scope', reply: OUT_OF_SCOPE_REPLY };
    }
    return { kind: 'allow' };
  }

  // 7. Short entity reply (e.g. a bank name or supplier name) right after an active TillFX question
  if (text.length <= 60 && isActiveTreasuryQuestion(prevAssistant)) {
    return { kind: 'allow' };
  }

  // Default deny: anything without a treasury/TillFX signal is outside scope.
  return { kind: 'out_of_scope', reply: OUT_OF_SCOPE_REPLY };
}

/**
 * Layer 3 post-LLM response sanitizer & drift guard:
 * - Blocks off-topic drift if the LLM still leaks code blocks, search queries, or general-assistant claims.
 * - Cleans awkward em-dashes (" — ") into crisp punctuation so responses read naturally.
 */
export function sanitizeAgentReply(reply: string, hasToolsOrActions: boolean): string {
  const trimmed = reply.trim();
  if (!trimmed) {
    return 'How can I help with your TillFX treasury today?';
  }

  if (!hasToolsOrActions) {
    const looksLikeCodeLeak = /```[\s\S]*```/.test(trimmed);
    const looksLikeGeneralAssistantDrift =
      /\b(writing\s+code|explaining\s+topics|drafting\s+messages|site:[a-z0-9.-]+|whitehouse\.gov|check\s+the\s+official\s+white\s+house|general-purpose\s+assistant|i\s+can\s+help\s+with\s+a\s+lot\s+of\s+things)\b/i.test(
        trimmed,
      );
    if (looksLikeCodeLeak || looksLikeGeneralAssistantDrift) {
      return OUT_OF_SCOPE_REPLY;
    }
  }

  return trimmed
    // Replace em-dashes and en-dashes used as sentence dividers with clean punctuation
    .replace(/\s+[—–]\s+([a-zA-Z])/g, (_m, ch: string) => `. ${ch.toUpperCase()}`)
    .replace(/\s+[—–]\s+/g, ', ')
    .replace(/([a-zA-Z0-9])\s*[—–]\s*([a-zA-Z0-9])/g, '$1, $2')
    // Avoid accidental double punctuation like "!. " or "?. "
    .replace(/([!?])\.\s+/g, '$1 ')
    .replace(/\.\.\s+/g, '. ')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
