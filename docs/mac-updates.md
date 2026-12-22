# macOS updates

Install the first update-enabled package over the existing `/Applications/Lara LAN.app`. Open it using the same macOS account so it finds the same clinic data. After that, choose **Lara LAN → Check for Updates…** on the host Mac. Schedule updates outside clinic hours: the app quits and restarts its backend to apply the update. Staff browsers do not install anything. Checking for updates requires access to the update server; normal clinic work does not.

The new build snapshots the bundled installation's SQLite database to `~/Library/Application Support/Lara LAN Desktop/storage/backups/` before migrating it. A failed snapshot prevents migration. The snapshot is not a full clinic backup: it excludes configuration and private attachments, which remain in place when the app bundle is replaced. Keep separate, protected backups and follow the [recovery drill](lan-deployment.md). Do not simply run an older executable against a migrated database.

## Publish a release

1. Use the [Changesets release PR](releases.md#publish-a-stable-release) to update `CFBundleShortVersionString` and increment `CFBundleVersion`. Once distributed, never reuse a version or replace a published archive at the same URL.
2. Download the official [Sparkle release](https://github.com/sparkle-project/Sparkle/releases) and verify its published checksum. Use Sparkle's `generate_keys` to create or recover the existing release key. Keep the private key in the release keychain with a protected backup; only the public key is built into the app.
3. Run the package builder with the same app identifier, Developer ID team, and Sparkle public key used for existing installations. Repeat for each architecture with a separate feed and archive directory:

   ```sh
   LARA_MAC_SPARKLE_FRAMEWORK=/absolute/path/to/Sparkle.framework \
   LARA_MAC_UPDATE_FEED_URL=https://updates.example.org/lara-lan/arm64/appcast.xml \
   LARA_MAC_UPDATE_PUBLIC_KEY='<Sparkle public key>' \
   LARA_MAC_APP_SIGN_IDENTITY='Developer ID Application: Example (TEAMID)' \
   LARA_MAC_INSTALLER_SIGN_IDENTITY='Developer ID Installer: Example (TEAMID)' \
   npm run package:mac -- arm64
   ```

4. Use `xcrun notarytool submit ... --wait` with a release keychain profile to notarize the `.pkg` and the `.zip` in `.agents/artifacts/`. Staple the `.pkg` and the unpacked `.app` with `xcrun stapler staple`, then re-archive the stapled app with `ditto -c -k --sequesterRsrc --keepParent`. A notarization ticket cannot be stapled directly to a ZIP.
5. Generate the appcast with Sparkle's `generate_appcast` **after** the final archive is built, following the [Sparkle publishing guide](https://sparkle-project.org/documentation/publishing/). Publish the archive first and the updated appcast last. Test from the previous signed build on a non-production Mac with synthetic data before making the feed available to clinics.

Serve the feed and archives over HTTPS from a host the clinic Macs can reach, such as an internal release host. The private GitHub source repository does not need to be exposed. Do not embed GitHub tokens or use private GitHub Releases URLs that require a GitHub login. Without a configured feed, the menu explains that updates require a newer installer; local packages do not check for updates.
