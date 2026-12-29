"""Audit every public snapshot record. Source mentions are leads, not proof."""
import argparse
import collections
import json
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--check-urls', action='store_true')
parser.add_argument('--output', type=Path, default=ROOT / 'docs/validation/public-graph-audit.json')
args = parser.parse_args()
data = json.loads((ROOT / 'frontend/src/data/public-graph.json').read_text())
nodes, edges = data['nodes'], data['edges']
by_id = {n['id']: n for n in nodes}

def norm(text):
    return ' '.join(re.findall(r'[^\W_]+', unicodedata.normalize('NFKD', str(text)).casefold()))

class PageText(HTMLParser):
    def __init__(self):
        super().__init__()
        self.skip = 0
        self.parts = []
    def handle_starttag(self, tag, attrs):
        if tag in ('script', 'style', 'noscript'):
            self.skip += 1
    def handle_endtag(self, tag):
        if tag in ('script', 'style', 'noscript') and self.skip:
            self.skip -= 1
    def handle_data(self, text):
        if not self.skip:
            self.parts.append(text)

urls = sorted({e['props'].get('source_url') for e in edges if e['props'].get('source_url')} |
              {n.get('source_url') for n in nodes if n.get('source_url')})
pages, source_checks = {}, {}
for url in urls:
    if not args.check_urls:
        source_checks[url] = {'status': 'not_checked'}
        continue
    try:
        parsed = urllib.parse.urlparse(url)
        if parsed.scheme not in ('http', 'https'):
            raise ValueError('Unsupported URL scheme')
        request = urllib.request.Request(url, headers={'User-Agent': 'GrapplingGraphReferenceAudit/1.0'})
        with urllib.request.urlopen(request, timeout=15) as response:
            raw = response.read(5_000_001)
            if len(raw) > 5_000_000:
                raise ValueError('Page exceeds size limit')
            html = PageText()
            html.feed(raw.decode(response.headers.get_content_charset() or 'utf-8', errors='replace'))
            pages[url] = ' ' + norm(' '.join(html.parts)) + ' '
            source_checks[url] = {'status': 'accessible', 'http': response.status,
                                  'final_url': response.geturl()}
    except (OSError, ValueError, urllib.error.URLError) as exc:
        source_checks[url] = {'status': 'unavailable', 'error': str(exc)[:180]}
    time.sleep(.35)

expected = {
    'AVAILABLE_FROM': ({'Technique'}, {'Position'}),
    'RESULTS_IN': ({'Technique'}, {'Position', 'Outcome'}),
    'CLASSIFIED_AS': ({'Technique'}, {'TechniqueCategory'}),
    'ASSOCIATED_WITH_POSITION': ({'Technique'}, {'Position'}),
    'CHAINS_TO': ({'Technique'}, {'Technique'}),
    'COUNTERS': ({'Technique'}, {'Technique'}),
    'DOCUMENTED_BY': (None, {'Source'}),
    'DOCUMENTS': ({'Source'}, None),
    'HAS_BRANCH': ({'Technique'}, {'DecisionBranch'}),
    'HAS_DEFENSIVE_RESPONSE': ({'Technique'}, {'OpponentReaction'}),
    'HAS_RESOURCE': (None, {'Source'}),
    'OFFERS_SUBMISSION': ({'Position'}, {'Technique'}),
    'ON_REACTION': ({'DecisionBranch'}, {'OpponentReaction'}),
    'RESPONDED_TO_BY': ({'OpponentReaction'}, {'Technique'}),
    'SHARES_TECHNIQUE_FAMILY': ({'Technique'}, {'Technique'}),
    'SUBCATEGORY_OF': ({'TechniqueCategory'}, {'TechniqueCategory'}),
    'SUBPOSITION_OF': ({'Position'}, {'Position'}),
    'TRANSITIONS_TO': ({'Position'}, {'Position'}),
    'CORRESPONDS_TO': (None, None),
    'SUPPORTED_IN': (None, None),
}
node_issues = collections.defaultdict(list)
names = collections.defaultdict(list)
for n in nodes:
    names[(n.get('label'), norm(n.get('name', '')))].append(n['id'])
for ids in names.values():
    if len(ids) > 1:
        for id in ids:
            node_issues[id].append('duplicate_display_name')
node_rows = []
for n in nodes:
    flags = list(node_issues[n['id']])
    if not n.get('id') or not n.get('name') or not n.get('label'):
        flags.append('missing_identity')
    if n.get('applicability') not in ('gi','nogi','both'):
        flags.append('context_unclassified')
    if n.get('label') in ('Technique','Position') and not n.get('source_id'):
        flags.append('missing_source_id')
    if n.get('label') in ('Technique','Position') and not n.get('source_url'):
        flags.append('missing_source_url')
    url = n.get('source_url')
    status = source_checks.get(url, {}).get('status', 'missing')
    mention = None
    if url in pages:
        candidates = [n.get('name','').split(' (')[0], n.get('canonical_name','')]
        aliases = n.get('alternate_names', [])
        if isinstance(aliases, list):
            candidates += aliases
        mention = any(len(norm(v)) >= 4 and (' ' + norm(v) + ' ') in pages[url] for v in candidates if v)
        if not mention:
            flags.append('name_not_found_on_page')
    if status == 'unavailable':
        flags.append('source_unavailable')
    context = n.get('applicability')
    node_rows.append({'id': n['id'], 'name': n.get('name'), 'label': n.get('label'),
                      'applicability': context, 'views': [c for c in ('gi','nogi') if context in (c,'both')],
                      'source_url': url, 'source_status': status, 'name_mentioned': mention, 'flags': flags})

edge_rows = []
claim_ids = collections.Counter(e['props'].get('claim_id') for e in edges)
for e in edges:
    p = e['props']
    a, b = by_id.get(e['source']), by_id.get(e['target'])
    flags = []
    if not a or not b:
        flags.append('missing_endpoint')
    if e['source'] == e['target']:
        flags.append('self_edge')
    if not p.get('claim_id') or claim_ids[p.get('claim_id')] > 1:
        flags.append('missing_or_duplicate_claim_id')
    if e['type'] not in expected:
        flags.append('unknown_relation_type')
    elif a and b:
        left, right = expected[e['type']]
        if (left and a['label'] not in left) or (right and b['label'] not in right):
            flags.append('unexpected_endpoint_labels')
    if not p.get('source_url') or not p.get('source_ref') or not p.get('source_locator'):
        flags.append('incomplete_provenance')
    if p.get('inferred') or p.get('verification_status') in ('inferred','taxonomy_seed'):
        flags.append('inferred_or_taxonomy')
    if p.get('verification_status') not in ('Reviewed','Verified'):
        flags.append('not_reviewed')
    if a and b and p.get('context') in ('gi','nogi'):
        opposite = 'nogi' if p['context'] == 'gi' else 'gi'
        if opposite in (a.get('applicability'), b.get('applicability')):
            flags.append('context_conflict')
    via = p.get('via_technique')
    if via and (via not in by_id or by_id[via]['label'] != 'Technique'):
        flags.append('invalid_via_technique')
    url = p.get('source_url')
    status = source_checks.get(url, {}).get('status', 'missing')
    mention = {}
    if url in pages and a and b:
        # Exact normalized name or explicitly supplied alternate name. A match
        # never establishes the direction or truth of a relationship.
        for role, n in [('source', a), ('target', b)]:
            aliases = n.get('alternate_names', [])
            if not isinstance(aliases, list):
                aliases = []
            candidates = [n.get('name','').split(' (')[0], n.get('canonical_name',''), *aliases]
            mention[role] = any(len(norm(v)) >= 4 and (' ' + norm(v) + ' ') in pages[url]
                                for v in candidates if v)
    if status == 'unavailable':
        flags.append('source_unavailable')
    if status == 'accessible' and mention and not all(mention.values()):
        flags.append('endpoint_not_found_on_page')
    edge_rows.append({'claim_id': p.get('claim_id'), 'source': e['source'], 'target': e['target'],
                      'type': e['type'], 'context': p.get('context'), 'source_url': url,
                      'locator': p.get('source_locator'), 'source_status': status,
                      'endpoint_mentions': mention,
                      'views': [c for c in ('gi','nogi') if a and b and
                                a.get('applicability') in (c,'both') and b.get('applicability') in (c,'both') and
                                p.get('context') in (c,'both','all',None,'')], 'flags': flags})
# Mirror the default graph-context filter, including connected unclassified
# records. Other UI category and relationship toggles are applied separately.
def matches(value, context):
    normalized = re.sub(r'[\s_-]+', '', str(value or '').lower())
    kind = normalized if normalized in ('gi', 'nogi') else (
        'both' if normalized in ('both', 'all') else 'unclassified')
    return kind in (context, 'both', 'unclassified')

for row in node_rows + edge_rows:
    row['views'] = []
for context in ('gi', 'nogi'):
    allowed = {n['id'] for n in nodes if matches(n.get('applicability'), context)}
    visible_edges = [i for i,e in enumerate(edges) if e['source'] in allowed and e['target'] in allowed
                     and matches(e['props'].get('context'), context)]
    connected = {id for i in visible_edges for id in (edges[i]['source'], edges[i]['target'])}
    for i,n in enumerate(nodes):
        if n['id'] in allowed and (n.get('applicability') in ('gi','nogi','both','all') or n['id'] in connected):
            node_rows[i]['views'].append(context)
    for i in visible_edges:
        edge_rows[i]['views'].append(context)

report = {
    'scope': 'Public snapshot, including shared nodes. Gi and No-Gi views overlap.',
    'limitations': [
        'Structural and metadata checks cover every record. They do not establish technical correctness.',
        'Page accessibility and endpoint mentions do not prove a relationship, its direction, or its applicability.',
        'Reviewed is a stored label, not an independent verification. Each claim needs source-level review.',
        'View counts include connected unclassified entries, before other UI filters.',
        'No inferred relationship is promoted to verified by this audit.'
    ],
    'summary': {'nodes': len(nodes), 'edges': len(edges),
                'visible_by_default_context': {c: {
                    'nodes': sum(c in n['views'] for n in node_rows),
                    'edges': sum(c in e['views'] for e in edge_rows)
                } for c in ('gi','nogi')},
                'nodes_by_applicability': dict(collections.Counter(n.get('applicability','missing') for n in nodes)),
                'edges_by_context': dict(collections.Counter(e['props'].get('context','missing') for e in edges)),
                'node_flags': dict(collections.Counter(f for n in node_rows for f in n['flags'])),
                'edge_flags': dict(collections.Counter(f for e in edge_rows for f in e['flags'])),
                'source_status': dict(collections.Counter(s['status'] for s in source_checks.values()))},
    'sources': source_checks, 'nodes': node_rows, 'edges': edge_rows
}
args.output.parent.mkdir(parents=True, exist_ok=True)
args.output.write_text(json.dumps(report, ensure_ascii=False, indent=2) + '\n')
print(json.dumps(report['summary'], indent=2))
