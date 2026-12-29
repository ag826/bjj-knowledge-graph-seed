"""Review degree-one nodes in the bundled graph and tactical/context views."""
import collections
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
data = json.loads((root / 'frontend/src/data/public-graph.json').read_text())
nodes = {n['id']: n for n in data['nodes']}
edges = data['edges']
metadata = {'DOCUMENTS','DOCUMENTED_BY','CLASSIFIED_AS','ASSOCIATED_WITH_POSITION',
            'ALIASED_AS','DEMONSTRATED_BY','HAS_RESOURCE','PERMITTED_UNDER',
            'SUPPORTED_IN','SUBCATEGORY_OF','CORRESPONDS_TO','SHARES_TECHNIQUE_FAMILY'}

def context_match(value, context):
    v = str(value or '').lower().replace('-', '').replace('_', '').replace(' ', '')
    return v == context or v in ('both', 'all') or v not in ('gi', 'nogi')

def review(mode, ids, links):
    neighbors = collections.defaultdict(set)
    claims = collections.defaultdict(list)
    for e in links:
        a, b = e['source'], e['target']
        if a == b or a not in ids or b not in ids:
            continue
        neighbors[a].add(b); neighbors[b].add(a)
        claims[a].append(e); claims[b].append(e)
    leaves = []
    for id in sorted(ids, key=lambda k: (nodes[k]['label'], nodes[k]['name'])):
        if len(neighbors[id]) != 1:
            continue
        n = nodes[id]
        other = next(iter(neighbors[id]))
        label = n['label']
        if label in ('Source', 'TechniqueCategory'):
            action = 'Likely a legitimate reference/taxonomy leaf. Review provenance; no tactical edge is required.'
            priority = 'low'
        elif label == 'Position':
            action = 'Review documented entries, exits or options for this position. A broad parent alone gives little tactical context.'
            priority = 'high'
        elif label == 'Technique':
            types = {e['type'] for e in claims[id]}
            missing = [t for t in ('AVAILABLE_FROM','RESULTS_IN') if t not in types]
            action = ('Check source for ' + ', '.join(missing) + '. A submission may end in an outcome rather than a position.'
                      if missing else 'Check the existing start and result evidence before adding links.')
            priority = 'high'
        elif label == 'OpponentReaction':
            action = 'Review whether the reaction has a documented response or alternative. Keep it as a leaf if no source supports one.'
            priority = 'medium'
        else:
            action = 'Review whether this is a natural endpoint or a missing connection.'
            priority = 'medium'
        leaves.append({'id':id,'name':n['name'],'label':label,'neighbor':other,
                       'neighbor_name':nodes[other]['name'],'priority':priority,'review':action,
                       'claims':[{'claim_id':e['props'].get('claim_id'),'type':e['type'],
                                  'source':e['source'],'target':e['target'],
                                  'status':e['props'].get('verification_status'),
                                  'source_url':e['props'].get('source_url'),
                                  'locator':e['props'].get('source_locator')} for e in claims[id]]})
    return {'nodes':len(ids),'isolated':sum(not neighbors[id] for id in ids),
            'leaf_count':len(leaves),'leaves':leaves}

result = {'definition':'Leaf means one distinct other neighbor, ignoring direction, parallel claims and self-links.',
          'limitations':'Priorities are structural review recommendations, not independent confirmation of missing relationships. No data is changed.',
          'full':review('full',set(nodes),edges)}
tactical = [e for e in edges if e['type'] not in metadata and e['props'].get('extraction_method') != 'taxonomy_mapping']
result['tactical'] = review('tactical',set(nodes),tactical)
for context in ('gi','nogi'):
    ids = {id for id,n in nodes.items() if context_match(n.get('applicability'),context)}
    links = [e for e in tactical if e['source'] in ids and e['target'] in ids
             and context_match(e['props'].get('context'),context)]
    connected = {id for e in links for id in (e['source'],e['target'])}
    # The UI hides unclassified nodes with no surviving connection.
    ids = {id for id in ids if nodes[id].get('applicability') in ('gi','nogi','both','all') or id in connected}
    result[context + '_tactical'] = review(context,ids,links)

out = root / 'docs/validation'
out.mkdir(parents=True,exist_ok=True)
(out / 'leaf-review.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
lines = ['# Leaf node review', '', result['definition'], '', result['limitations'], '']
for mode in ('full','tactical','gi_tactical','nogi_tactical'):
    r = result[mode]
    lines += [f'## {mode.replace("_"," ").title()}', '',
              f"{r['leaf_count']} leaves; {r['isolated']} isolated nodes.", '']
    for n in r['leaves']:
        types = ', '.join(sorted({c['type'] for c in n['claims']}))
        lines.append(f"- **{n['name']}** ({n['id']}) — {types} with {n['neighbor_name']}. {n['review']}")
    lines.append('')
(out / 'leaf-review.md').write_text('\n'.join(lines)+'\n')
for mode in ('full','tactical','gi_tactical','nogi_tactical'):
    r=result[mode]
    print(mode, r['leaf_count'], 'leaves,',r['isolated'],'isolated')
