// APOC-free import: run schema.cypher first.
// Nodes
LOAD CSV WITH HEADERS FROM 'file:///nodes.csv' AS row
CALL {
  WITH row
  MERGE (n:Entity {id: row.id})
  SET n.name=row.name, n.category=row.category, n.description=row.description,
      n.applicability=row.applicability, n.source_id=row.source_id,
      n.verification_status=row.verification_status
  FOREACH (_ IN CASE WHEN row.label='Position' THEN [1] ELSE [] END | SET n:Position)
  FOREACH (_ IN CASE WHEN row.label='Technique' THEN [1] ELSE [] END | SET n:Technique)
  FOREACH (_ IN CASE WHEN row.label='TechniqueCategory' THEN [1] ELSE [] END | SET n:TechniqueCategory)
  FOREACH (_ IN CASE WHEN row.label='Source' THEN [1] ELSE [] END | SET n:Source)
}
IN TRANSACTIONS OF 500 ROWS;

// Relationships: relationship types are fixed in this seed and loaded separately.

LOAD CSV WITH HEADERS FROM 'file:///relationships.csv' AS row
WITH row WHERE row.type = 'ASSOCIATED_WITH_POSITION'
MATCH (a:Entity {id: row.source_id})
MATCH (b:Entity {id: row.target_id})
MERGE (a)-[r:ASSOCIATED_WITH_POSITION]->(b)
SET r.evidence=row.evidence, r.source_ref=row.source_ref,
    r.verification_status=row.verification_status, r.context=row.context, r.role=row.role;

LOAD CSV WITH HEADERS FROM 'file:///relationships.csv' AS row
WITH row WHERE row.type = 'AVAILABLE_FROM'
MATCH (a:Entity {id: row.source_id})
MATCH (b:Entity {id: row.target_id})
MERGE (a)-[r:AVAILABLE_FROM]->(b)
SET r.evidence=row.evidence, r.source_ref=row.source_ref,
    r.verification_status=row.verification_status, r.context=row.context, r.role=row.role;

LOAD CSV WITH HEADERS FROM 'file:///relationships.csv' AS row
WITH row WHERE row.type = 'CLASSIFIED_AS'
MATCH (a:Entity {id: row.source_id})
MATCH (b:Entity {id: row.target_id})
MERGE (a)-[r:CLASSIFIED_AS]->(b)
SET r.evidence=row.evidence, r.source_ref=row.source_ref,
    r.verification_status=row.verification_status, r.context=row.context, r.role=row.role;

LOAD CSV WITH HEADERS FROM 'file:///relationships.csv' AS row
WITH row WHERE row.type = 'DOCUMENTS'
MATCH (a:Entity {id: row.source_id})
MATCH (b:Entity {id: row.target_id})
MERGE (a)-[r:DOCUMENTS]->(b)
SET r.evidence=row.evidence, r.source_ref=row.source_ref,
    r.verification_status=row.verification_status, r.context=row.context, r.role=row.role;
