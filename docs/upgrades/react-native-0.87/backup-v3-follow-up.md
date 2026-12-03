# Non-Firebase follow-up: portable protected backups

14 November 2026. Implementation and source-specific validation; current results are in the [non-Firebase completion follow-up](non-firebase-follow-up.md). Firebase console/delivery verification is deliberately outside this follow-up.

## Optional passphrases — 1 December 2026

New local-file and Drive exports use envelope version 4 with an explicit
`protection` field. `passphrase` remains the default and uses the existing
PBKDF2/AES/HMAC algorithms, with version-4 authentication domains that bind the
protection mode. `none` contains a readable snapshot in `payload`; the export
dialog warns that anyone with the file can read its records and photos and
requires a separate confirmation to continue without protection. Cancel and
background dismissal never authorize an unprotected export. No passphrase or
derived key is saved in either format.

Import detects the envelope mode before requesting a passphrase. Version 3
protected backups and the legacy readers remain supported. Unknown versions,
unknown modes, and mixed plaintext/ciphertext envelopes are rejected; a failed
protected import never falls back to an unprotected import. Both modes retain
snapshot validation, size bounds, replacement confirmation, and restore recovery.
Older app versions cannot read version-4 exports. Tests cover both modes,
Android JSON quoting, Drive/local paths, cancellation, wrong passphrases, and
malformed protection metadata; native device acceptance remains separate.

## Implemented

- All user-facing new local-file/Drive exports use version 3: a user-supplied passphrase, PBKDF2-HMAC-SHA256 (600,000 iterations), independent random 256-bit salt and 128-bit IV, AES-256-CBC with encrypt-then-HMAC authentication and a domain-separated authentication key. The envelope authenticates its version/KDF/work factor/salt/IV/ciphertext. No fallback to the embedded application key is used for new exports. Legacy v2/fixed-IV JSON and binary Realm readers remain.
- Passphrase entry works on both platforms, requires at least 6 characters and confirmation on export, and warns that forgotten passphrases cannot be recovered. Unicode passphrases use NFC normalisation. Passphrases/derived keys are not persisted, logged or put in Redux/navigation. The prompt clears on backgrounding. iOS waits for dialog dismissal before continuing to a provider.
- Portable snapshots preserve all exported child/pregnancy fields and embedded records, milestone/bookmark IDs, original profile dates and identifiers, photo bytes per child, caregiver name/roles, active-child preference, reminder switches and data-saver preference. They do not export downloaded CMS caches, telemetry queues, credentials or OS permissions. Existing country/language selection stays in place; modern snapshots reject another app flavour or country before changing live data. A different UI language within the same country is allowed.
- New photo files are staged under independent generated names. Existing profile images are never overwritten during preparation. Missing/oversized/unsupported photo data fails explicitly rather than silently producing a partial backup. JPEG/PNG headers are checked before decoding, with image dimension and attachment-size bounds. Newly staged orphan files are collected only when unreferenced and no recovery journal needs them.
- A durable journal is written in the existing ConfigSettings schema **before** profile replacement. It records previous and target records/preferences and supports idempotent roll-forward or explicit rollback. Profile replacement remains one user-Realm transaction. Redux preference persistence and the final DataRealm preference/journal transaction must finish before success. A process restart replays recovery before normal navigation; recovery failure exposes retry/keep-previous-data actions and blocks normal app use. Realm versions and schemas are unchanged.
- Onboarding navigation carries an expiring opaque preview handle, rather than records/photo bytes. Preview contents clear on backgrounding. Import remains explicit replacement, with an updated confirmation covering photos and preferences; no merge mode or new-profile analytics is introduced.
- Retained failure logs in the touched import/export paths use the existing privacy-safe diagnostic helper. Only recognised, non-personal failure messages reach the user.

## Bounds and compatibility

Version 3 plaintext is bounded to 32 MiB of UTF-8, each photo to 8 MiB, total photo base64 to 24 MiB, and image dimensions to 4096 per axis / 16 million pixels. JSON/provider copies have a 128 MiB read limit; modern cipher/work-factor metadata is validated before derivation/decryption. Larger/unsupported data reports failure without replacing live profiles or deleting the previous Drive copy. These bounds are not physical low-memory-device certification.

New files require the updated app and their passphrase on the receiving device. Existing files are unchanged and retain their old protection; keep known-good copies until the new backup is tested. There is no password-reset or backend escrow mechanism. Exact clinical/content taxonomy portability between countries is not invented. The existing onboarding form's explicit caregiver details can supersede restored caregiver preferences after import, preserving that flow's current behaviour.

## Validation

- The initial v3 implementation passed 425 Jest tests / 49 suites. The final follow-up adds calendar/RTL/walkthrough and exact decoded-photo boundary coverage; its exact source, totals and complete flavour run are recorded in the [current report](non-firebase-follow-up.md).
- Full strict TypeScript now passes with zero diagnostics. The inherited baseline is no longer used by `npm run typecheck`; RN 0.87-compatible native image declarations and targeted application typing fixes are included.
- Fresh AES/PBKDF2/Realm/startup integration checks compile v3 Release apps, with 24 scenarios per Bebbo/Rerai platform combination. Only observed results and their exact source are listed in the [native evidence table](non-firebase-follow-up.md#fresh-native-protected-backup-checks); older 18-case native runs predate this writer/journal and do not prove v3.
- The import/export per-photo limit is the same exact 8 MiB decoded-byte bound. Base64 padding is accounted for even when an 8 MiB photo and an 8 MiB + 1 byte photo have the same encoded length.
- New user-facing keys have explicit English fallbacks and require approved country translations, including Arabic/Urdu. No language pack has been enabled by guesswork. Device font/keyboard, real providers/Drive, older real exports, physical low-storage/process-kill and signed in-place upgrade testing remain separate.

## Completing device/provider acceptance

Record flavour, real country/language, app ID, old/new signed version, device/OS/ABI, fixture hash, expected profile IDs/counts and observed results. Use authorised synthetic/anonymised child data, not a caregiver's unapproved production export.

1. On the supported older signed app, prepare at least two children plus a pregnancy, distinct photos, growth/health/vaccination/reminder records, milestones and saved content. Record caregiver fields, active child, reminder switches and data-saver state. Keep a known-good historical export and an installation/database copy through approved device tooling.
2. Install the updated signed app over it with the same application ID/signing identity, without clearing storage. Verify every original record and ownership before importing anything. Repeat for fresh installations and supported historical release versions; a schema fixture alone does not establish these results.
3. Create a local v3 export with a new passphrase. Cancel entry and mismatch confirmation first; neither should create/replace a file. Verify secure entry, background cancellation, keyboard dismissal and readable large-font messages on Android/iOS. Repeat with an approved Arabic/Urdu test passphrase, including canonically equivalent Unicode input. Keep the passphrase securely: recovery/reset is unavailable.
4. Unlock the export locally and transfer the actual file to the other platform using the same flavour/country. Select another supported UI language within that country. Import into an installation with different existing profiles, confirm explicit replacement, then verify profile IDs/dates/ownership, displayed photos, all nested records and allowlisted preferences. Repeat import: profile counts must not grow. Legacy readers must still open representative real older exports; legacy photo paths are not portable attachments.
5. Exercise Drive with authorised accounts: denied/revoked access, account switching, cancelled prompts/provider dialogs, offline/online transitions, interrupted upload/download, quota and successful replacement. Confirm the previous known-good copy is retained when creating/uploading the new copy fails. These checks concern the app's OAuth/provider flow; success with a separate Drive API client does not prove it.
6. With disposable fixtures, kill/relaunch during staged-photo writes and multiple restore phases. Use the isolated QA harness/fault injection to target journal creation, child commit, preference persistence and finalisation; QA code must stay out of a release. After launch, verify either the complete intended snapshot or the complete previous state after explicit rollback. A committed 5,000-profile result proves an atomic committed outcome, not a mid-write rollback. Inspect only privacy-safe diagnostics.
7. Test insufficient storage/provider-copy failure and failure after child commit. The app must show a clear failure or blocking recovery screen, never false success or normal navigation into mixed stores. Free space, retry or choose previous data; verify preference values, original photo files and generated-file cleanup. Repeat on an actual low-memory device; current size bounds are not memory certification.
8. Reject empty, incomplete, corrupted, wrong-passphrase, tampered, wrong-country/flavour, oversized and unsupported-image files before replacing profiles. Confirm no new-profile/activity counts are emitted for imported historical records. Verify notifications separately with real OS permissions/OEM behaviour; restoring reminder records does not establish notification delivery.

Use the existing [detailed scenario matrix](backup-validation.md) for older-format, locale and provider combinations. Approved translations, representative historical files, signed installations and physical/provider access are acceptance inputs, not results inferred from the automated runs.

Cryptographic work-factor reference: [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html). Native PBKDF2 uses the existing AES library's UTF-8 password/salt and bit-length API on both platforms; no new native dependency is introduced.
