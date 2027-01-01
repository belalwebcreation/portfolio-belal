// Catches undefined identifiers (the History/Facebook/fade crash class) that
// Vite build does not. react/jsx-no-undef also catches <MissingIcon /> JSX
// components, which plain no-undef misses. no-use-before-define (variables)
// catches the TDZ class: 3d407f5 used `dom` before its const declaration in
// an effect, crashing the 3D view at runtime while lint/build passed.
// Run `npm run lint` before deploy.
import react from 'eslint-plugin-react'
const browserGlobals = Object.fromEntries(
  ['window', 'document', 'localStorage', 'sessionStorage', 'location', 'navigator',
   'fetch', 'console', 'setTimeout', 'clearTimeout', 'setInterval', 'clearInterval',
   'URL', 'URLSearchParams', 'FormData', 'Blob', 'File', 'Image', 'Event',
   'CustomEvent', 'AbortController', 'AbortSignal', 'requestAnimationFrame', 'cancelAnimationFrame',
   'getComputedStyle', 'matchMedia', 'alert', 'confirm', 'prompt', 'atob', 'btoa',
   'crypto', 'Intl', 'queueMicrotask', 'structuredClone', 'TextEncoder', 'TextDecoder',
   'IntersectionObserver', 'ResizeObserver', 'MutationObserver', 'WebSocket',
   'Notification', 'history', 'screen', 'innerWidth', 'innerHeight', 'scrollTo',
   'addEventListener', 'removeEventListener', 'dispatchEvent', 'postMessage',
   'devicePixelRatio', 'performance', 'self', 'globalThis'].map((name) => [name, 'readonly']))
const nodeGlobals = Object.fromEntries(
  ['process', 'console', 'Buffer', 'setTimeout', 'clearTimeout', 'setInterval',
   'clearInterval', 'setImmediate', 'clearImmediate', 'URL', 'URLSearchParams',
   'fetch', 'crypto', 'TextEncoder', 'TextDecoder', 'AbortController', 'AbortSignal',
   'queueMicrotask', 'structuredClone', 'globalThis', '__dirname', '__filename']
    .map((name) => [name, 'readonly']))

export default [
  {
    files: ['src/**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 'latest', sourceType: 'module', globals: browserGlobals,
      parserOptions: { ecmaFeatures: { jsx: true } },
    },
    plugins: { react },
    rules: {
      'no-undef': 'error', 'react/jsx-no-undef': 'error', 'react/jsx-uses-vars': 'error',
      'no-use-before-define': ['error', { functions: false, classes: false, variables: true }],
    },
  },
  {
    files: ['backend/src/**/*.js'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: nodeGlobals },
    rules: {
      'no-undef': 'error',
      'no-use-before-define': ['error', { functions: false, classes: false, variables: true }],
    },
  },
]
