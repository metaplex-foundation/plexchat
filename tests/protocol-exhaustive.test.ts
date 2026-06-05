// Compile-time exhaustiveness checks for the protocol unions.
//
// Each `assertExhaustive*` function switches on every variant of its union.
// If a new variant is added to ClientMessage / ServerMessage / DebugMessage
// without updating the corresponding switch here, the `default` branch's
// `const _: never = msg` assignment fails to compile — so this file is the
// canary that catches drift.
//
// The runtime `it('compiles')` test exists so vitest reports a green check;
// the actual enforcement is in the type-checker.

import { describe, it, expect } from 'vitest';
import type {
  ClientMessage,
  ServerMessage,
  DebugMessage,
} from '../src/protocol.js';

function assertNever(x: never): never {
  throw new Error(`Unhandled variant: ${JSON.stringify(x)}`);
}

function clientMessageType(msg: ClientMessage): ClientMessage['type'] {
  switch (msg.type) {
    case 'auth_response':
    case 'message':
    case 'tx_result':
    case 'tx_error':
    case 'allowlist_list':
    case 'allowlist_add':
    case 'allowlist_remove':
      return msg.type;
    default:
      return assertNever(msg);
  }
}

function debugMessageType(msg: DebugMessage): DebugMessage['type'] {
  switch (msg.type) {
    case 'debug:step_start':
    case 'debug:tool_call':
    case 'debug:tool_result':
    case 'debug:text_delta':
    case 'debug:step_complete':
    case 'debug:generation_complete':
    case 'debug:context':
    case 'debug:ledger':
      return msg.type;
    default:
      return assertNever(msg);
  }
}

function serverMessageType(msg: ServerMessage): ServerMessage['type'] {
  switch (msg.type) {
    case 'connected':
    case 'auth_challenge':
    case 'authenticated':
    case 'auth_error':
    case 'message':
    case 'typing':
    case 'transaction':
    case 'error':
    case 'allowlist_state':
    case 'allowlist_error':
      return msg.type;
    case 'text_delta':
    case 'tool_call':
    case 'tool_result':
    case 'finish':
      return msg.type;
    case 'debug:step_start':
    case 'debug:tool_call':
    case 'debug:tool_result':
    case 'debug:text_delta':
    case 'debug:step_complete':
    case 'debug:generation_complete':
    case 'debug:context':
    case 'debug:ledger':
      return debugMessageType(msg);
    default:
      return assertNever(msg);
  }
}

describe('protocol exhaustiveness', () => {
  it('compiles — adding a new variant without updating this file fails the type-checker', () => {
    expect(clientMessageType({ type: 'allowlist_list' })).toBe('allowlist_list');
    expect(
      serverMessageType({ type: 'connected', jid: 'jid@host' }),
    ).toBe('connected');
    expect(
      debugMessageType({ type: 'debug:text_delta', step: 0, delta: 'x' }),
    ).toBe('debug:text_delta');
  });
});
