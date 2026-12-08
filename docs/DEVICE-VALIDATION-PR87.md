# PR #87 — Device validation checklist

This branch is an isolated validation candidate based on the approved production baseline.

## Included changes
- PR #83: protect the `.agents` directory from Code Tools filesystem access.
- PR #84: keep remote paid AI disabled unless explicitly enabled.
- PR #85: bound login rate-limiter memory and fail closed at capacity.

## Automated validation
- Run the repository CI workflow against the combined branch.
- Run the Android debug APK workflow against the combined branch.
- Confirm the APK build metadata identifies the exact tested commit.
- Confirm the Android unit tests, application build, typecheck and repository tests pass.

## Manual device validation
- Install the debug APK on the target Android phone.
- Exercise normal app launch and navigation.
- Verify no unexpected remote AI calls or paid-service dependencies.
- Verify protected `.agents` paths cannot be listed, read, written or deleted through Code Tools.
- Exercise login throttling and confirm fail-closed behavior when the limiter reaches capacity.

## Safety boundaries
- This is a debug test APK, not a signed production release.
- No merge to `deploy/pwa-render`, production deployment, paid API activation or billable infrastructure is authorized by this validation.
- Physical device checks must be performed by the owner; CI does not establish device-level behavior.
