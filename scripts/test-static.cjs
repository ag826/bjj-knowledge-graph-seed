const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('../frontend/node_modules/typescript');
require.extensions['.ts'] = (module, filename) => {
  const source = fs.readFileSync(filename, 'utf8');
  const output = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true}});
  module._compile(output.outputText, filename);
};
const {staticApi} = require('../frontend/src/staticGraph.ts');
const data = require('../frontend/src/data/public-graph.json');
const ids = new Set(data.nodes.map(n => n.id));
assert.equal(ids.size, data.nodes.length);
for (const edge of data.edges) {
  assert(ids.has(edge.source)); assert(ids.has(edge.target));
}
const universe = staticApi('/api/graph/universe?limit=5000&edge_limit=25000');
assert.equal(universe.nodes.length, data.nodes.length);
assert.equal(universe.edges.length, data.edges.length);
assert.equal(universe.truncated, false);
const node = data.nodes.find(n => n.id === 'POS-CLOSED-GUARD');
assert(node);
assert.equal(staticApi('/api/graph/node/' + node.id).id, node.id);
assert(staticApi('/api/graph/search?q=Closed%20guard').some(n => n.id === node.id));
assert(staticApi('/api/graph/neighborhood/' + node.id + '?limit=60').nodes.length > 1);
assert(staticApi('/api/graph/relationships/' + node.id).length > 0);
assert(staticApi('/api/techniques?context=gi&limit=24').length > 0);
assert(staticApi('/api/positions?limit=40').length > 0);
assert(staticApi('/api/sources').length > 0);
const start = data.edges.find(e => e.type === 'AVAILABLE_FROM' &&
  data.nodes.some(n => n.id === e.target && n.label === 'Position') &&
  data.nodes.some(n => n.id === e.source && n.label === 'Technique'));
assert(start);
const result = staticApi('/api/paths/find', {start:start.target,target:start.source,max_depth:1,include_unverified:true});
assert(result.routes.length > 0);
assert.equal(result.routes[0].steps[0].technique.id, start.source);
console.log('Static graph checks passed.');
