'use strict';
// Regenerate the local browser demo from the three original fixtures.
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const samples = ['teaser','intro','slate'].map(name => ({
  name: name + '.json',
  probe: JSON.parse(fs.readFileSync(path.join(root, 'examples', name + '.json'), 'utf8'))
}));
fs.writeFileSync(path.join(root,'samples.js'), 'const samples = ' + JSON.stringify(samples,null,2) + ';\n');
