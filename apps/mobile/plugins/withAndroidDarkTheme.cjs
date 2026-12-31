/**
 * Makes the parts of the app Android draws itself dark, like the rest of it.
 *
 * Prebuild's theme follows the phone's light or dark setting. On a phone in
 * light mode that gave white `Alert.alert` dialogs with teal, all-caps
 * buttons, and a pale strip behind the three navigation buttons.
 * `userInterfaceStyle: "dark"` does not reach either: it applies after the
 * activity's theme is resolved.
 *
 * - The app theme itself is dark. React Native draws a dialog's title with it.
 * - Dialogs get the app's surface and accent colours.
 * - `enforceNavigationBarContrast` is off, so the tab bar's own background
 *   shows behind the navigation buttons instead of the system's scrim.
 */
const { AndroidConfig, withAndroidStyles } = require('expo/config-plugins');

// `accent` and `surface` in packages/shared/src/tokens.ts.
const ACCENT = '#D4FF3F';
const SURFACE = '#252216';

const DARK_APP_THEME = 'Theme.AppCompat.NoActionBar';
const DIALOG = 'AppAlertDialog';
const DIALOG_BUTTON = 'AppAlertDialogButton';

function setStyle(styles, name, parent, items) {
  const others = (styles.resources.style ?? []).filter(
    (style) => style.$.name !== name,
  );
  styles.resources.style = [
    ...others,
    {
      $: { name, parent },
      item: Object.entries(items).map(([key, value]) => ({
        $: { name: key },
        _: value,
      })),
    },
  ];
}

module.exports = function withAndroidDarkTheme(config) {
  return withAndroidStyles(config, (mod) => {
    let styles = mod.modResults;
    const appTheme = styles.resources.style?.find(
      (style) => style.$.name === 'AppTheme',
    );
    if (!appTheme) {
      throw new Error('withAndroidDarkTheme: prebuild made no AppTheme.');
    }
    appTheme.$.parent = DARK_APP_THEME;
    const CONTRAST = 'android:enforceNavigationBarContrast';
    appTheme.item = [
      ...(appTheme.item ?? []).filter((item) => item.$.name !== CONTRAST),
      { $: { name: CONTRAST, 'tools:targetApi': '29' }, _: 'false' },
    ];
    const parent = { name: 'AppTheme', parent: DARK_APP_THEME };
    for (const [name, value] of [
      ['colorAccent', ACCENT],
      ['alertDialogTheme', `@style/${DIALOG}`],
    ]) {
      styles = AndroidConfig.Styles.assignStylesValue(styles, {
        add: true,
        parent,
        name,
        value,
      });
    }
    setStyle(
      styles,
      DIALOG_BUTTON,
      'Widget.AppCompat.Button.ButtonBar.AlertDialog',
      {
        'android:textColor': ACCENT,
        'android:textAllCaps': 'false',
        textAllCaps: 'false',
      },
    );
    setStyle(styles, DIALOG, 'Theme.AppCompat.Dialog.Alert', {
      colorAccent: ACCENT,
      colorBackgroundFloating: SURFACE,
      buttonBarButtonStyle: `@style/${DIALOG_BUTTON}`,
    });
    mod.modResults = styles;
    return mod;
  });
};
