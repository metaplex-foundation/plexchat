// ============================================================================
// PlexChat WebSocket Protocol Types
// ============================================================================
//
// The wire contract between a PlexChat agent server (Node) and its chat UI
// (browser). These types are the single source of truth — both sides depend
// on this package so a protocol change can't drift between them.
//
// Discriminated unions on `type` let consumers narrow with a single switch.

// --- Shared scalars ---

export type SiwsNetwork = 'solana-mainnet' | 'solana-devnet';
export type AuthMode = 'owner' | 'allowlist' | 'open';

// --- Client -> Server Messages ---

export interface ClientAuthResponse {
  type: 'auth_response';
  publicKey: string;
  signature: string; // base58 of the raw 64-byte Ed25519 signature
  message: string; // exact canonical SIWS message that was signed
}

export interface ClientChatMessage {
  type: 'message';
  content: string;
  sender_name?: string;
}

export interface ClientTransactionResult {
  type: 'tx_result';
  correlationId: string;
  signature: string;
}

export interface ClientTransactionError {
  type: 'tx_error';
  correlationId: string;
  reason: string;
}

// --- Owner-only allowlist admin ---
//
// Operators running an agent in `allowlist` auth mode otherwise have to
// hand-edit `wallets.allowlist.json` to grant access. These messages let
// the on-chain owner manage the list from the chat UI. All three are gated
// server-side by `isOwnerVerified` — non-owner clients receive an
// `allowlist_error: not_authorized` reply instead of a state update.

/** Request a snapshot of the current allowlist (file ∪ env, deduped). */
export interface ClientAllowlistList {
  type: 'allowlist_list';
}

/** Add a base58 pubkey to the allowlist file. Idempotent. */
export interface ClientAllowlistAdd {
  type: 'allowlist_add';
  pubkey: string;
}

/** Remove a base58 pubkey from the allowlist file. Idempotent. */
export interface ClientAllowlistRemove {
  type: 'allowlist_remove';
  pubkey: string;
}

export type ClientMessage =
  | ClientAuthResponse
  | ClientChatMessage
  | ClientTransactionResult
  | ClientTransactionError
  | ClientAllowlistList
  | ClientAllowlistAdd
  | ClientAllowlistRemove;

// --- Server -> Client Messages ---

export interface ServerConnected {
  type: 'connected';
  jid: string;
}

export interface ServerChatMessage {
  type: 'message';
  content: string;
  sender: string;
}

export interface ServerTyping {
  type: 'typing';
  isTyping: boolean;
}

export interface ServerTransaction {
  type: 'transaction';
  transaction: string; // base64-encoded serialized Solana transaction
  correlationId: string; // server-assigned, echoed in tx_result/tx_error
  message?: string;
  index?: number;
  total?: number;
  feeSol?: number; // pre-computed fee included in this tx (public mode)
}

export interface ServerAuthChallenge {
  type: 'auth_challenge';
  nonce: string;
  issuedAt: string;
  expiresAt: string;
  agentName: string;
  agentAsset: string | null;
  network: SiwsNetwork;
  authMode: AuthMode;
}

export interface ServerAuthenticated {
  type: 'authenticated';
  walletAddress: string;
  isOwner: boolean;
  sessionId: string;
}

export type ServerAuthErrorCode =
  | 'nonce_expired'
  | 'nonce_invalid'
  | 'message_mismatch'
  | 'signature_invalid'
  | 'not_authorized'
  | 'auth_timeout'
  // Client-synthesized: the wallet refused to sign or the adapter rejected.
  | 'user_rejected'
  // Client-synthesized: connected wallet doesn't expose signMessage.
  | 'wallet_unsupported'
  // Catch-all for server-side closes that didn't include an auth_error frame.
  | 'unauthorized';

export interface ServerAuthError {
  type: 'auth_error';
  code: ServerAuthErrorCode;
  message: string;
}

/**
 * Coded reasons for the generic `error` frame. Extending this union is a
 * minor version bump; renaming or removing a code is a major bump.
 */
export type ServerErrorCode =
  // --- Wire/framing failures ---
  | 'INVALID_JSON'
  | 'INVALID_SHAPE'
  | 'UNKNOWN_TYPE'
  | 'INVALID_MODE'
  // --- Transaction correlation failures ---
  | 'MISSING_CORRELATION'
  | 'UNKNOWN_CORRELATION'
  | 'INVALID_SIGNATURE'
  | 'BAD_SIGNATURE'
  | 'SIGNATURE_REQUIRED'
  // --- Auth/ownership failures (generic frame, not auth_error) ---
  | 'NO_CHALLENGE'
  | 'NO_OWNER'
  | 'NOT_OWNER'
  | 'INVALID_ADDRESS'
  // --- Runtime/budget failures ---
  | 'RATE_LIMIT'
  | 'BUDGET_EXCEEDED'
  | 'CHARACTER_LOAD_FAILED';

export interface ServerError {
  type: 'error';
  error: string;
  code?: ServerErrorCode;
}

/**
 * Snapshot of the current allowlist (file ∪ env, deduped). Sent in response
 * to `allowlist_list` and after successful add/remove. Echoed `filePath`
 * lets the UI show which file the operator should hand-edit if they prefer
 * to bypass the admin (defaults to `wallets.allowlist.json`).
 */
export interface ServerAllowlistState {
  type: 'allowlist_state';
  /** File-managed wallets (the editable portion). May include the owner — owner is also always implicitly allowed. */
  wallets: string[];
  /** Absolute path to the JSON file the server is mutating. */
  filePath: string;
  /** Wallets supplied via the WALLET_ALLOWLIST env var — read-only from the UI. */
  envWallets: string[];
}

export type ServerAllowlistErrorCode =
  | 'not_authorized'
  | 'bad_pubkey'
  | 'wrong_auth_mode'
  | 'file_write_failed'
  | 'env_only'
  | 'internal'
  // Client-synthesized only — the hook surfaces this when an add/remove is
  // attempted while the socket is closed or the session isn't authenticated,
  // so the action fails fast instead of silently queuing. The server never
  // emits this code.
  | 'not_connected';

/**
 * Targeted error for the allowlist admin protocol. Distinct from the
 * generic `error` shape so the UI can surface it next to the admin panel
 * rather than as a chat-level error.
 */
export interface ServerAllowlistError {
  type: 'allowlist_error';
  /**
   * Coded reason. Only `not_authorized` and `bad_pubkey` are user-visible
   * recovery cases; the others map to "something is broken on the server".
   */
  code: ServerAllowlistErrorCode;
  message: string;
}

// --- Debug Events (Server -> Client) ---

/**
 * Reason a generation step or whole generation stopped. Covers the native
 * Vercel AI SDK finish reasons plus the server-synthesized terminal states
 * (`budget_exceeded`, `aborted`) that PlexChat agents emit on their own.
 */
export type DebugFinishReason =
  | 'stop'
  | 'length'
  | 'content-filter'
  | 'tool-calls'
  | 'error'
  | 'other'
  | 'unknown'
  | 'aborted'
  | 'budget_exceeded';

export interface DebugStepStart {
  type: 'debug:step_start';
  step: number;
  stepType: 'initial' | 'tool-result' | 'continue';
}

export interface DebugToolCall {
  type: 'debug:tool_call';
  step: number;
  toolCallId: string;
  toolName: string;
  args: Record<string, unknown>;
}

export interface DebugToolResult {
  type: 'debug:tool_result';
  step: number;
  toolCallId: string;
  toolName: string;
  result: unknown;
  isError: boolean;
  durationMs: number;
}

export interface DebugTextDelta {
  type: 'debug:text_delta';
  step: number;
  delta: string;
}

export interface DebugStepComplete {
  type: 'debug:step_complete';
  step: number;
  finishReason: DebugFinishReason;
  usage: {
    inputTokens: number;
    outputTokens: number;
    reasoningTokens?: number;
    cachedInputTokens?: number;
  };
  durationMs: number;
}

export interface DebugGenerationComplete {
  type: 'debug:generation_complete';
  totalSteps: number;
  totalUsage: {
    inputTokens: number;
    outputTokens: number;
    reasoningTokens?: number;
    cachedInputTokens?: number;
  };
  totalDurationMs: number;
  traceId?: string;
  finishReason: DebugFinishReason;
}

export interface DebugContext {
  type: 'debug:context';
  agentMode: string;
  model: string;
  assistantName: string;
  walletAddress: string | null;
  connectedClients: number;
  conversationLength: number;
  tools: string[];
}

/**
 * A single payment / charge / balance event the agent or its delegated
 * services want to surface to the chat UI for debugging. The UI groups
 * these in a dedicated "Ledger" tab so an operator can watch fund flows
 * (x402 settlements, delegate-pay charges, user-signed transfers, etc.)
 * in real time.
 *
 * Servers MAY emit any subset of these `kind`s; the UI renders unknown
 * kinds in a generic row with `label` only.
 */
export interface DebugLedgerEntry {
  type: 'debug:ledger';
  /**
   * Categorization for grouping/filtering. Free-form so a fork can add
   * new kinds without a protocol bump, but the chat UI specifically
   * styles these:
   *   - `x402-paid`            — caller settled an x402 invoice
   *   - `x402-received`        — server accepted an x402 settlement (resource side)
   *   - `delegate-charge`      — server pulled funds via Execute hook
   *   - `delegate-onboard`     — execution-delegate record created on-chain
   *   - `user-tx-signed`       — connected wallet signed a tool-emitted tx
   *   - `fund`                 — explicit treasury move (operator funding)
   *   - `balance`              — periodic balance snapshot (no tx)
   *   - `note`                 — free-form log line (no money movement)
   */
  kind: string;
  /**
   * What the spend was *for*, orthogonal to the payment mechanism in
   * `kind`. Free-form so forks can add categories without a protocol
   * bump, but the chat UI specifically styles these:
   *   - `inference`            — LLM completion / embeddings / generation
   *   - `rpc`                  — Solana RPC call (sendTransaction, account read, etc.)
   *   - `tool`                 — generic priced tool invocation
   *   - `storage`              — file / data storage
   *   - `compute`              — non-LLM compute / processing
   *   - `onboarding`           — delegate / account setup costs
   *   - `other`                — anything else
   *
   * Optional — if omitted, the UI shows only the `kind` badge.
   */
  purpose?: string | null;
  /** Short human label, e.g. "x402 chat.completion settlement". */
  label: string;
  /** Source address (base58 pubkey) if money moved, else null. */
  from?: string | null;
  /** Destination address (base58 pubkey) if money moved, else null. */
  to?: string | null;
  /** Movement amount in the unit's smallest denomination, as a decimal string. */
  amount?: string | null;
  /** Unit string, e.g. "SOL", "lamports", "USDC", "USD". */
  unit?: string | null;
  /** Display amount (already converted, e.g. "0.001 SOL"). Optional UI hint. */
  amountDisplay?: string | null;
  /** On-chain tx signature (base58) if any. */
  signature?: string | null;
  /** Solana cluster the signature is on, e.g. "devnet" / "mainnet-beta". Helps the UI build explorer URLs. */
  cluster?: 'devnet' | 'mainnet-beta' | 'testnet' | null;
  /** ISO-8601 wall-clock timestamp. */
  ts: string;
  /** Optional structured detail for the row's expanded view. */
  detail?: Record<string, unknown> | null;
}

export type DebugMessage =
  | DebugStepStart
  | DebugToolCall
  | DebugToolResult
  | DebugTextDelta
  | DebugStepComplete
  | DebugGenerationComplete
  | DebugContext
  | DebugLedgerEntry;

// ============================================================================
// v2 Streaming Event Variants
// ============================================================================
//
// v2 introduces incremental streaming frames so the chat UI can render an
// assistant message as it is produced rather than waiting for the terminal
// `message` frame. Each event carries an `id` that correlates events
// belonging to one assistant message — this `id` MUST match the `messageId`
// the server emits in the existing `message` frame for the same turn so
// downstream consumers can merge the streamed deltas into the final message
// record.
//
// Ordering rules (enforced by convention, not by the type system):
//   - All `text_delta` events for an `id` MUST precede the `finish` for
//     that `id`.
//   - A `tool_call` for an `id` MUST precede its matching `tool_result`
//     (same `id`, same `name`).
//   - The legacy `message` frame is still emitted on completion alongside
//     `finish` for that `id` so v1 clients keep working unchanged.

/** Incremental token of assistant text for the message `id`. */
export interface ServerTextDelta {
  type: 'text_delta';
  id: string;
  delta: string;
}

/** Assistant invoked a tool while producing message `id`. */
export interface ServerToolCall {
  type: 'tool_call';
  id: string;
  name: string;
  args: unknown;
}

/** Result of the tool invocation correlated by `id` + `name`. */
export interface ServerToolResult {
  type: 'tool_result';
  id: string;
  name: string;
  result: unknown;
}

/** Terminal event for the streamed message `id`. */
export interface ServerFinish {
  type: 'finish';
  id: string;
  reason: 'stop' | 'length' | 'tool_calls' | 'error';
}

export type ServerStreamingEvent =
  | ServerTextDelta
  | ServerToolCall
  | ServerToolResult
  | ServerFinish;

// ============================================================================
// v2 Managed Authentication Envelope
// ============================================================================

/**
 * Opaque SIWS proof carried inside a `ManagedAuthEnvelope`. The managed
 * auth runtime mints the JWT (and verifies the proof) so clients treat
 * this as a black box — they pass it through unchanged.
 */
export interface SiwsProof {
  wallet: string;
  message: string;
  signatureBase58: string;
}

/**
 * v2 managed-auth envelope. Issued by the managed auth runtime and presented
 * by the client in place of (or alongside) a raw SIWS `auth_response`. The
 * `siwsProof` is optional and opaque to clients — only the runtime that
 * minted the envelope inspects it.
 */
export interface ManagedAuthEnvelope {
  kind: 'managed';
  token: string; // JWT
  userId: string;
  runtimeId: string;
  siwsProof?: SiwsProof;
}

export type ServerMessage =
  | ServerConnected
  | ServerAuthChallenge
  | ServerAuthenticated
  | ServerAuthError
  | ServerChatMessage
  | ServerTyping
  | ServerTransaction
  | ServerError
  | ServerAllowlistState
  | ServerAllowlistError
  | ServerStreamingEvent
  | DebugMessage;
