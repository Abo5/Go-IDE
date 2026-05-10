// Jest setup: silence noisy logs during tests, set up React Native mocks.
/* global jest */

jest.mock('react-native-vector-icons/MaterialCommunityIcons', () => 'Icon');

// Silence YellowBox / LogBox noise in CI.
if (typeof console !== 'undefined') {
  const originalWarn = console.warn;
  console.warn = (...args) => {
    const msg = String(args[0] ?? '');
    if (msg.includes('Animated:') || msg.includes('Require cycle:')) {
      return;
    }
    originalWarn(...args);
  };
}
