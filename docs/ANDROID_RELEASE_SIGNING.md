# Android release signing

Universo HBG must use one permanent Android signing key for every future in-place APK update.

## GitHub Actions secrets

Configure these repository Actions secrets before expecting a signed release artifact:

- `HBG_ANDROID_KEYSTORE_BASE64`: Base64-encoded contents of the release JKS/PKCS12 keystore.
- `HBG_ANDROID_STORE_PASSWORD`: keystore password.
- `HBG_ANDROID_KEY_ALIAS`: signing key alias.
- `HBG_ANDROID_KEY_PASSWORD`: key password.

The private keystore must be generated and retained by the owner in a secure password manager or encrypted offline backup. Never commit it, upload it as a repository artifact, put it in app assets, or send it in chat.

## Generate once (owner-controlled secure machine)

Use a current JDK `keytool` to create a long-lived RSA signing key (at least 25 years), with a unique alias and strong passwords. Keep at least two encrypted backups. Export the keystore to Base64 only in the secure setup environment and add the four values directly in GitHub: repository Settings → Secrets and variables → Actions → New repository secret. Do not paste secret values into issues, pull requests, chat, or workflow logs.

## Workflow behavior

The pull-request Android workflow builds and uploads only the debug APK and does not read release-signing secrets. A separate release workflow runs only after code is pushed to `deploy/pwa-render`; it requires all four secrets, decodes the keystore only into the ephemeral GitHub Actions runner temp directory, builds the signed release APK, verifies its signature, and uploads the APK. Do not add signing secrets to pull-request workflows.

## One-time migration warning

The currently installed debug APK is not signed with this new permanent release key. Android will not accept the first release APK as an in-place update over that debug-signed install. Back up app-local data before the one-time migration and install the first signed release over a clean install. After that migration, future releases must keep using this exact keystore, alias, and applicationId. Never rotate or regenerate the key for routine releases.

## Current status

This configuration is prepared in the Android Gradle build and CI workflow. It is not active until the owner configures the four GitHub Actions secrets. A successful release build and signature verification are required before distributing an APK.
