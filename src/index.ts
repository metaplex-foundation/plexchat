// Public entry point for @metaplex-foundation/plexchat.
//
// This package runs in BOTH Node (agent servers) and the browser (chat UIs).
// Do not introduce `node:*` imports or Buffer/Node-only globals here or in
// the modules below — bs58, tweetnacl, and the global TextEncoder are the
// only runtime dependencies, and all three are cross-environment safe.

export * from './protocol.js';
export * from './siws.js';
