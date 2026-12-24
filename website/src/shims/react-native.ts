/**
 * Web stand-ins for the few React Native APIs the shared Clara modules (copied from the app) use outside screens.
 * Only what those modules need: platform info, app foreground/background, reduce motion and a few types.
 */
export type ImageSourcePropType = { uri: string } | { src: string; width?: number; height?: number } | string | number;
export type TextStyle = Record<string, string | number | undefined>;
export type AlertButton = { text?: string; onPress?: () => void; style?: 'default' | 'cancel' | 'destructive' };
export type AlertOptions = { cancelable?: boolean };
export type TextInput = HTMLInputElement;

export const Platform = {
  OS: 'web' as 'web' | 'ios' | 'android',
  Version: typeof navigator !== 'undefined' ? navigator.userAgent : '',
  select<T>(options: { web?: T; default?: T; ios?: T; android?: T }): T | undefined {
    return options.web ?? options.default;
  },
};

type AppStateStatus = 'active' | 'background';
export const AppState = {
  get currentState(): AppStateStatus {
    return typeof document === 'undefined' || document.visibilityState === 'visible' ? 'active' : 'background';
  },
  addEventListener(_type: 'change', listener: (state: AppStateStatus) => void) {
    if (typeof document === 'undefined') {
      return { remove() {} };
    }
    const handler = () => listener(document.visibilityState === 'visible' ? 'active' : 'background');
    document.addEventListener('visibilitychange', handler);
    return { remove: () => document.removeEventListener('visibilitychange', handler) };
  },
};

const motionQuery = () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null);
export const AccessibilityInfo = {
  isReduceMotionEnabled: async () => !!motionQuery()?.matches,
  addEventListener(_type: string, listener: (enabled: boolean) => void) {
    const query = motionQuery();
    const handler = (event: MediaQueryListEvent) => listener(event.matches);
    query?.addEventListener('change', handler);
    return { remove: () => query?.removeEventListener('change', handler) };
  },
};

/** No native modules on the web: code that checks for one takes its fallback path. */
export const NativeModules: Record<string, undefined> = {};

export const Dimensions = {
  get: () => ({ width: typeof window !== 'undefined' ? window.innerWidth : 390, height: typeof window !== 'undefined' ? window.innerHeight : 844, fontScale: 1, scale: 1 }),
};
