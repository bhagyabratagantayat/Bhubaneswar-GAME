// Platform adapter separating browser and Capacitor Android behaviors.

export function createPlatformAdapter({ onBackButton, onPause }) {
  const isCapacitor = Boolean(window.Capacitor?.isNativePlatform?.());

  if (isCapacitor) {
    // Capacitor App lifecycle & Android hardware back button
    import('@capacitor/core').then(({ Capacitor }) => {
      if (Capacitor.isPluginAvailable('App')) {
        const App = Capacitor.Plugins.App;
        App.addListener('backButton', () => onBackButton?.());
        App.addListener('appStateChange', ({ isActive }) => {
          if (!isActive) onPause?.();
        });
      }
    }).catch(() => {});
  }

  return {
    isNativeAndroid: isCapacitor,
    async vibrate(ms = 25) {
      if (navigator.vibrate) {
        try {
          navigator.vibrate(ms);
        } catch {
          // ignore
        }
      }
    },
  };
}
