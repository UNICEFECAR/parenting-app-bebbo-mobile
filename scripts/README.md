# Build and repository helpers

Device journey automation is maintained separately from this application
repository. The Android ADB journeys, startup smoke script, iOS Maestro flow,
and their device-acceptance workflows have been removed. The remaining native
verification workflow compiles packages and inspects build outputs; it does not
launch an emulator or tap through the app.

The helpers here support the existing build and release process:

| Purpose | Files | Why they remain |
| --- | --- | --- |
| Generate and verify vector assets | `vector-assets.cjs`, `collect-vector-assets.cjs` | Called by the asset npm commands and native builds; produce Android/iOS artwork |
| Configure Metro and iOS builds | `flavour-cache.cjs`, `configure-ios-plist.cjs`, `bundle-ios.sh`, `ios-archive-symbols.sh` | Select country assets, configure native values, bundle JavaScript, and preserve symbols |
| Prepare and run CI builds | `ci-fixtures.cjs`, `run-gradle-with-retry.py` | Generate explicitly fake unsigned-build configuration and retry transient Gradle failures |
| Inspect compiled packages | `check-android-bundle.py`, `check-android-splits.py`, `android_elf.py`, `check-ios-archive.py`, `check-packaged-brand.py`, `check-packaged-vectors.py`, `check-bundle-flavour.cjs`, `check-production-bundle.cjs` | Check native libraries, branding, packaged configuration, and release JavaScript after compilation |
| Check native dependencies and permission implementation | `android-dependency-inventory.gradle`, `audit-maven-dependencies.py`, `check-gradle-catalog-security.py`, `check-gradle-inventory-scope.py`, `notification-permission-tests.gradle` | Inspect actual Gradle dependency resolution and exercise the native notification permission code |
| Maintain source inventories | `analytics-inventory.cjs`, `network-source-inventory.cjs`, `flavour-audit.py` | Generate/check reports of country configuration, analytics, and network call sites |
| Scan commits for secrets | `scan-new-secrets.sh`, `secret-scan-regression.py` | Run the secret scanner and validate it using fabricated credentials in temporary repositories |

JavaScript unit checks for these helpers live in `app/__tests__/tooling/` and
run through Jest with `npm test`. Their fixture data is alongside those tests.
Python unit tests for the Python/native helpers live in `scripts/__tests__/`:

```sh
python3 -m unittest discover -s scripts/__tests__ -p 'test_*.py' -v
```

A Jest mock cannot establish whether a compiled native library has the correct
ABI/alignment, an iOS archive contains its symbols, or Gradle resolves a safe
compiler version. Those checks need the actual build tools or artifacts.
They do not require Firebase Test Lab, Developer Device Platform, or Maestro.

Upgrade reports under `docs/upgrades/` record historical runs and can refer to
the former automation files and test locations. Those references describe the
recorded runs rather than current runnable entry points.

## Daily builds and optional integrations

The existing `assets:generate`, `assets:check`, React Native run commands,
Gradle bundle command, and Xcode archive/export commands are unchanged.
The unused `GenerateBundleFile` npm command and its standalone export helper
were removed. Xcode continues to bundle JavaScript during release builds.
The old TypeScript baseline checker was removed; use `npm run typecheck`.

Metro uses `flavour-cache.cjs` to separate cached transforms by country and
environment. Xcode uses `configure-ios-plist.cjs` for target configuration and
`bundle-ios.sh` to validate country assets before React Native bundles JavaScript.
These helpers do not require a device testing service.

### Optional iOS Crashlytics symbol upload

Xcode generates **dSYM files** alongside an iOS archive. These map compiled code
addresses to function names and source locations. The archive post-action uploads
these files to Firebase Crashlytics so it can display readable crash reports.
Without the matching dSYM files, reports may show memory addresses instead of
useful function names and source locations. Skipping this upload does not stop
crash collection in the app.

Configure this per country target in Xcode:

1. Open `ios/ParentBuddyApp.xcworkspace`.
2. Select the **ParentBuddyApp** project in the navigator, then the country app
   under **TARGETS** (for example, **ParentBuddyAppDev** for BebboDev).
3. Open **Build Settings**, select **All**, and use **+ → Add User-Defined Setting**.
4. Name it `BEBBO_SKIP_CRASHLYTICS_UPLOAD`. Set its **Release** value to `YES`
   to skip uploads, or `NO` to retain uploads. If using another archive
   configuration, set the value for that configuration instead.

| Value | Archive behaviour |
| --- | --- |
| `YES` | Skip the Crashlytics symbol upload post-action. |
| `NO` or unset | Keep the existing upload behaviour for signed archives. Unsigned verification archives still skip uploads. |

Use uppercase `YES` or `NO`. This is an Xcode build setting, not a value in
`env/.env.<flavour>`. A target setting is saved in
`ios/ParentBuddyApp.xcodeproj/project.pbxproj`; commit that change if it should
apply to everyone building that country target. Existing targets need no change.

Your normal archive/export commands remain the same. This setting skips symbol
upload only: it does not remove Firebase SDKs, disable Crashlytics collection in
the app, or disable analytics. When skipping uploads, new crash reports may lack
readable symbols until those symbols are uploaded separately.

`run-android --mode=prodstagingRelease` builds and installs the release variant;
it does not request Gradle `clean`. Gradle can reuse unchanged outputs, although
asset verification runs each time and release bundling/compilation can still
require work. Metro's `--reset-cache` resets Metro's cache, not Gradle outputs.

## When checks run

- During development: run `npm test` and `npm run typecheck` after relevant changes.
- After changing SVG assets: run the existing asset generation and check commands.
- Pull requests: `review-checks.yml` runs source, inventory, secret and test checks;
  its native verification jobs compile packages and inspect their contents.
  Push triggers are currently limited to the upgrade branches listed in that workflow.
- Before release: build/install Android and iOS with the existing commands, confirm
  the selected country's name, icons, language and startup, and produce an AAB and
  iOS archive/export. Check another country after switching flavours to confirm
  country resources do not leak between builds. For Crashlytics-enabled archives,
  confirm the symbol upload succeeds.

The inventory checks remain because current CI uses them to detect changes in
country configuration, analytics and network call sites. Native artifact checks
remain separate from Jest because they inspect compiled packages. Historical
upgrade reports are retained as records, not instructions to run removed helpers.
