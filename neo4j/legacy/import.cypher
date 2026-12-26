// Copy nodes.csv, relationships.csv and sources.csv into Neo4j's import/ directory.
// Run schema.cypher first, then this file.
// Nodes are loaded as :Entity plus a domain label (Position, Technique, etc.).
LOAD CSV WITH HEADERS FROM 'file:///nodes.csv' AS row
MERGE (n:Entity {id: row.id})
SET n.name = row.name,
    n.category = row.category,
    n.description = row.description,
    n.applicability = row.applicability,
    n.source_id = row.source_id,
    n.verification_status = row.verification_status,
    n += apoc.map.clean({
      url: row.url, access_notes: row.access_notes,
      instructors: row.instructors, source_position: row.source_position,
      player_role: row.player_role, martial_art: row.martial_art,
      taxonomy_group: row.taxonomy_group
    }, [], [null, ''])
WITH n, row
CALL apoc.create.addLabels(n, [row.label]) YIELD node
RETURN count(node);

LOAD CSV WITH HEADERS FROM 'file:///relationships.csv' AS row
MATCH (a:Entity {id: row.source_id})
MATCH (b:Entity {id: row.target_id})
CALL apoc.create.relationship(a, row.type, {
  evidence: row.evidence,
  source_ref: row.source_ref,
  verification_status: row.verification_status,
  context: row.context,
  role: row.role
}, b) YIELD rel
RETURN count(rel);
