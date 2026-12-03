import ts from 'typescript-eslint';
import hooks from 'eslint-plugin-react-hooks';

export default [
 {ignores:['**/dist/**','**/node_modules/**','.local/**','test-results/**','playwright-report/**']},
 {files:['**/*.{ts,tsx,mjs}'],languageOptions:{parser:ts.parser,ecmaVersion:'latest',sourceType:'module'},
  plugins:{'@typescript-eslint':ts.plugin},
  rules:{'no-debugger':'error','no-fallthrough':'error','no-unreachable':'error','no-dupe-keys':'error','no-duplicate-case':'error','no-unsafe-finally':'error','no-constant-binary-expression':'error','no-async-promise-executor':'error',
   '@typescript-eslint/no-unused-vars':['error',{args:'after-used',argsIgnorePattern:'^_',ignoreRestSiblings:true}]}},
 {files:['apps/web/src/**/*.tsx'],plugins:{'react-hooks':hooks},rules:{'react-hooks/rules-of-hooks':'error','react-hooks/exhaustive-deps':'error'}}
];
