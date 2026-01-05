import eslintReact from '@eslint-react/eslint-plugin';
import js from '@eslint/js';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,

      // custom extends
      eslintReact.configs['recommended-typescript'],
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,

      // custom extends
      parser: tseslint.parser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      // eslint-react
      '@eslint-react/no-unused-props': 'error',
      '@eslint-react/no-useless-fragment': 'error',
      '@eslint-react/no-nested-component-definitions': 'error',
      '@eslint-react/no-missing-key': 'error',
      '@eslint-react/no-children-prop': 'error',
      '@eslint-react/web-api/no-leaked-event-listener': 'error',
      '@eslint-react/web-api/no-leaked-interval': 'error',
      '@eslint-react/web-api/no-leaked-timeout': 'error',
      '@eslint-react/naming-convention/component-name': 'error',
      '@eslint-react/naming-convention/use-state': 'error',
      // common
      'react-refresh/only-export-components': ['warn', { allowConstantExport }],
      '@typescript-eslint/no-explicit-any': ['error'],
      'no-magic-numbers': ['error'],
      'no-console': ['error'],
      semi: ['error'],
      'react/prop-types': 'off',
      'react/react-in-jsx-scope': 'off',
    },
  },
]);
