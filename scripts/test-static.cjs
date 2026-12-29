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
const {edgePattern,edgeDescription}=require('../frontend/src/edgePattern.ts');
assert.equal(edgePattern({type:'RESULTS_IN',props:{outcome_stage:'follow_up'}}),'dashed');
assert.equal(edgePattern({type:'RESULTS_IN',props:{outcome_stage:'direct'}}),'solid');
assert.equal(edgePattern({type:'RESULTS_IN',props:{inferred:true,outcome_stage:'follow_up'}}),'dotted');
assert.match(edgeDescription({type:'RESULTS_IN',props:{condition:'After a pass',outcome_stage:'follow_up'}}),/Follow-up.*After a pass/);
const reactionRoute = staticApi('/api/paths/find', {
  start:'POS-CLOSED-GUARD', target:'TECH-WBC-011',
  reaction:'REACTION-GP-POST-THE-FREE-HAND', max_depth:1,
  context:'any', include_unverified:true
});
assert(reactionRoute.routes.length > 0, 'Expected hip bump / post / triangle branch');
assert(reactionRoute.routes.some(r=>r.steps[0].technique.id==='TECH-HIP-BUMP-SWEEP' &&
  r.steps[0].response.id==='TECH-WBC-011' &&
  r.steps[0].response_edge.trigger_technique_id==='TECH-HIP-BUMP-SWEEP'));
const strictReaction = staticApi('/api/paths/find', {
  start:'POS-CLOSED-GUARD', target:'TECH-WBC-011',
  reaction:'REACTION-GP-POST-THE-FREE-HAND', max_depth:1,
  context:'any', include_unverified:false
});
assert.equal(strictReaction.routes.length,0);
for (const e of data.edges.filter(e=>e.type==='RESPONDED_TO_BY' && e.props.trigger_technique_id)) {
  assert(data.edges.some(a=>a.source===e.props.trigger_technique_id && a.target===e.source &&
    ['HAS_DEFENSIVE_RESPONSE','ON_REACTION'].includes(a.type)), 'Missing scoped trigger');
  assert.equal(data.nodes.find(n=>n.id===e.target).label,'Technique');
  assert(e.props.condition && e.props.source_url);
}
console.log('Reaction branch checks passed.');
for (const [target, technique] of [
  ['POS-HALF-GUARD','TECH-BUTTERFLY-TO-HALF-GUARD'],
  ['POS-DEEP-HALF','TECH-BUTTERFLY-TO-DEEP-HALF']
]) {
  const r=staticApi('/api/paths/find',{start:'POS-BUTTERFLY-GUARD',target,
    context:'any',max_depth:1,include_unverified:true,mode:'alternatives'});
  // Check the underlying claims as well, since route results are capped.
  assert(data.edges.some(e=>e.source===technique&&e.target==='POS-BUTTERFLY-GUARD'&&e.type==='AVAILABLE_FROM'));
  assert(data.edges.some(e=>e.source===technique&&e.target===target&&e.type==='RESULTS_IN'&&e.props.source_url));
  assert(r.routes.length>0);
}
assert(data.edges.some(e=>e.source==='TECH-GP-GUILLOTINE-CHOKE'&&e.target==='TECH-GP-DARCE-CHOKE'&&e.type==='CHAINS_TO'));
assert(data.edges.some(e=>e.source==='TECH-GP-GUILLOTINE-CHOKE'&&e.target==='POS-RUBBER-GUARD'&&e.type==='AVAILABLE_FROM'));
console.log('Submission Searcher expansion checks passed.');
