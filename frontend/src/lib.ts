export type Node = { id: string; name: string; label: string; category?: string; description?: string; applicability?: string; source_id?: string; source_url?: string; source_title?: string; source_locator?: string; verification_status?: string; instructors?: string; martial_art?: string };
export type Edge = { source: string; target: string; type: string; props: Record<string, string | number | boolean> };
export type Neighborhood = { center: string; nodes: Node[]; edges: Edge[] };
export type Relation = Edge & { neighbor: Node };
export const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
export async function api<T>(path: string, body?: unknown): Promise<T> {
  if (process.env.NEXT_PUBLIC_STATIC_GRAPH === '1') {
    const { staticApi } = await import('./staticGraph');
    return staticApi(path, body) as T;
  }
  const res = await fetch(API + path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error('The graph service could not complete this request.');
  return res.json();
}
export function edgeKey(e: Edge) { return String(e.props.claim_id || e.source + e.type + e.target); }
export { color } from './graphColors';
import { palette } from './graphColors';
export const categoryColors = Object.entries(palette);
