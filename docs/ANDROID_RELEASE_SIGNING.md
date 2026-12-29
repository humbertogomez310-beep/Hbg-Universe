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

The pull-request Android workflow builds and uploads only the debug APK and does not read release-signing secrets. A separate release workflow runs after relevant code is pushed to `deploy/pwa-render`, or can be started manually from GitHub Actions on that branch after the secrets are configured. It requires all four secrets, decodes the keystore only into the ephemeral GitHub Actions runner temp directory, builds the signed release APK, verifies its signature, and uploads the APK. The workflow refuses to run its release job from any other branch. Do not add signing secrets to pull-request workflows.

## Generate the permanent key from an Android phone (Termux)

This is an owner-operated option when no desktop computer is available. Install Termux from one trusted source (F-Droid or the official Termux GitHub releases); do not mix Termux app sources. Keep the signing key on the owner's device and never send it through chat.

1. In Termux, update packages and install a JDK plus OpenSSL:

   ```sh
   pkg update && pkg upgrade -y
   pkg install openjdk-17 openssl-tool coreutils
   ```

2. Create a private directory and generate the key. `keytool` prompts for the keystore password; if it asks for a separate key password, press Enter to reuse the keystore password.

   ```sh
   mkdir -p "$HOME/hbg-signing"
   chmod 700 "$HOME/hbg-signing"
   keytool -genkeypair -v \
     -keystore "$HOME/hbg-signing/universo-hbg-release.jks" \
     -storetype JKS \
     -alias universo-hbg-release \
     -keyalg RSA -keysize 4096 -validity 9125 \
     -dname "CN=Universo HBG, O=HBG, C=MX"
   chmod 600 "$HOME/hbg-signing/universo-hbg-release.jks"
   ```

3. Verify the alias exists and note it exactly:

   ```sh
   keytool -list -v \
     -keystore "$HOME/hbg-signing/universo-hbg-release.jks" \
     -alias universo-hbg-release
   ```

4. Before configuring GitHub, make an encrypted backup and store that backup somewhere separate from the phone. This command prompts for a separate backup-encryption passphrase:

   ```sh
   openssl enc -aes-256-cbc -salt -pbkdf2 -iter 600000 \
     -in "$HOME/hbg-signing/universo-hbg-release.jks" \
     -out "$HOME/hbg-signing/universo-hbg-release.jks.enc"
   ```

   Keep the backup passphrase safe. Do not delete the original keystore. A second encrypted backup in a separate safe location is strongly recommended. If the keystore or its passwords are lost, future in-place APK updates may become impossible.

5. Produce the Base64 value locally. It is still a secret even though it is encoded:

   ```sh
   base64 "$HOME/hbg-signing/universo-hbg-release.jks" | tr -d '\r\n'
   ```

6. In GitHub, open Settings → Secrets and variables → Actions → New repository secret. Add these four repository **Secrets**, not Variables:
   - `HBG_ANDROID_KEYSTORE_BASE64`: the Base64 output from step 5.
   - `HBG_ANDROID_STORE_PASSWORD`: the keystore password.
   - `HBG_ANDROID_KEY_ALIAS`: `universo-hbg-release`.
   - `HBG_ANDROID_KEY_PASSWORD`: the key password (same as the store password if you reused it).

Do not paste the Base64 value or either password into this repository, a pull request, an issue, a log, or ChatGPT. After adding the secrets, start the signed-release workflow manually from GitHub Actions. It will fail closed if any secret is missing and verify the APK signature before uploading the release artifact.

## One-time migration warning

The debug test APK now uses the separate application ID `com.hbg.universe.debug` and the launcher label `Universo HBG (Prueba)`, so it can be installed alongside the stable package `com.hbg.universe` without replacing it. Older debug APKs built before this separation may still use `com.hbg.universe`; Android will not accept a differently signed release APK as an in-place update over such an older debug install. Back up app-local data before any package migration. After installing the signed release under `com.hbg.universe`, future releases must keep using the same permanent keystore, alias, and applicationId. Never rotate or regenerate the key for routine releases.

## Current status

This configuration is prepared in the Android Gradle build and CI workflow. It is not active until the owner configures the four GitHub Actions secrets. A successful release build and signature verification are required before distributing an APK.


## Integration policy for Android and web releases

- `deploy/pwa-render` is the single integration branch used to build the deployable PWA and Android APK.
- Every feature or fix pull request must target the current `deploy/pwa-render` head, not an old commit or another feature branch.
- Backup, checkpoint, and experimental branches are preserved as recovery/history references; they are not merged wholesale.
- Merge only reviewed pull requests whose changed files and dependencies are understood and whose CI and Android build pass against the current integration base.
- After each merge, refresh every remaining open pull request against the new integration head and rerun its checks before merging it.
- Generate release APKs only from the integrated branch, never from a stale feature branch. Keep the release keystore stable for every update.
