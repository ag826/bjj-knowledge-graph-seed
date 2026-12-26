"""Build the small, manually source-located supplement. No page scraping."""
import csv
import json
from pathlib import Path

root = Path(__file__).resolve().parents[1]
base = "https://jiujitsuauthority.com/grapplepedia/"
nodes, edges = [], []

def node(id, label, name, category, description, url, locator, applicability="unknown"):
    nodes.append(dict(id=id, label=label, name=name, canonical_name=name, category=category,
                      description=description, applicability=applicability, source_id="SRC-GRAPPLEPEDIA",
                      source_url=url, source_title="Grapplepedia", source_locator=locator,
                      extraction_method="manual_public_page", confidence=0.8,
                      verification_status="Reviewed", reviewer="manual source review",
                      martial_art="BJJ"))

def edge(a, b, kind, url, locator, evidence, inferred=False, context="both"):
    edges.append(dict(source_id=a, target_id=b, type=kind, source_ref="SRC-GRAPPLEPEDIA",
                      source_url=url, source_title="Grapplepedia", source_locator=locator,
                      extraction_method="manual_public_page", confidence=0.6 if inferred else 0.8,
                      reviewer="manual source review", verification_status="Unverified" if inferred else "Reviewed",
                      inferred=inferred, evidence=evidence, context=context))

closed = base + "positions/closed-guard/"
tri = base + "techniques/triangle-choke/"
arm = base + "techniques/armbar-from-closed-guard/"
kim = base + "techniques/kimura/"
node("TECH-ARMBAR-CLOSED-GUARD", "Technique", "Armbar from closed guard", "Submission",
     "A straight arm lock entered from the bottom of closed guard.", arm, "Introduction and start state", "both")
node("TECH-KIMURA-CLOSED-GUARD", "Technique", "Kimura from closed guard", "Submission",
     "A bent-arm shoulder lock applied from closed guard.", kim, "Introduction and start state", "both")
node("TECH-HIP-BUMP-SWEEP", "Technique", "Hip bump sweep", "Sweep",
     "A sit-up sweep from closed guard that can bring the guard player to mount.",
     closed, "Sweeps: Hip Bump Sweep", "unknown")
node("TECH-OMOPLATA-CLOSED-GUARD", "Technique", "Omoplata from closed guard", "Submission",
     "A shoulder lock using the legs, with a possible sweep continuation.",
     closed, "Submissions: Omoplata", "unknown")
node("TECH-OMOPLATA-SWEEP", "Technique", "Omoplata sweep", "Sweep",
     "A sweep continuation when the omoplata does not produce a submission.",
     closed, "Submissions: Omoplata", "unknown")
node("OUTCOME-SUBMISSION", "Outcome", "Submission finish", "Outcome",
     "The submission ends the match.", tri, "Start and end state")
node("REACTION-POSTURE-STACK", "OpponentReaction", "Posture and stack", "Defensive reaction",
     "The opponent postures and stacks before the triangle closes.", tri, "How opponents counter it")
node("REACTION-STACK-ARMBAR", "OpponentReaction", "Stack before the angle", "Defensive reaction",
     "The opponent stacks before the armbar angle is established.", arm, "How opponents counter it")
node("REACTION-NO-TAP-OMOPLATA", "OpponentReaction", "Opponent does not submit", "Defensive reaction",
     "The omoplata does not produce a submission.", closed, "Submissions: Omoplata")
node("BRANCH-OMOPLATA-SWEEP", "DecisionBranch", "Omoplata without a finish", "Conditional branch",
     "When the submission does not finish, a sweep is one possible continuation.",
     closed, "Submissions: Omoplata")
for tid, cat, url in [
    ("TECH-ARMBAR-CLOSED-GUARD", "CAT-SUBMISSION", arm),
    ("TECH-KIMURA-CLOSED-GUARD", "CAT-SUBMISSION", kim),
    ("TECH-HIP-BUMP-SWEEP", "CAT-SWEEP", closed),
    ("TECH-OMOPLATA-CLOSED-GUARD", "CAT-SUBMISSION", closed),
    ("TECH-OMOPLATA-SWEEP", "CAT-SWEEP", closed),
]:
    edge(tid, cat, "CLASSIFIED_AS", url, "Technique classification", "Category shown on public source page")
for tid, url in [("TECH-ARMBAR-CLOSED-GUARD", arm), ("TECH-KIMURA-CLOSED-GUARD", kim),
                 ("TECH-HIP-BUMP-SWEEP", closed), ("TECH-OMOPLATA-CLOSED-GUARD", closed)]:
    edge(tid, "POS-CLOSED-GUARD", "AVAILABLE_FROM", url, "Closed guard start / submissions and sweeps",
         "Listed from closed guard")
for tid, url in [("TECH-ARMBAR-CLOSED-GUARD", arm), ("TECH-KIMURA-CLOSED-GUARD", kim),
                 ("TECH-WBC-011", tri)]:
    edge(tid, "OUTCOME-SUBMISSION", "RESULTS_IN", url, "Start and end state", "Submission ends match")
edge("TECH-WBC-011", "POS-CLOSED-GUARD", "AVAILABLE_FROM", tri, "Start state", "Triangle starts from closed guard")
edge("TECH-HIP-BUMP-SWEEP", "POS-MOUNT", "RESULTS_IN", closed, "Sweeps: Hip Bump Sweep",
     "Sweep can roll opponent into mount")
edge("TECH-WBC-011", "REACTION-POSTURE-STACK", "HAS_DEFENSIVE_RESPONSE", tri,
     "How opponents counter it", "Posture and stack before lock closes")
edge("TECH-ARMBAR-CLOSED-GUARD", "REACTION-STACK-ARMBAR", "HAS_DEFENSIVE_RESPONSE", arm,
     "How opponents counter it", "Stack before angle is cut")
edge("TECH-OMOPLATA-CLOSED-GUARD", "BRANCH-OMOPLATA-SWEEP", "HAS_BRANCH", closed,
     "Submissions: Omoplata", "Sweep continuation when submission does not finish")
edge("BRANCH-OMOPLATA-SWEEP", "REACTION-NO-TAP-OMOPLATA", "ON_REACTION", closed,
     "Submissions: Omoplata", "Condition is a non-finish")
edge("REACTION-NO-TAP-OMOPLATA", "TECH-OMOPLATA-SWEEP", "RESPONDED_TO_BY", closed,
     "Submissions: Omoplata", "Can convert to sweep")
node("ALIAS-FULL-GUARD", "Alias", "Full Guard", "Alias", "Alternative name for closed guard.", closed, "Also known as")
node("ALIAS-GUARDA-FECHADA", "Alias", "Guarda Fechada", "Alias", "Portuguese name for closed guard.", closed, "Also known as")
node("ALIAS-CROSS-ARMBAR", "Alias", "Cross Armlock", "Alias", "Alternative name for the closed guard armbar.", arm, "Also known as")
edge("POS-CLOSED-GUARD", "ALIAS-FULL-GUARD", "ALIASED_AS", closed, "Also known as", "Alternative name")
edge("POS-CLOSED-GUARD", "ALIAS-GUARDA-FECHADA", "ALIASED_AS", closed, "Also known as", "Alternative name")
edge("TECH-ARMBAR-CLOSED-GUARD", "ALIAS-CROSS-ARMBAR", "ALIASED_AS", arm, "Also known as", "Alternative name")
for rid, title, url, sid in [
    ("RULESET-IBJJF", "IBJJF", "https://ibjjf.com/books-videos/", "SRC-IBJJF-RULES"),
    ("RULESET-ADCC", "ADCC", "https://adcombat.com/adcc-rules-regulations/", "SRC-ADCC"),
    ("RULESET-GENERAL", "General submission grappling", "", "SRC-GENERAL-RULES"),
]:
    nodes.append(dict(id=rid, label="Ruleset", name=title, canonical_name=title,
                      category="Ruleset", description="Ruleset reference. Legality depends on a dated division-specific rule.",
                      source_id=sid, source_url=url, source_title=title,
                      verification_status="Unverified", applicability="unknown"))
for n in nodes:
    if n["label"] == "Ruleset":
        continue
    edge(n["id"], "SRC-GRAPPLEPEDIA", "DOCUMENTED_BY", n["source_url"], n["source_locator"],
         "Public page used for this record")
out = root / "data/curated/supplement.json"
out.parent.mkdir(parents=True, exist_ok=True)
out.write_text(json.dumps({"nodes": nodes, "relationships": edges, "overrides": {
    "POS-CLOSED-GUARD": {"description": "A guard position with the bottom player's ankles crossed around the top player's torso.",
                         "source_id": "SRC-GRAPPLEPEDIA", "source_url": closed, "source_title": "Grapplepedia",
                         "source_locator": "Closed Guard overview", "verification_status": "Reviewed"}
}}, indent=2) + "\n")
print(out)
