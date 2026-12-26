import type { Node, Edge } from './lib';

export type GraphContext = 'all' | 'gi' | 'nogi';
type Classification = 'both' | 'gi' | 'nogi' | 'unclassified';

function classify(value: unknown): Classification {
  if (typeof value !== 'string') return 'unclassified';
  const normalized = value.toLowerCase().replace(/[\s_-]+/g, '');
  if (normalized === 'gi') return 'gi';
  if (normalized === 'nogi') return 'nogi';
  if (normalized === 'both' || normalized === 'all') return 'both';
  return 'unclassified';
}

export function filterGraphContext<T extends {nodes: Node[]; edges: Edge[]}>(
  data: T, context: GraphContext, includeUnclassified: boolean
): T {
  if (context === 'all') return data;
  const matches = (value: unknown) => {
    const kind = classify(value);
    return kind === 'both' || kind === context || (kind === 'unclassified' && includeUnclassified);
  };
  const allowed = new Set(data.nodes.filter(n => matches(n.applicability)).map(n => n.id));
  const edges = data.edges.filter(e => allowed.has(e.source) && allowed.has(e.target) && (e.props.context == null || e.props.context === '' || matches(e.props.context)));
  const connected = new Set(edges.flatMap(e => [e.source, e.target]));
  // Keep matching classified nodes even when isolated. Unclassified reference
  // nodes appear only when they have a surviving connection.
  const nodes = data.nodes.filter(n => allowed.has(n.id) &&
    (classify(n.applicability) !== 'unclassified' || connected.has(n.id)));
  return {...data, nodes, edges};
}
