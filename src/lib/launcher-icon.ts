/**
 * Siraj — Dynamic Android Home Screen Launcher Icon & Monochrome Themed Switcher
 *
 * Interfaces with the native Capacitor `LauncherAlias` plugin and the `AndroidBridge`
 * JavascriptInterface to toggle Android <activity-alias> components at runtime.
 */

import { registerPlugin } from '@capacitor/core';
import { platformCapabilities } from './platform-capabilities.ts';

export interface LauncherAliasPluginInterface {
  setLauncherIcon(options: { alias?: string; edition?: number; themed?: boolean }): Promise<{
    success: boolean;
    activeAlias: string;
    edition?: number;
    themed?: boolean;
  }>;
  getActiveLauncherIcon(): Promise<{
    activeAlias: string;
    edition: number;
    themed?: boolean;
  }>;
  setThemedIconsEnabled(options: { enabled: boolean }): Promise<{
    success: boolean;
    enabled: boolean;
    activeAlias: string;
    edition: number;
  }>;
  getThemedIconsEnabled(): Promise<{ enabled: boolean }>;
  getPropagationStatus(): Promise<{
    edition: number;
    themed: boolean;
    activeAlias: string;
    shortcutEdition: number;
    shortcutCount: number;
    notifSmallIcon: string;
    notifLargeIconRes: string;
    qsTileIcon: string;
    widgetSealIcon: string;
    widgetEdition: number;
  }>;
}

export const LauncherAlias = registerPlugin<LauncherAliasPluginInterface>('LauncherAlias');

export const ALIAS_MAP: Record<number, string> = {
  0: 'royal-mihrab',
  1: 'kaaba-orbit',
  2: 'haramain-crest',
  3: 'mamluk-star',
  4: 'siraj-star',
};

/**
 * Triggers native Android launcher icon update.
 * Uses Capacitor plugin first, falling back to window.AndroidBridge only if plugin is unavailable.
 */
export async function setNativeLauncherIcon(
  editionId: number,
  aliasKey?: string,
  themed?: boolean
): Promise<void> {
  if (!platformCapabilities.supportsLauncherAlias) return;
  const safeId = Math.max(0, Math.min(4, Math.floor(editionId)));
  const targetAlias = aliasKey || ALIAS_MAP[safeId] || 'royal-mihrab';

  try {
    if (LauncherAlias && typeof LauncherAlias.setLauncherIcon === 'function') {
      await LauncherAlias.setLauncherIcon({
        alias: targetAlias,
        edition: safeId,
        ...(themed !== undefined ? { themed } : {}),
      });
      return;
    }
  } catch {
    // Fall back to AndroidBridge if Capacitor plugin is unavailable
  }

  try {
    if (typeof window !== 'undefined') {
      const bridge = (
        window as unknown as {
          AndroidBridge?: {
            setLauncherIconEdition?: (id: number) => void;
            setThemedIconsEnabled?: (enabled: boolean) => void;
          };
        }
      ).AndroidBridge;
      if (bridge && typeof bridge.setLauncherIconEdition === 'function') {
        bridge.setLauncherIconEdition(safeId);
      }
      if (themed !== undefined && bridge && typeof bridge.setThemedIconsEnabled === 'function') {
        bridge.setThemedIconsEnabled(themed);
      }
    }
  } catch {
    // Non-fatal in browser context
  }
}

export async function setNativeThemedIconsEnabled(enabled: boolean): Promise<void> {
  if (!platformCapabilities.supportsLauncherAlias) return;
  try {
    if (LauncherAlias && typeof LauncherAlias.setThemedIconsEnabled === 'function') {
      await LauncherAlias.setThemedIconsEnabled({ enabled });
      return;
    }
  } catch {
    // Fall back to AndroidBridge if Capacitor plugin is unavailable
  }

  try {
    if (typeof window !== 'undefined') {
      const bridge = (
        window as unknown as {
          AndroidBridge?: { setThemedIconsEnabled?: (enabled: boolean) => void };
        }
      ).AndroidBridge;
      if (bridge && typeof bridge.setThemedIconsEnabled === 'function') {
        bridge.setThemedIconsEnabled(enabled);
      }
    }
  } catch {
    // Non-fatal in browser context
  }
}

export async function getNativeIconPropagationStatus() {
  if (!platformCapabilities.supportsLauncherAlias) return null;
  try {
    if (LauncherAlias && typeof LauncherAlias.getPropagationStatus === 'function') {
      return await LauncherAlias.getPropagationStatus();
    }
  } catch {
    // Non-fatal in web context
  }
  return null;
}
