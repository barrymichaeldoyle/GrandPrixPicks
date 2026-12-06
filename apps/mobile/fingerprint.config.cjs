/**
 * What the runtime version is hashed from (`runtimeVersion.policy:
 * "fingerprint"` in app.json). An over-the-air update only reaches builds
 * whose fingerprint matches the one computed when it was published, so every
 * input here has to read the same on the EAS build server and on the machine
 * that runs `eas update`. See RELEASE.md, "Over-the-air updates".
 *
 * - package.json scripts and .gitignore are skipped: neither changes the
 *   native app, and without this, adding a script would strand every update
 *   until the next store build.
 * - `ios/` and `android/` are left out in `.fingerprintignore`: they are
 *   generated (CNG) and exist on a developer's machine but not in the
 *   checkout EAS builds from.
 *
 * @type {import('expo/fingerprint').Config}
 */
module.exports = {
  sourceSkips: ['PackageJsonScriptsAll', 'GitIgnore'],
};
