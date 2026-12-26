"""Build source-located cross-links for the grappling network.

These are possible sport transitions, never guaranteed outcomes. Derived
position-to-position links retain the technique and original source locator.
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "backend"))
from app.ingest import load_data

GP = "https://jiujitsuauthority.com/grapplepedia/"
JUDO = "https://www.kodokan.org/en/techniques/names-of-judo-techniques/"
JI = "https://judoinfo.com/standingjudo/"
nodes, edges = [], []

def add_node(id, label, name, category, ref, url, art, description):
    nodes.append(dict(id=id, label=label, name=name, category=category,
        source_id=ref, source_url=url, source_locator=name, martial_art=art,
        applicability="context-dependent", verification_status="Reviewed",
        description=description))

def add(a, b, kind, ref, url, locator, inferred=False, via="", condition=""):
    e = dict(source_id=a, target_id=b, type=kind, source_ref=ref, source_url=url,
        source_locator=locator, extraction_method="cross_connection_build",
        verification_status="inferred" if inferred else "Reviewed",
        inferred=inferred, context="both", role="", evidence=locator)
    if via: e["via_technique"] = via
    if condition: e["condition"] = condition
    edges.append(e)

def gp(a, b, kind, slug, locator, **kwargs):
    add(a, b, kind, "SRC-GRAPPLEPEDIA", GP + "techniques/" + slug + "/", locator, **kwargs)

add_node("SRC-JUDOINFO-STANDING", "Source", "Judo Info: Combinations and Counter-attacks",
         "public_web_reference", "SRC-JUDOINFO-STANDING", JI, "Judo",
         "Public coaching article on combinations and counterattacks.")
add_node("POS-KESA-GATAME", "Position", "Kesa gatame", "position",
         "SRC-GRAPPLEPEDIA", GP + "positions/kesa-gatame/", "Judo",
         "Scarf-hold position.")
# Additional public technique entries with explicit start states.
new_tech = [
    ("TECH-GP-ARMBAR-FROM-CLOSED-GUARD","Armbar from closed guard","Submission","armbar-from-closed-guard","POS-CLOSED-GUARD"),
    ("TECH-GP-KIMURA-CLOSED-GUARD","Kimura from closed guard","Submission","kimura","POS-CLOSED-GUARD"),
    ("TECH-GP-GUILLOTINE-CHOKE","Guillotine choke","Submission","guillotine-choke","POS-FRONT-HEADLOCK"),
    ("TECH-GP-VON-FLUE-CHOKE","Von Flue choke","Submission","von-flue-choke","POS-SIDE-CONTROL"),
    ("TECH-GP-ANKLE-PICK","Ankle pick","Takedown","ankle-pick","POS-CLINCH"),
    ("TECH-GP-BODY-LOCK-TAKEDOWN","Body lock takedown","Takedown","body-lock-takedown","POS-CLINCH"),
    ("TECH-GP-SNAP-DOWN","Snap down","Takedown","snap-down","POS-STANDING"),
    ("TECH-GP-HIP-BUMP-SWEEP","Hip bump sweep","Sweep","hip-bump-sweep","POS-CLOSED-GUARD"),
    ("TECH-GP-FLOWER-SWEEP","Flower sweep","Sweep","flower-sweep","POS-CLOSED-GUARD"),
    ("TECH-GP-BASEBALL-BAT-CHOKE","Baseball bat choke","Submission","baseball-bat-choke","POS-KNEE-ON-BELLY"),
    ("TECH-GP-S-MOUNT-ARMBAR","S-mount armbar","Submission","s-mount-armbar","POS-S-MOUNT"),
    ("TECH-GP-DARCE-CHOKE","D'Arce choke","Submission","darce-choke","POS-FRONT-HEADLOCK"),
    ("TECH-GP-ANACONDA-CHOKE","Anaconda choke","Submission","anaconda-choke","POS-FRONT-HEADLOCK"),
    ("TECH-GP-CLOCK-CHOKE","Clock choke","Submission","clock-choke","POS-TURTLE"),
    ("TECH-GP-KESA-GATAME-ESCAPE","Kesa gatame escape","Escape","kesa-gatame-escape","POS-KESA-GATAME"),
]
for id, name, cat, slug, pos in new_tech:
    url = GP + "techniques/" + slug + "/"
    add_node(id, "Technique", name, cat, "SRC-GRAPPLEPEDIA", url, "Grappling",
             "Publicly listed technique; outcomes depend on the exchange.")
    add(id, pos, "AVAILABLE_FROM", "SRC-GRAPPLEPEDIA", url, name + " start state")
    add(id, "SRC-GRAPPLEPEDIA", "DOCUMENTED_BY", "SRC-GRAPPLEPEDIA", url, name + " entry")
    if cat == "Submission":
        add(id, "OUTCOME-SUBMISSION", "RESULTS_IN", "SRC-GRAPPLEPEDIA", url, name + " possible finish")
# Explicit source-listed landings. These are possible examples, not guaranteed landings.
landings = [
    ("TECH-JUDO-030","osoto-gari","POS-STANDING","POS-SIDE-CONTROL"),
    ("TECH-JUDO-001","seoi-nage","POS-STANDING","POS-SIDE-CONTROL"),
    ("TECH-JUDO-035","uchi-mata","POS-CLINCH","POS-SIDE-CONTROL"),
    ("TECH-JUDO-018","o-goshi","POS-CLINCH","POS-SIDE-CONTROL"),
    ("TECH-GP-ANKLE-PICK","ankle-pick","POS-CLINCH","POS-SIDE-CONTROL"),
    ("TECH-GP-BODY-LOCK-TAKEDOWN","body-lock-takedown","POS-CLINCH","POS-SIDE-CONTROL"),
    ("TECH-GP-SNAP-DOWN","snap-down","POS-STANDING","POS-FRONT-HEADLOCK"),
    ("TECH-GP-DOUBLE-LEG-TAKEDOWN","double-leg-takedown","POS-STANDING","POS-SIDE-CONTROL"),
    ("TECH-GP-SINGLE-LEG-TAKEDOWN","single-leg-takedown","POS-STANDING","POS-HALF-GUARD"),
    ("TECH-GP-HIP-BUMP-SWEEP","hip-bump-sweep","POS-CLOSED-GUARD","POS-MOUNT"),
    ("TECH-GP-FLOWER-SWEEP","flower-sweep","POS-CLOSED-GUARD","POS-MOUNT"),
    ("TECH-GP-KESA-GATAME-ESCAPE","kesa-gatame-escape","POS-KESA-GATAME","POS-SIDE-CONTROL"),
]
for tech, slug, start, end in landings:
    gp(tech, start, "AVAILABLE_FROM", slug, slug + " listed start")
    gp(tech, end, "RESULTS_IN", slug, slug + " listed possible landing")
    gp(start, end, "TRANSITIONS_TO", slug, slug + " via " + tech, via=tech)

# Position pages explicitly identify control-to-submission options.
for pos, tech, slug, page in [
    ("POS-MOUNT","TECH-WBC-009","armbar-from-mount","mount"),
    ("POS-MOUNT","TECH-GP-EZEKIEL-CHOKE","ezekiel-choke","mount"),
    ("POS-MOUNT","TECH-GP-ARM-TRIANGLE-CHOKE","arm-triangle-choke","mount"),
    ("POS-SIDE-CONTROL","TECH-GP-AMERICANA","americana","side-control"),
    ("POS-SIDE-CONTROL","TECH-GP-ARM-TRIANGLE-CHOKE","arm-triangle-choke","side-control"),
    ("POS-SIDE-CONTROL","TECH-GP-PAPER-CUTTER-CHOKE","paper-cutter-choke","side-control"),
    ("POS-SIDE-CONTROL","TECH-GP-VON-FLUE-CHOKE","von-flue-choke","side-control"),
    ("POS-BACK-CONTROL","TECH-GP-REAR-NAKED-CHOKE","rear-naked-choke","back-control"),
    ("POS-BACK-CONTROL","TECH-GP-BOW-AND-ARROW-CHOKE","bow-and-arrow-choke","back-control"),
    ("POS-BACK-CONTROL","TECH-GP-ARMBAR-FROM-BACK","armbar-from-back","back-control"),
    ("POS-NORTH-SOUTH","TECH-GP-NORTH-SOUTH-CHOKE","north-south-choke","north-south"),
    ("POS-KNEE-ON-BELLY","TECH-GP-BASEBALL-BAT-CHOKE","baseball-bat-choke","knee-on-belly"),
    ("POS-S-MOUNT","TECH-GP-S-MOUNT-ARMBAR","s-mount-armbar","s-mount"),
    ("POS-TURTLE","TECH-GP-CLOCK-CHOKE","clock-choke","turtle"),
    ("POS-FRONT-HEADLOCK","TECH-GP-GUILLOTINE-CHOKE","guillotine-choke","front-headlock"),
    ("POS-FRONT-HEADLOCK","TECH-GP-DARCE-CHOKE","darce-choke","front-headlock"),
    ("POS-FRONT-HEADLOCK","TECH-GP-ANACONDA-CHOKE","anaconda-choke","front-headlock"),
    ("POS-CLOSED-GUARD","TECH-GP-ARMBAR-FROM-CLOSED-GUARD","armbar-from-closed-guard","closed-guard"),
    ("POS-CLOSED-GUARD","TECH-WBC-011","triangle-choke","closed-guard"),
    ("POS-CLOSED-GUARD","TECH-GP-CROSS-COLLAR-CHOKE","cross-collar-choke","closed-guard"),
    ("POS-CLOSED-GUARD","TECH-GP-KIMURA-CLOSED-GUARD","kimura","closed-guard"),
]:
    url = GP + "techniques/" + slug + "/"
    add(pos, tech, "OFFERS_SUBMISSION", "SRC-GRAPPLEPEDIA", url,
        slug + " possible submission from " + page, inferred=(pos == "POS-MOUNT" and slug == "arm-triangle-choke"))
    gp(tech, pos, "AVAILABLE_FROM", slug, slug + " start state")

# Explicit counters. Conditions are part of the claim, not guarantees.
for counter, attack, slug, condition in [
    ("TECH-GP-GUILLOTINE-CHOKE","TECH-GP-DOUBLE-LEG-TAKEDOWN","double-leg-takedown","Head exposed during the shot"),
    ("TECH-GP-GUILLOTINE-CHOKE","TECH-GP-SINGLE-LEG-TAKEDOWN","single-leg-takedown","Neck exposed during the shot"),
    ("TECH-GP-VON-FLUE-CHOKE","TECH-GP-GUILLOTINE-CHOKE","guillotine-choke","Guillotine grip retained after the pass"),
    ("TECH-JUDO-015","TECH-JUDO-035","uchi-mata","Defender evades the lifting leg"),
]:
    gp(counter, attack, "COUNTERS", slug, slug + " counter section", condition=condition)
for counter, attack in [("TECH-JUDO-004","TECH-JUDO-035"),("TECH-JUDO-008","TECH-JUDO-035")]:
    add(counter, attack, "COUNTERS", "SRC-JUDOINFO-STANDING", JI,
        "Countering uchi-mata example", condition="Situational standing counter")
gp("TECH-GP-ARMBAR-FROM-BACK", "TECH-GP-REAR-NAKED-CHOKE", "CHAINS_TO",
   "armbar-from-back", "Back armbar after committed choke defense",
   condition="Defender commits both hands to choke defense")
add("TECH-GP-REAR-NAKED-CHOKE", "TECH-GP-ARMBAR-FROM-BACK", "CHAINS_TO",
    "SRC-GRAPPLEPEDIA", GP + "techniques/armbar-from-back/", "Choke defense opens armbar",
    condition="Defender commits hands to choke defense")

# Defensive reactions with specifically named alternative responses.
for rid, name, attack, response, slug in [
    ("REACT-COMMON-SHOT-NECK","Neck exposed on takedown entry","TECH-GP-DOUBLE-LEG-TAKEDOWN","TECH-GP-GUILLOTINE-CHOKE","double-leg-takedown"),
    ("REACT-SINGLE-NECK","Neck exposed on single leg","TECH-GP-SINGLE-LEG-TAKEDOWN","TECH-GP-GUILLOTINE-CHOKE","single-leg-takedown"),
    ("REACT-GUILLOTINE-HELD","Guillotine retained during pass","TECH-GP-GUILLOTINE-CHOKE","TECH-GP-VON-FLUE-CHOKE","guillotine-choke"),
]:
    add_node(rid, "OpponentReaction", name, "Defensive reaction", "SRC-GRAPPLEPEDIA",
             GP + "techniques/" + slug + "/", "Grappling", "Conditional reaction in the cited entry.")
    gp(attack, rid, "HAS_DEFENSIVE_RESPONSE", slug, name)
    gp(rid, response, "RESPONDED_TO_BY", slug, name + " response", condition=name)

# Published Judo combinations and counters from Teizo Kawamura's
# combination chart, as reproduced by Judo Info.
add("CTX-JUDO", "SRC-JUDOINFO-STANDING", "HAS_RESOURCE",
    "SRC-JUDOINFO-STANDING", JI, "Standing combinations reference")
COMBINE = "https://judoinfo.com/combine/"
add_node("SRC-JUDOINFO-COMBINE", "Source", "Judo Info: Combination and Counter Techniques",
         "public_web_reference", "SRC-JUDOINFO-COMBINE", COMBINE, "Judo",
         "Public chart of standing and groundwork combinations.")
names = {n["name"].lower().replace("-", " "): n["id"] for n in
         __import__("csv").DictReader((ROOT / "backend/data/processed/nodes.csv").open())
         if n["id"].startswith("TECH-JUDO-")}
def jid(name):
    return names[name]

for first, second in [
    ("seoi nage","seoi otoshi"), ("ippon seoi nage","seoi otoshi"),
    ("ko uchi gari","seoi nage"), ("ko uchi gari","o uchi gari"),
    ("o uchi gari","tai otoshi"), ("o uchi gari","ko uchi gari"),
    ("o uchi gari","uchi mata"), ("uchi mata","o uchi gari"),
    ("uchi mata","ko uchi gari"), ("tai otoshi","o uchi gari"),
    ("ko soto gari","tai otoshi"), ("hiza guruma","o soto gari"),
    ("hiza guruma","de ashi harai"), ("o soto gari","ko soto gari"),
    ("hiza guruma","harai goshi"), ("hane goshi","o soto gari"),
    ("tsurikomi goshi","sukui nage"), ("tsurikomi goshi","o uchi gari"),
    ("kesa gatame","ude garami"), ("kesa gatame","ude hishigi ude gatame"),
    ("kesa gatame","ude hishigi juji gatame"), ("kesa gatame","ude hishigi waki gatame"),
    ("kesa gatame","kata gatame"), ("kuzure kami shiho gatame","ude hishigi ude gatame"),
    ("kuzure kami shiho gatame","ude hishigi waki gatame"),
    ("kuzure kami shiho gatame","ude hishigi juji gatame"),
]:
    add(jid(first), jid(second), "CHAINS_TO", "SRC-JUDOINFO-COMBINE", COMBINE,
        "Chart combination: " + first + " / " + second,
        condition="Situational combination from the published chart")
for attack, counter in [
    ("tomoe nage","ko soto gari"), ("ko uchi gari","hiza guruma"),
    ("hane goshi","harai tsurikomi ashi"), ("harai goshi","o soto guruma"),
    ("uchi mata","uki otoshi"), ("o uchi gari","uki waza"),
    ("o uchi gari","de ashi harai"), ("o soto gari","o soto gari"),
    ("ko soto gari","uchi mata"),
]:
    add(jid(counter), jid(attack), "COUNTERS", "SRC-JUDOINFO-COMBINE", COMBINE,
        "Chart counter: " + counter + " / " + attack,
        condition="Situational standing counter from the published chart")
for pin, counter in [("yoko shiho gatame","ude hishigi ude gatame"),
                     ("kami shiho gatame","hadaka jime")]:
    add(jid(counter), jid(pin), "COUNTERS", "SRC-JUDOINFO-COMBINE", COMBINE,
        "Groundwork counter: " + pin + " / " + counter,
        condition="Situational groundwork counter from the published chart")
add("CTX-JUDO", "SRC-JUDOINFO-COMBINE", "HAS_RESOURCE", "SRC-JUDOINFO-COMBINE",
    COMBINE, "Judo combinations reference")

for pos, technique, label in [
    ("POS-KESA-GATAME","ude hishigi juji gatame","Kesa gatame to juji gatame"),
    ("POS-KESA-GATAME","ude garami","Kesa gatame to ude garami"),
    ("POS-KESA-GATAME","ude hishigi waki gatame","Kesa gatame to waki gatame"),
    ("POS-SIDE-CONTROL","ude hishigi ude gatame","Yoko shiho gatame counter example"),
    ("POS-NORTH-SOUTH","hadaka jime","Kami shiho gatame counter example"),
]:
    add(pos, jid(technique), "OFFERS_SUBMISSION", "SRC-JUDOINFO-COMBINE",
        COMBINE, label, inferred=True,
        condition="Related Judo control; situational example from the chart")

# Cross-sport correspondences are family associations, not exact equivalences.
for a,b,slug,note in [
    ("TECH-GP-DOUBLE-LEG-TAKEDOWN","TECH-JUDO-012","double-leg-takedown","Morote-gari naming"),
    ("TECH-GP-SINGLE-LEG-TAKEDOWN","TECH-JUDO-013","single-leg-takedown","Kuchiki-taoshi variation"),
    ("TECH-GP-ANKLE-PICK","TECH-JUDO-014","ankle-pick","Kibisu-gaeshi naming"),
    ("TECH-GP-BUTTERFLY-SWEEP","TECH-JUDO-049","butterfly-sweep","Sumi-gaeshi adjacent variation"),
    ("TECH-GP-ARMBAR-FROM-CLOSED-GUARD","TECH-JUDO-092","armbar-from-closed-guard","Juji-gatame family"),
    ("TECH-GP-ARMBAR-FROM-BACK","TECH-JUDO-092","armbar-from-back","Juji-gatame family"),
    ("TECH-GP-S-MOUNT-ARMBAR","TECH-JUDO-092","s-mount-armbar","Juji-gatame family"),
    ("TECH-GP-REAR-NAKED-CHOKE","TECH-JUDO-082","rear-naked-choke","Hadaka-jime naming"),
    ("TECH-GP-ARM-TRIANGLE-CHOKE","TECH-JUDO-072","arm-triangle-choke","Kata-gatame naming and related control"),
    ("TECH-GP-KIMURA-CLOSED-GUARD","TECH-JUDO-091","kimura","Ude-garami variation"),
    ("TECH-GP-AMERICANA","TECH-JUDO-091","americana","Ude-garami variation"),
    ("TECH-GP-CROSS-COLLAR-CHOKE","TECH-JUDO-079","cross-collar-choke","Cross collar / juji-jime family"),
]:
    gp(a,b,"SHARES_TECHNIQUE_FAMILY",slug,note,inferred=True)

for pos, judo, page, note in [
    ("POS-SIDE-CONTROL","TECH-JUDO-075","side-control","Yoko-shiho-gatame"),
    ("POS-MOUNT","TECH-JUDO-076","mount","Tate-shiho-gatame"),
    ("POS-NORTH-SOUTH","TECH-JUDO-073","north-south","Kami-shiho-gatame"),
    ("POS-KESA-GATAME","TECH-JUDO-069","kesa-gatame","Kesa-gatame"),
]:
    add(pos, judo, "CORRESPONDS_TO", "SRC-GRAPPLEPEDIA", GP + "positions/" + page + "/",
        note + " position correspondence", inferred=True)

# Derive traversable position edges only from source-located, non-taxonomy
# technique start/end claims. Keep the intermediate technique and provenance.
base_nodes, base_edges = load_data()
by_id = {n["id"]: n for n in base_nodes + nodes}
all_edges = [e for e in base_edges if e.get("extraction_method") != "cross_connection_build"] + list(edges)
starts, ends = {}, {}
for e in all_edges:
    if e.get("inferred") in (True, "true", "True") or e.get("verification_status") not in ("Reviewed", "Verified"):
        continue
    tech, pos = e["source_id"], e["target_id"]
    if by_id.get(tech, {}).get("label") != "Technique" or by_id.get(pos, {}).get("label") != "Position":
        continue
    if e["type"] == "AVAILABLE_FROM": starts.setdefault(tech, []).append(e)
    if e["type"] == "RESULTS_IN": ends.setdefault(tech, []).append(e)
for tech in sorted(starts.keys() & ends.keys()):
    for a in starts[tech]:
        for b in ends[tech]:
            if a["target_id"] == b["target_id"]: continue
            add(a["target_id"], b["target_id"], "TRANSITIONS_TO", b["source_ref"],
                b["source_url"], "Position transition via " + tech + " / " + a["target_id"] + " / " + b["target_id"],
                inferred=True, via=tech,
                condition="Derived from listed start and outcome; roles and timing may vary")

# A technique may have several claims for the same start or end.
unique = {}
for e in edges:
    key = tuple(e.get(k, "") for k in ("source_id", "target_id", "type", "source_ref", "source_locator", "context", "role"))
    unique.setdefault(key, e)
edges = list(unique.values())
out = ROOT / "data/curated/approved/connections_01.json"
out.write_text(json.dumps(dict(nodes=nodes, relationships=edges), indent=2) + "\n")
print(len(nodes), "nodes,", len(edges), "links")
