# PlexChat WebSocket Protocol

This document describes the wire contract exported by
`@metaplex-foundation/plexchat`. The TypeScript types in `src/protocol.ts`
are the source of truth; this doc captures the conventions and the
version-to-version diff.

## v1 -> v2

v2 is a backwards-compatible additive change to the v1 server-to-client
frames plus a new managed-auth envelope. v1 frames are unchanged. v2
clients must tolerate older servers by ignoring frames or fields they do
not recognize.

### New server frames

Four new variants are added to `ServerMessage`:

| `type`        | Shape                                                                                  | Purpose                                                            |
| ------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `text_delta`  | `{ type: 'text_delta'; id: string; delta: string }`                                    | Incremental token of assistant text for the message `id`.          |
| `tool_call`   | `{ type: 'tool_call'; id: string; name: string; args: unknown }`                       | Assistant invoked a tool while producing message `id`.             |
| `tool_result` | `{ type: 'tool_result'; id: string; name: string; result: unknown }`                   | Result of the tool invocation correlated by `id` + `name`.         |
| `finish`      | `{ type: 'finish'; id: string; reason: 'stop'\|'length'\|'tool_calls'\|'error' }`      | Terminal event for the streamed message `id`.                      |

The `id` field correlates events for one assistant message and MUST match
the `messageId` the server emits in the existing `message` frame for the
same turn so consumers can merge streamed deltas into the final record.

### New auth envelope

```ts
export interface ManagedAuthEnvelope {
  kind: 'managed';
  token: string;          // JWT minted by the managed-auth runtime
  userId: string;
  runtimeId: string;
  siwsProof?: SiwsProof;  // wrapped, optional, opaque to clients
}

export interface SiwsProof {
  wallet: string;
  message: string;
  signatureBase58: string;
}
```

The managed-auth runtime mints the JWT and verifies the proof. Clients
treat `siwsProof` as a black box and pass the envelope through unchanged.

### Ordering rules

The streaming events have a strict per-`id` order that servers MUST
respect and clients MAY rely on:

1. All `text_delta` events for a given `id` MUST be emitted before the
   `finish` event for that `id`.
2. A `tool_call` for an `id` MUST be emitted before its matching
   `tool_result` (same `id`, same `name`). A `tool_result` without a
   preceding `tool_call` is a protocol error.
3. The legacy v1 `message` frame is emitted on completion alongside the
   `finish` frame for that `id`. This is the v1 backwards-compat hook —
   v1-only clients ignore the streaming events and consume only the
   final `message`.
4. Multiple in-flight `id`s MAY be interleaved on the wire; clients
   demultiplex by `id`.

### Backwards compatibility

- All v1 client-to-server and server-to-client frames are unchanged in
  shape and semantics.
- v1 servers do not emit any of the four new streaming frames. v2
  clients MUST treat the absence of streaming frames as "the server is
  v1; use the terminal `message` frame as the whole assistant turn".
- v2 servers MAY emit streaming frames to v1 clients; v1 clients will
  fall through their `default` switch arm and ignore them, then still
  receive the terminal `message` frame as before.
- New fields added to existing v1 frames in future minor versions are
  optional; clients MUST ignore unknown fields rather than reject the
  frame.
