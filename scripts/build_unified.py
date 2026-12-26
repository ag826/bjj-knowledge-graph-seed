"""Build the cross-sport graph supplement from the checked-in seed.

Taxonomy-level edges are explicitly inferred. They are for discovery, not
verified tactical sequences or competition legality.
"""
import csv
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
KODOKAN = "https://www.kodokan.org/en/techniques/names-of-judo-techniques/"
GP = "https://jiujitsuauthority.com/grapplepedia/techniques/"
nodes, edges = [], []

def node(id, label, name, category, source, url, art, description):
    nodes.append(dict(id=id, label=label, name=name, category=category,
        description=description, source_id=source, source_url=url,
        source_locator=name, martial_art=art, verification_status="Reviewed",
        applicability="context-dependent"))

def edge(a, b, kind, source, url, locator, inferred=False, context="both"):
    edges.append(dict(source_id=a, target_id=b, type=kind, source_ref=source,
        source_url=url, source_locator=locator, context=context, role="",
        extraction_method="taxonomy_mapping" if inferred else "manual_public_page",
        verification_status="inferred" if inferred else "Reviewed",
        inferred=inferred, evidence=locator))

node("CTX-GRAPPLING", "Context", "Grappling", "Sport context", "SRC-KODOKAN",
     KODOKAN, "Multi-sport", "Umbrella topic for grappling positions and technique families.")
for pos in ("POS-STANDING", "POS-NE-WAZA"):
    edge(pos, "CTX-GRAPPLING", "SUPPORTED_IN", "SRC-KODOKAN", KODOKAN,
         "Standing and ground grappling are broad contexts, not a sequence", True, "context-dependent")

groups = {
    "Te-waza": ("CAT-THROW", "POS-STANDING", "OUTCOME-JUDO-THROW"),
    "Koshi-waza": ("CAT-THROW", "POS-STANDING", "OUTCOME-JUDO-THROW"),
    "Ashi-waza": ("CAT-THROW", "POS-STANDING", "OUTCOME-JUDO-THROW"),
    "Ma-sutemi-waza": ("CAT-THROW", "POS-STANDING", "OUTCOME-JUDO-THROW"),
    "Yoko-sutemi-waza": ("CAT-THROW", "POS-STANDING", "OUTCOME-JUDO-THROW"),
    "Osaekomi-waza": ("CAT-PIN", "POS-NE-WAZA", "OUTCOME-JUDO-PIN"),
    "Shime-waza": ("CAT-CHOKE", "POS-NE-WAZA", "OUTCOME-JUDO-STRANGLE"),
    "Kansetsu-waza": ("CAT-JOINT-LOCK", "POS-NE-WAZA", "OUTCOME-JUDO-LOCK"),
}
for id, name, desc in (
    ("OUTCOME-JUDO-THROW", "Throw to the ground", "Broad throwing outcome; landing position varies."),
    ("OUTCOME-JUDO-PIN", "Pin established", "Broad holding outcome; duration and scoring vary."),
    ("OUTCOME-JUDO-STRANGLE", "Strangle submission", "Possible submission outcome, not a guaranteed finish."),
    ("OUTCOME-JUDO-LOCK", "Joint-lock submission", "Possible submission outcome, not a guaranteed finish."),
):
    node(id, "Outcome", name, "Taxonomy outcome", "SRC-KODOKAN", KODOKAN, "Judo", desc)

def group_id(name):
    return "CAT-JUDO-" + name.upper()
for name, (parent, position, outcome) in groups.items():
    node(group_id(name), "TechniqueCategory", name, "Kodokan category",
         "SRC-KODOKAN", KODOKAN, "Judo", "Kodokan technique classification.")
    edge(group_id(name), parent, "SUBCATEGORY_OF", "SRC-KODOKAN", KODOKAN,
         "Kodokan category: " + name, True, "gi")
    edge(group_id(name), "SRC-KODOKAN", "DOCUMENTED_BY", "SRC-KODOKAN", KODOKAN,
         "Kodokan category: " + name, False, "gi")

with (ROOT / "backend/data/processed/nodes.csv").open(newline="") as f:
    seed = list(csv.DictReader(f))
for n in seed:
    if not n["id"].startswith("TECH-JUDO-"):
        continue
    group = n["taxonomy_group"]
    parent, position, outcome = groups[group]
    tid = n["id"]
    edge(tid, group_id(group), "CLASSIFIED_AS", "SRC-KODOKAN", KODOKAN,
         "Kodokan " + group + " / " + n["name"], False, "gi")
    edge(tid, position, "AVAILABLE_FROM", "SRC-KODOKAN", KODOKAN,
         "Broad category context only: " + group + "; specific entry varies", True, "gi")
    edge(tid, outcome, "RESULTS_IN", "SRC-KODOKAN", KODOKAN,
         "Possible category-level outcome only: " + group, True, "gi")

# Explicit counter relationships described by Kodokan.
by_name = {n["name"]: n["id"] for n in seed if n["id"].startswith("TECH-JUDO-")}
for counter, attack in (
    ("Ko-uchi-gaeshi", "Ko-uchi-gari"),
    ("O-soto-gaeshi", "O-soto-gari"),
    ("O-uchi-gaeshi", "O-uchi-gari"),
    ("Hane-goshi-gaeshi", "Hane-goshi"),
    ("Harai-goshi-gaeshi", "Harai-goshi"),
    ("Uchi-mata-gaeshi", "Uchi-mata"),
):
    edge(by_name[counter], by_name[attack], "COUNTERS", "SRC-KODOKAN", KODOKAN,
         counter + " definition references " + attack, False, "gi")

# Related families, not identical techniques or guaranteed transitions.
for bjj, judo, slug, note in (
    ("TECH-WBC-009", "Ude-hishigi-juji-gatame", "armbar-from-mount", "Juji gatame armbar family"),
    ("TECH-WBC-011", "Sankaku-jime", "triangle-choke", "Triangle / sankaku jime family"),
    ("TECH-WBC-001", "Ude-garami", "kimura", "Bent armlock family; Kimura is a specific variation"),
    ("TECH-WBC-013", "Ude-garami", "americana", "Bent armlock family; Americana is a specific variation"),
):
    edge(bjj, by_name[judo], "SHARES_TECHNIQUE_FAMILY", "SRC-GRAPPLEPEDIA",
         GP + slug + "/", note, True)

# Ground positions are members of a broad context, not direct transitions.
ground = {
    "CLOSED-GUARD", "OPEN-GUARD", "HALF-GUARD", "KNEE-SHIELD",
    "BUTTERFLY-GUARD", "DE-LA-RIVA", "REVERSE-DE-LA-RIVA", "X-GUARD",
    "SINGLE-LEG-X", "SEATED-GUARD", "SPIDER-GUARD", "LASSO-GUARD",
    "OPEN-GUARD-TOP", "CLOSED-GUARD-TOP", "HALF-GUARD-TOP",
    "SIDE-CONTROL", "MOUNT", "S-MOUNT", "BACK-CONTROL", "BACK-TAKEN",
    "TURTLE", "KNEE-ON-BELLY", "NORTH-SOUTH", "LEG-ENTANGLEMENT",
    "50-50", "ASHI-GARAMI",
}
for pos in sorted(ground):
    edge("POS-" + pos, "POS-NE-WAZA", "SUBPOSITION_OF", "SRC-KODOKAN", KODOKAN,
         "Broad ground-grappling context; BJJ position names retained", True, "context-dependent")

# Connect registered reference material and sport contexts without claiming
# ruleset legality or a tactical transition.
for id, name, ref, url in (
    ("CTX-JUDO", "Judo", "SRC-KODOKAN", KODOKAN),
    ("CTX-BJJ", "Brazilian jiu-jitsu", "SRC-GRAPPLEPEDIA", "https://jiujitsuauthority.com/grapplepedia/"),
    ("CTX-WRESTLING", "Wrestling", "SRC-USAW", "https://www.usawmembership.com/usa_wrestling_rule_book"),
):
    node(id, "Context", name, "Sport context", ref, url, name,
         "Sport context for discovery across the grappling network.")
    edge(id, "CTX-GRAPPLING", "SUPPORTED_IN", ref, url, "Broad grappling sport context", True)

for context, ref, url, locator in (
    ("CTX-JUDO", "SRC-KODOKAN", KODOKAN, "Official Judo taxonomy"),
    ("CTX-JUDO", "SRC-IJF-JUDO", "https://judo.ijf.org/", "Registered Judo reference"),
    ("CTX-BJJ", "SRC-GRAPPLEPEDIA", "https://jiujitsuauthority.com/grapplepedia/", "BJJ reference"),
    ("CTX-BJJ", "SRC-WBC", "https://www.whitebeltclub.com/technique-library", "BJJ technique library"),
    ("CTX-GRAPPLING", "SRC-BJJFLOW", "https://www.bjjflowcharts.com/", "Decision-tree modeling reference"),
    ("CTX-WRESTLING", "SRC-USAW", "https://www.usawmembership.com/usa_wrestling_rule_book", "Registered wrestling rules reference"),
):
    edge(context, ref, "HAS_RESOURCE", ref, url, locator, True)

for ruleset, ref, url in (
    ("RULESET-IBJJF", "SRC-IBJJF-RULES", "https://ibjjf.com/books-videos/"),
    ("RULESET-ADCC", "SRC-ADCC", "https://adcombat.com/adcc-rules-regulations/"),
    ("RULESET-GENERAL", "SRC-GENERAL-RULES", "urn:seed:source-registry"),
):
    edge(ruleset, ref, "DOCUMENTED_BY", ref, url, "Seed registry reference; no legality claim", True)
    edge(ruleset, "CTX-GRAPPLING", "SUPPORTED_IN", ref, url, "Broad ruleset context only", True)
edge("POS-SCRAMBLE", "CTX-GRAPPLING", "SUPPORTED_IN", "SRC-GRAPPLEPEDIA",
     "https://jiujitsuauthority.com/grapplepedia/", "Scramble as a broad grappling context", True)

out = ROOT / "data/curated/approved/unified_01.json"
out.write_text(json.dumps(dict(nodes=nodes, relationships=edges), indent=2) + "\n")
print(len(nodes), "nodes,", len(edges), "claims")
