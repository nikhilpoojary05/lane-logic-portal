// Replaces Create React App's built-in "react-app" lint config with the same checks:
// React + hooks rules, CRA's set of jsx-a11y accessibility rules, and Testing Library
// rules for test files. Run with `npm run lint` (warnings fail it, as in CI).
import js from '@eslint/js';
import globals from 'globals';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import testingLibrary from 'eslint-plugin-testing-library';

// The jsx-a11y rules eslint-config-react-app enabled
const A11Y_RULES = [
  'alt-text', 'anchor-has-content', 'anchor-is-valid', 'aria-activedescendant-has-tabindex',
  'aria-props', 'aria-proptypes', 'aria-role', 'aria-unsupported-elements', 'heading-has-content',
  'iframe-has-title', 'img-redundant-alt', 'no-access-key', 'no-distracting-elements',
  'no-redundant-roles', 'role-has-required-aria-props', 'role-supports-aria-props', 'scope',
];

const VITEST_GLOBALS = Object.fromEntries(
  ['test', 'it', 'describe', 'expect', 'vi', 'beforeAll', 'afterAll', 'beforeEach', 'afterEach'].map((g) => [g, 'readonly'])
);

export default [
  { ignores: ['build/', 'node_modules/', 'public/'] },
  js.configs.recommended,
  {
    files: ['**/*.{js,jsx}'],
    plugins: { react, 'react-hooks': reactHooks, 'jsx-a11y': jsxA11y },
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: globals.browser,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    settings: { react: { version: 'detect' } },
    rules: {
      ...react.configs.recommended.rules,
      ...react.configs['jsx-runtime'].rules,
      'react/prop-types': 'off', // the codebase doesn't use PropTypes (CRA didn't require them)
      'react/no-unescaped-entities': 'off', // CRA allowed plain apostrophes in JSX text
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      'no-unused-vars': ['warn', { args: 'none', ignoreRestSiblings: true }],
      ...Object.fromEntries(A11Y_RULES.map((rule) => [`jsx-a11y/${rule}`, 'warn'])),
    },
  },
  {
    files: ['**/*.test.{js,jsx}', 'src/setupTests.js'],
    plugins: { 'testing-library': testingLibrary },
    languageOptions: { globals: { ...VITEST_GLOBALS, ...globals.node } },
    rules: { ...testingLibrary.configs['flat/react'].rules },
  },
  {
    files: ['vite.config.js', 'eslint.config.js'],
    languageOptions: { globals: globals.node },
  },
];
