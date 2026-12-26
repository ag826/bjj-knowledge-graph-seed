"""Opt-in checks against a running Neo4j instance containing the imported graph."""
import os
import pytest
from fastapi.testclient import TestClient
from app.ingest import driver_from_env, load_data, import_graph
from app.main import app

pytestmark = pytest.mark.skipif(os.getenv("RUN_NEO4J_TESTS") != "1", reason="Requires local Neo4j")

def test_repeat_import_and_api():
    nodes, edges = load_data()
    with driver_from_env() as driver:
        def counts():
            with driver.session(database=os.getenv("NEO4J_DATABASE", "neo4j")) as s:
                return (s.run("MATCH (n:Entity) RETURN count(n) AS c").single()["c"],
                        s.run("MATCH (:Entity)-[r]->(:Entity) RETURN count(r) AS c").single()["c"])
        db = os.getenv("NEO4J_DATABASE", "neo4j")
        import_graph(driver, nodes, edges, db)
        first = counts()
        import_graph(driver, nodes, edges, db)
        assert counts() == first
    with TestClient(app) as c:
        for path in ("/api/health", "/api/graph/node/POS-CLOSED-GUARD",
                     "/api/graph/neighborhood/POS-CLOSED-GUARD",
                     "/api/graph/relationships/POS-CLOSED-GUARD",
                     "/api/techniques?category=Submission&limit=5", "/api/sources"):
            assert c.get(path).status_code == 200
        assert any(n["id"] == "POS-CLOSED-GUARD" for n in c.get("/api/graph/search?q=full%20guard").json())
        assert c.get("/api/techniques?source=SRC-WBC&limit=5").status_code == 200
        r = c.post("/api/paths/find", json={"start":"POS-CLOSED-GUARD", "target":"POS-MOUNT"})
        assert r.status_code == 200 and r.json()["routes"]
        r = c.post("/api/paths/find", json={"start":"POS-MOUNT", "target":"TECH-WBC-006", "include_unverified":True})
        assert r.status_code == 200 and r.json()["routes"]
        r = c.post("/api/paths/find", json={"start":"POS-CLOSED-GUARD", "target":"POS-MOUNT",
                  "mode":"ruleset", "ruleset":"IBJJF", "version":"6", "age":"adult", "belt":"white", "context":"gi"})
        assert r.status_code == 200 and not r.json()["routes"]
