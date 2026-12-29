from app.ingest import load_data


def test_curriculum_followup_connections():
    nodes, edges = load_data()
    ids = {n["id"] for n in nodes}
    claims = {(e["source_id"], e["target_id"], e["type"]) for e in edges}
    expected = [
        ("TECH-ARM-DRAG", "TECH-GP-SINGLE-LEG-TAKEDOWN", "CHAINS_TO"),
        ("TECH-GP-SINGLE-LEG-TAKEDOWN", "TECH-GP-DOUBLE-LEG-TAKEDOWN", "CHAINS_TO"),
        ("TECH-GP-SNAP-DOWN", "TECH-GP-GUILLOTINE-CHOKE", "CHAINS_TO"),
        ("TECH-KIMURA-CLOSED-GUARD", "TECH-KIMURA-BACK-TAKE", "CHAINS_TO"),
        ("TECH-GP-ELBOW-KNEE-ESCAPE", "POS-HALF-GUARD", "RESULTS_IN"),
        ("TECH-KNEE-ON-BELLY-ESCAPE", "TECH-KNEE-ON-BELLY-SINGLE-LEG-ENTRY", "CHAINS_TO"),
        ("TECH-TRIANGLE-POSTURE-RECOVERY", "TECH-WBC-011", "COUNTERS"),
        ("TECH-ARMBAR-CLOSED-GUARD", "REACTION-GP-HITCHHIKER-ESCAPE", "HAS_DEFENSIVE_RESPONSE"),
        ("TECH-GP-LEG-DRAG-PASS", "OUTCOME-BACK-EXPOSURE", "RESULTS_IN"),
    ]
    assert all(a in ids and b in ids and (a, b, t) in claims for a, b, t in expected)
    assert all(e.get("source_url") for e in edges if e.get("source_ref") == "SRC-VEKSLER-BJJ-CURRICULUM")
