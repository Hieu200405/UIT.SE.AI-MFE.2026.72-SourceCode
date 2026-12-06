const config = require('../../scripts/webpack.base.cjs')({ dir: __dirname, name: 'host' });

config.module.rules.push(
  { test: /\.svg$/, type: 'asset/inline' },
  { test: /\.(webp|woff2|ttf)$/, type: 'asset/resource' },
);

module.exports = config;
