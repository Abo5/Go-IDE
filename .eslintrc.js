// ESLint configuration. Extends the React Native preset and tightens
// a handful of rules we care about. Goal: `npm run lint` should be
// clean on main; warnings get fixed in the PR that introduces them.

module.exports = {
  root: true,
  extends: ['@react-native/eslint-config'],
  parserOptions: {
    ecmaVersion: 2022,
    sourceType: 'module',
  },
  ignorePatterns: [
    'node_modules/',
    'swift-packages/',
    'cloud-services/',
    'ios-bridge/',
    'android/',
    'ios/',
    '__mocks__/',
    'coverage/',
    'docs/schemas/',
  ],
  rules: {
    // Quality nudges:
    'no-console': ['warn', {allow: ['info', 'warn', 'error']}],
    'react/no-unstable-nested-components': 'off', // many small inline components on purpose
    'react-hooks/exhaustive-deps': 'warn',
    'react-native/no-inline-styles': 'off', // pragmatic for one-off small styles
    'react-native/no-color-literals': 'off',
    '@typescript-eslint/no-unused-vars': [
      'warn',
      {argsIgnorePattern: '^_', varsIgnorePattern: '^_'},
    ],
    'no-shadow': 'off', // duplicates @typescript-eslint/no-shadow noise
    'prettier/prettier': 'off', // we don't run prettier in CI yet
    // `void promise` is a useful TS idiom for explicitly discarding a
    // promise (signals intent vs. forgetting to await).
    'no-void': 'off',
    // Bitwise ops are intentional in our FNV-1a hash and a few low-level helpers.
    'no-bitwise': 'off',
    // We pin `this` to a local variable for use inside nested generator
    // closures (RemoteTerminalSession.events).
    'consistent-this': 'off',
  },
  overrides: [
    {
      files: ['**/__tests__/**', '**/*.test.{ts,tsx}'],
      rules: {
        '@typescript-eslint/no-explicit-any': 'off',
        '@typescript-eslint/no-unused-vars': 'off',
      },
    },
  ],
};
