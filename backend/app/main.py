from __future__ import annotations
import os
import re
from contextlib import asynccontextmanager
from collections import deque
from typing import Literal
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from .ingest import driver_from_env
from .model import PUBLIC_LABELS, RELATIONS

STRUCTURAL = sorted(RELATIONS - {"DOCUMENTED_BY", "DOCUMENTS", "CLASSIFIED_AS", "ASSOCIATED_WITH_POSITION"})
DB = os.getenv("NEO4J_DATABASE", "neo4j")
driver = None

@asynccontextmanager
async def lifespan(app):
    global driver
    driver = driver_from_env()
    yield
    driver.close()

app = FastAPI(title="Grappling Graph", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"] + ([os.environ["WEB_ORIGIN"]] if os.getenv("WEB_ORIGIN") else []),
                   allow_methods=["GET", "POST"], allow_headers=["Content-Type"])

def query(cypher, **params):
    with driver.session(database=DB) as session:
        return [r.data() for r in session.run(cypher, **params)]

def public_node(n):
    return {**dict(n), "label": next((l for l in n.labels if l in PUBLIC_LABELS), "Entity")}

def node_projection(var):
    return f"{var} {{.*, label: head([l IN labels({var}) WHERE l IN $labels])}}"

def node_or_404(id):
    rows = query(f"MATCH (n:Entity {{id:$id}}) WHERE any(l IN labels(n) WHERE l IN $labels) RETURN {node_projection('n')} AS node",
                 id=id, labels=list(PUBLIC_LABELS))
    if not rows:
        raise HTTPException(404, "Node not found")
    return rows[0]["node"]

@app.get("/api/health")
def health():
    query("RETURN 1 AS ok")
    return {"status": "ok"}

@app.get("/api/graph/node/{node_id}")
def node(node_id: str):
    return node_or_404(node_id)

@app.get("/api/graph/relationships/{node_id}")
def relationships(node_id: str, limit: int = Query(100, ge=1, le=300)):
    node_or_404(node_id)
    rows = query(f"""
      MATCH (n:Entity {{id:$id}})-[r]-(m:Entity)
      WHERE type(r) IN $types AND any(l IN labels(m) WHERE l IN $labels)
      RETURN DISTINCT startNode(r).id AS source, endNode(r).id AS target,
        type(r) AS type, properties(r) AS props, {node_projection('m')} AS neighbor
      ORDER BY type, target LIMIT $limit
    """, id=node_id, types=list(RELATIONS), labels=list(PUBLIC_LABELS), limit=limit)
    return rows

@app.get("/api/graph/neighborhood/{node_id}")
def neighborhood(node_id: str, types: str | None = None, limit: int = Query(35, ge=1, le=100),
                 include_metadata: bool = False):
    center = node_or_404(node_id)
    selected = set(types.split(",")) & RELATIONS if types is not None else set(RELATIONS)
    if not include_metadata:
        selected &= set(STRUCTURAL)
    rows = query(f"""
      MATCH (n:Entity {{id:$id}})-[r]-(m:Entity)
      WHERE type(r) IN $types AND any(l IN labels(m) WHERE l IN $labels)
      RETURN DISTINCT startNode(r).id AS source, endNode(r).id AS target,
        type(r) AS type, properties(r) AS props, {node_projection('m')} AS neighbor
      ORDER BY type, target LIMIT $limit
    """, id=node_id, types=list(selected), labels=list(PUBLIC_LABELS), limit=limit)
    nodes = {center["id"]: center}
    edges = []
    for row in rows:
        neighbor = row.pop("neighbor")
        nodes[neighbor["id"]] = neighbor
        edges.append(row)
    return {"center": node_id, "nodes": list(nodes.values()), "edges": edges}

@app.get("/api/graph/search")
def search(q: str = Query("", max_length=100), limit: int = Query(20, ge=1, le=100), label: str = ""):
    return _search(q, limit, label)

def _search(q, limit, label=""):
    return [r["node"] for r in query(f"""
      MATCH (n:Entity) WHERE any(l IN labels(n) WHERE l IN $labels)
      AND ($label='' OR $label IN labels(n))
      AND (toLower(n.name) CONTAINS toLower($q) OR toLower(coalesce(n.canonical_name,'')) CONTAINS toLower($q)
      OR replace(replace(toLower(n.name),'-',''),' ','') CONTAINS $normalized
      OR toLower(coalesce(n.category,'')) CONTAINS toLower($q)
      OR toLower(coalesce(n.instructors,'')) CONTAINS toLower($q)
      OR EXISTS {{ MATCH (n)-[:ALIASED_AS]->(a:Alias) WHERE toLower(a.name) CONTAINS toLower($q) OR replace(replace(toLower(a.name),'-',''),' ','') CONTAINS $normalized }}
      OR EXISTS {{ MATCH (n)-[:DOCUMENTED_BY|DOCUMENTS]-(s:Source) WHERE toLower(s.name) CONTAINS toLower($q) }})
      RETURN {node_projection('n')} AS node
      ORDER BY CASE WHEN toLower(n.name)=toLower($q) THEN 0 ELSE 1 END, n.name LIMIT $limit
    """, q=q, normalized=re.sub(r"[\s-]+", "", q.lower()), labels=list(PUBLIC_LABELS), limit=limit, label=label)]

def catalogue(label, q, category, context, offset, limit):
    rows = query(f"""
      MATCH (n:{label}) WHERE toLower(n.name) CONTAINS toLower($q)
      AND ($category='' OR toLower(coalesce(n.category,''))=toLower($category))
      AND ($context='' OR n.applicability='both' OR n.applicability=$context)
      RETURN {node_projection('n')} AS node ORDER BY n.name SKIP $offset LIMIT $limit
    """, q=q, category=category, context=context, offset=offset, limit=limit, labels=list(PUBLIC_LABELS))
    return [r["node"] for r in rows]

@app.get("/api/techniques")
def techniques(q: str = "", category: str = "", context: str = "", position: str = "",
               instructor: str = "", source: str = "", difficulty: str = "",
               sort: Literal["name", "category"] = "name", offset: int = Query(0, ge=0),
               limit: int = Query(40, ge=1, le=100)):
    order = "n.name" if sort == "name" else "n.category, n.name"
    return [r["node"] for r in query(f"""
      MATCH (n:Technique)
      WHERE (toLower(n.name) CONTAINS toLower($q) OR EXISTS {{
        MATCH (n)-[:ALIASED_AS]->(a:Alias) WHERE toLower(a.name) CONTAINS toLower($q)
      }})
      AND ($category='' OR toLower(coalesce(n.category,''))=toLower($category))
      AND ($context='' OR n.applicability='both' OR n.applicability=$context)
      AND ($position='' OR EXISTS {{ MATCH (n)-[:AVAILABLE_FROM]->(p:Position {{id:$position}}) }})
      AND ($instructor='' OR toLower(coalesce(n.instructors,'')) CONTAINS toLower($instructor)
        OR EXISTS {{ MATCH (n)-[:DEMONSTRATED_BY]->(p:Person) WHERE toLower(p.name) CONTAINS toLower($instructor) }})
      AND ($source='' OR n.source_id=$source OR EXISTS {{
        MATCH (n)-[:DOCUMENTED_BY|DOCUMENTS]-(s:Source {{id:$source}})
      }})
      AND ($difficulty='' OR toLower(coalesce(n.difficulty,''))=toLower($difficulty))
      RETURN {node_projection('n')} AS node ORDER BY {order} SKIP $offset LIMIT $limit
    """, q=q, category=category, context=context, position=position, instructor=instructor,
        source=source, difficulty=difficulty, offset=offset, limit=limit, labels=list(PUBLIC_LABELS))]

@app.get("/api/positions")
def positions(q: str = "", context: str = "", offset: int = Query(0, ge=0), limit: int = Query(40, ge=1, le=100)):
    return catalogue("Position", q, "", context, offset, limit)

@app.get("/api/sources")
def sources():
    return catalogue("Source", "", "", "", 0, 100)

class PathRequest(BaseModel):
    start: str
    target: str
    reaction: str = ""
    context: Literal["any", "gi", "nogi"] = "any"
    mode: Literal["shortest", "personal", "defensive", "alternatives", "ruleset"] = "shortest"
    max_depth: int = Field(default=3, ge=1, le=6)
    excluded: list[str] = Field(default_factory=list, max_length=100)
    categories: list[str] = Field(default_factory=list, max_length=30)
    proficiency: dict[str, int] = Field(default_factory=dict)
    include_unverified: bool = False
    ruleset: str = ""
    version: str = ""
    age: str = ""
    belt: str = ""

def eligible_status(props, allow):
    return allow or (not props.get("inferred", False) and props.get("verification_status") in ("Reviewed", "Verified"))

def applicable(node, context):
    return context == "any" or node.get("applicability") in ("both", context)

def apply_reaction_rows(rows, branches, req):
    """Expand the first technique through the selected reaction, keeping trigger scope."""
    seen = set()
    for row in rows:
        tech = row["tech"]
        key = (tech["id"], row["start_edge"].get("claim_id"))
        if key in seen:
            continue
        seen.add(key)
        for branch in branches.get(tech["id"], []):
            response = branch["response"]
            if response["id"] in req.excluded or not applicable(response, req.context):
                continue
            # A constrained route must have verified legality for both techniques.
            if req.ruleset or req.mode == "ruleset":
                continue
            yield {**row, **branch}

def find_routes(req, expand, reaction_rows=None):
    """Bounded state search. Every step requires an actual start and result edge."""
    queue = deque([(req.start, [], frozenset([req.start]))])
    routes, visits = [], 0
    while queue and visits < 400 and len(routes) < 30:
        position, steps, seen = queue.popleft()
        visits += 1
        if len(steps) >= req.max_depth:
            continue
        rows = expand(position)
        if req.reaction and not steps:
            rows = apply_reaction_rows(rows, reaction_rows or {}, req)
        for row in rows:
            tech, start_edge, end, end_edge, legal, defenses = (row[k] for k in
                ("tech", "start_edge", "end", "end_edge", "legal", "defenses"))
            if tech["id"] in req.excluded or not applicable(tech, req.context) or (end is not None and not applicable(end, req.context)):
                continue
            if req.categories and tech.get("category", "").lower() not in [x.lower() for x in req.categories]:
                continue
            if not eligible_status(start_edge, req.include_unverified):
                continue
            if row.get("reaction") and not all(eligible_status(row[k], req.include_unverified)
                                                for k in ("reaction_edge", "response_edge")):
                continue
            extra = {k: row[k] for k in ("reaction", "response", "reaction_edge", "response_edge") if k in row}
            effective_tech = row.get("response") or tech
            if end is None:
                if effective_tech["id"] == req.target and not (req.ruleset or req.mode == "ruleset"):
                    routes.append(steps + [{"from": position, "technique": tech, "result": None,
                                           "start_evidence": start_edge, "result_evidence": {}, "defenses": defenses, **extra}])
                continue
            if end_edge.get("outcome_stage") == "follow_up":
                continue
            if not eligible_status(end_edge, req.include_unverified):
                continue
            if req.ruleset or req.mode == "ruleset":
                if not req.ruleset or not req.version or not req.age or not req.belt or req.context == "any":
                    continue
                if not any(l.get("ruleset") == req.ruleset and l.get("version") == req.version
                           and l.get("age") == req.age and l.get("belt") == req.belt
                           and l.get("division") == req.context and l.get("status") == "Permitted"
                           and l.get("verification_status") == "Verified" for l in legal):
                    continue
            step = {"from": position, "technique": tech, "result": end, "start_evidence": start_edge,
                    "result_evidence": end_edge, "defenses": defenses, **extra}
            new_steps = steps + [step]
            if end["id"] == req.target or effective_tech["id"] == req.target:
                routes.append(new_steps)
            if end["id"] not in seen and end.get("label") == "Position":
                queue.append((end["id"], new_steps, seen | {end["id"]}))
    def rank(steps):
        if req.mode == "personal":
            return (-sum(max(0, min(7, req.proficiency.get(s["technique"]["id"], 1))) for s in steps) / len(steps), len(steps))
        if req.mode == "defensive":
            return (-sum(bool(s["defenses"]) for s in steps) / len(steps), len(steps))
        return (len(steps),)
    routes.sort(key=rank)
    unique, seen_routes = [], set()
    for route in routes:
        signature = tuple((s["technique"]["id"], (s.get("response") or {}).get("id"), (s["result"] or {}).get("id")) for s in route)
        if signature not in seen_routes:
            seen_routes.add(signature)
            unique.append(route)
    routes = unique
    return [{"transitions": len(r), "steps": r} for r in routes[:(5 if req.mode == "alternatives" else 3)]]

@app.post("/api/paths/find")
def paths(req: PathRequest):
    start = node_or_404(req.start)
    node_or_404(req.target)
    if start["label"] != "Position":
        raise HTTPException(422, "Start must be a position")
    cache = {}
    def expand(id):
        if id not in cache:
            cache[id] = query(f"""
              MATCH (t:Technique)-[a:AVAILABLE_FROM]->(:Position {{id:$id}})
              OPTIONAL MATCH (t)-[b:RESULTS_IN]->(e:Entity)
              WHERE e:Position OR e:Outcome
              OPTIONAL MATCH (t)-[l:PERMITTED_UNDER]->(rule:Entity)
              OPTIONAL MATCH (t)-[:HAS_DEFENSIVE_RESPONSE|DEFENDED_BY]->(d:Entity)
              RETURN {node_projection('t')} AS tech, properties(a) AS start_edge,
                CASE WHEN e IS NULL THEN null ELSE {node_projection('e')} END AS end, coalesce(properties(b), {{}}) AS end_edge,
                collect(DISTINCT properties(l)) AS legal, collect(DISTINCT {node_projection('d')}) AS defenses
              LIMIT 200
            """, id=id, labels=list(PUBLIC_LABELS))
        return cache[id]
    reaction_rows = {}
    if req.reaction:
        reaction = node_or_404(req.reaction)
        if reaction["label"] != "OpponentReaction":
            raise HTTPException(422, "Reaction must be an opponent reaction")
        rows = query(f"""
          MATCH (r:OpponentReaction {{id:$reaction}})
          MATCH (t:Technique)-[a:HAS_DEFENSIVE_RESPONSE|ON_REACTION]->(r)
          MATCH (r)-[b:RESPONDED_TO_BY]->(response:Technique)
          OPTIONAL MATCH (response)-[c:RESULTS_IN]->(end:Entity)
          WHERE end:Position OR end:Outcome
          RETURN t.id AS trigger, {node_projection('r')} AS reaction,
            properties(a) AS reaction_edge, properties(b) AS response_edge,
            {node_projection('response')} AS response,
            CASE WHEN end IS NULL THEN null ELSE {node_projection('end')} END AS end,
            coalesce(properties(c), {{}}) AS end_edge
        """, reaction=req.reaction, labels=list(PUBLIC_LABELS))
        origins = {row["trigger"] for row in rows}
        for row in rows:
            scope = row["response_edge"].get("trigger_technique_id")
            if (scope and scope != row["trigger"]) or (not scope and len(origins) != 1):
                continue
            reaction_rows.setdefault(row["trigger"], []).append(row)
    return {"routes": find_routes(req, expand, reaction_rows), "note": "Routes use documented start and result edges. Legality requires an exact verified division match."}

@app.get("/api/graph/universe")
def universe(limit: int = Query(2000, ge=1, le=5000),
             edge_limit: int = Query(12000, ge=1, le=25000)):
    """Return a bounded overview of actual public graph entities and claims."""
    labels = list(PUBLIC_LABELS)
    total = query("""
      MATCH (n:Entity) WHERE any(l IN labels(n) WHERE l IN $labels)
      RETURN count(n) AS count
    """, labels=labels)[0]["count"]
    nodes = [r["node"] for r in query(f"""
      MATCH (n:Entity) WHERE any(l IN labels(n) WHERE l IN $labels)
      RETURN {node_projection('n')} AS node ORDER BY n.id LIMIT $limit
    """, labels=labels, limit=limit)]
    ids = [n["id"] for n in nodes]
    rows = query("""
      MATCH (a:Entity)-[r]->(b:Entity)
      WHERE a.id IN $ids AND b.id IN $ids AND type(r) IN $types
      RETURN a.id AS source, b.id AS target, type(r) AS type, properties(r) AS props
      ORDER BY source, target, type LIMIT $limit
    """, ids=ids, types=list(RELATIONS), limit=edge_limit + 1)
    truncated = len(rows) > edge_limit
    return {"nodes": nodes, "edges": rows[:edge_limit], "total_nodes": total,
            "truncated": total > len(nodes) or truncated}
