// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Node.js tooling scripts run under Node, not React Native.
    files: ['tools/**/*.mjs'],
    languageOptions: {
      globals: {
        Buffer: 'readonly',
        console: 'readonly',
        process: 'readonly',
        URL: 'readonly',
      },
    },
  },
  {
    // TypeScript smoke test script executed directly with bun; excluded from RN lint.
    ignores: ['dist/*', 'tools/*.mts', 'teacher-web/**', 'supabase/**', 'scripts/**', 'docs/**'],
  },
]);
