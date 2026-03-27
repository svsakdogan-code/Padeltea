/**
 * Forwards hardware key events to react-native-keyevent (required for volume keys on Android).
 * Run `npx expo prebuild` (or EAS Build) after adding this plugin so MainActivity is patched.
 */
const { withMainActivity } = require('expo/config-plugins');
const { mergeContents } = require('@expo/config-plugins/build/utils/generateCode');

const TAG_IMPORTS = 'react-native-keyevent-imports';
const TAG_METHODS = 'react-native-keyevent-methods';

function addKeyeventImports(contents) {
  const keyImports = `import android.view.KeyEvent
import com.github.kevinejohn.keyevent.KeyEventModule`;
  return mergeContents({
    src: contents,
    newSrc: keyImports,
    tag: TAG_IMPORTS,
    anchor: /import expo\.modules\.ReactActivityDelegateWrapper/,
    offset: 1,
    comment: '//',
  });
}

function addKeyeventMethods(contents) {
  const methods = `  override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
    if (event != null) {
      KeyEventModule.getInstance().onKeyDownEvent(keyCode, event)
    }
    return super.onKeyDown(keyCode, event)
  }

  override fun onKeyUp(keyCode: Int, event: KeyEvent?): Boolean {
    if (event != null) {
      KeyEventModule.getInstance().onKeyUpEvent(keyCode, event)
    }
    return super.onKeyUp(keyCode, event)
  }`;
  return mergeContents({
    src: contents,
    newSrc: methods,
    tag: TAG_METHODS,
    anchor: /class MainActivity\s*:\s*ReactActivity\(\)\s*\{/,
    offset: 1,
    comment: '//',
  });
}

module.exports = function withReactNativeKeyeventAndroid(config) {
  return withMainActivity(config, async (config) => {
    try {
      let contents = config.modResults.contents;
      if (contents.includes('KeyEventModule')) {
        return config;
      }
      if (!contents.includes('class MainActivity')) {
        return config;
      }
      let result = addKeyeventImports(contents);
      contents = result.contents;
      result = addKeyeventMethods(contents);
      config.modResults.contents = result.contents;
    } catch (e) {
      console.warn('withReactNativeKeyeventAndroid: MainActivity patch skipped:', e.message);
    }
    return config;
  });
}
