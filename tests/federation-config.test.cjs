const { test } = require('node:test');
const assert = require('node:assert/strict');
const makeConfig = require('../scripts/webpack.base.cjs');

test('React and shared runtime modules use Module Federation singletons', () => {
  const config = makeConfig({ dir: process.cwd(), name: 'test', exposes: {} });
  const shared = config.plugins[0].options.shared;
  for (const name of ['react', 'react-dom', 'react/jsx-runtime', 'react-dom/client', '@app/event-bus', '@app/shared-types']) {
    assert.equal(shared[name]?.singleton, true, name);
  }
  assert.equal(shared.react.requiredVersion, shared['react-dom'].requiredVersion);
});
