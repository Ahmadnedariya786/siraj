import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Capacitor } from '@capacitor/core';
import {
  ANDROID_APK_RELEASE_URL,
  getPlatformCapabilities,
  platformCapabilities,
  supportsMediaRecorder,
  triggerWebVibrate,
  hasSupportedClipVideoRecorder,
} from '../platform-capabilities.ts';
import {
  setNativeLauncherIcon,
  setNativeThemedIconsEnabled,
  getNativeIconPropagationStatus,
} from '../launcher-icon.ts';
import {
  syncWidgetStyleToNative,
  pinWidgetNative,
} from '../widget-customizer.ts';

describe('Platform Capability Layer (src/lib/platform-capabilities.ts)', () => {
  it('exposes the official Android APK release URL', () => {
    assert.equal(
      ANDROID_APK_RELEASE_URL,
      'https://github.com/Ahmadnedariya786/siraj/releases/tag/nightly'
    );
  });

  it('returns native flags when Capacitor.isNativePlatform() is true and web flags when false', () => {
    const origIsNative = Capacitor.isNativePlatform.bind(Capacitor);
    try {
      (Capacitor as { isNativePlatform: () => boolean }).isNativePlatform = () => true;
      const nativeCaps = getPlatformCapabilities();
      assert.equal(nativeCaps.isNativeAndroid, true);
      assert.equal(nativeCaps.isWeb, false);
      assert.equal(nativeCaps.supportsWidgets, true);
      assert.equal(nativeCaps.supportsExactAlarms, true);
      assert.equal(nativeCaps.supportsOtaApk, true);
      assert.equal(nativeCaps.supportsLauncherAlias, true);
      assert.equal(nativeCaps.supportsMediaStore, true);
      assert.equal(nativeCaps.supportsHaptics, true);
      assert.equal(platformCapabilities.isNativeAndroid, true);
      assert.equal(platformCapabilities.isWeb, false);

      (Capacitor as { isNativePlatform: () => boolean }).isNativePlatform = () => false;
      const webCaps = getPlatformCapabilities();
      assert.equal(webCaps.isNativeAndroid, false);
      assert.equal(webCaps.isWeb, true);
      assert.equal(webCaps.supportsWidgets, false);
      assert.equal(webCaps.supportsExactAlarms, false);
      assert.equal(webCaps.supportsOtaApk, false);
      assert.equal(webCaps.supportsLauncherAlias, false);
      assert.equal(webCaps.supportsMediaStore, false);
      assert.equal(platformCapabilities.isNativeAndroid, false);
      assert.equal(platformCapabilities.isWeb, true);
    } finally {
      (Capacitor as { isNativePlatform: () => boolean }).isNativePlatform = origIsNative;
    }
  });

  it('guards MediaRecorder and navigator.vibrate cleanly without browser globals', () => {
    assert.equal(supportsMediaRecorder(), false);
    assert.equal(supportsMediaRecorder('video/webm;codecs=vp9'), false);
    assert.equal(supportsMediaRecorder('video/webm'), false);
    assert.equal(supportsMediaRecorder('video/mp4'), false);
    assert.equal(hasSupportedClipVideoRecorder(), false);
    assert.equal(triggerWebVibrate(15), false);
  });

  it('executes zero native-only side effects in web mode', async () => {
    const origIsNative = Capacitor.isNativePlatform.bind(Capacitor);
    const origWindow = (globalThis as { window?: unknown }).window;
    let bridgeInvoked = false;

    try {
      (Capacitor as { isNativePlatform: () => boolean }).isNativePlatform = () => false;
      (globalThis as { window?: unknown }).window = {
        AndroidBridge: {
          setLauncherIconEdition: () => { bridgeInvoked = true; },
          setThemedIconsEnabled: () => { bridgeInvoked = true; },
          syncWidgetCustomization: () => { bridgeInvoked = true; },
          requestPinWidget: () => { bridgeInvoked = true; return true; },
        },
      };

      await setNativeLauncherIcon(2, 'haramain-crest', false);
      await setNativeThemedIconsEnabled(true);
      const propStatus = await getNativeIconPropagationStatus();
      assert.equal(propStatus, null);

      const synced = syncWidgetStyleToNative({
        surfaceStyle: 'theme',
        opacity: 85,
        accentPreset: 'ivory',
        layoutDensity: 'standard',
        hijriScript: 'arabic',
        tickMode: 'adaptive',
      });
      const pinned = pinWidgetNative('next_prayer');

      assert.equal(synced, false);
      assert.equal(pinned, false);
      assert.equal(bridgeInvoked, false);
    } finally {
      (Capacitor as { isNativePlatform: () => boolean }).isNativePlatform = origIsNative;
      if (origWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = origWindow;
      }
    }
  });
});
