# Changelog

All notable changes to `@metaplex-foundation/plexchat` are documented in
this file. The format follows Keep a Changelog and the package follows
semver.

## 2.0.0 — v2 protocol

### Added

- Four new server-to-client streaming frames on the `ServerMessage`
  union: `text_delta`, `tool_call`, `tool_result`, and `finish`. Each
  carries an `id` that correlates events for one assistant message and
  matches the `messageId` of the existing terminal `message` frame.
- `ManagedAuthEnvelope` type for the v2 managed-auth handshake, plus a
  supporting `SiwsProof` type wrapped inside it. The envelope carries a
  runtime-minted JWT and is opaque to clients.
- `docs/PROTOCOL.md` describing the v1 -> v2 wire diff, the new frames,
  the new auth envelope, ordering rules, and backwards compatibility.

### Changed

- Bumped major version from `0.2.0` to `2.0.0` to reflect the v2 wire
  protocol. v1 frames are unchanged in shape and semantics; the bump
  signals the new server frames are now part of the public contract.

### Compatibility

- All v1 frames remain on the wire unchanged. v2 servers emit the new
  streaming frames in addition to (not in place of) the existing
  `message` frame, so v1 clients keep working without modification.
- SIWS helpers unchanged for v2 (audited).
