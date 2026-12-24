---
version: 1
slug: "src-app-tsx"
primary_target: "src/app.tsx"
related_targets: ["src/screens","src/components"]
---

# Quire app shell and scan flow

Scope: every screen of the app (Library, Scan, Adjust, Filter, Export), production build. Mode: operate.
Audience and job: a university student on a phone, in a hurry, turning paper into a PDF; must always see which step they are on and the one next action (PRODUCT.md).
Proof: the real flow and real document content (lecture handouts); no invented claims.
Constraints: Preact + shadcn/ui (Base UI) + Tailwind v4; English and Hebrew (RTL mirrors the line and arrows); offline PWA so fonts are self-hosted; 360px minimum width; light and dark.
Open decisions: none.

## Direction contract

THESIS: The scan flow is a building you walk through, and Quire is its signage: a fixed line of four stops with a large "you are here". It refuses the category default of a thin anonymous progress bar and a stack of unlabeled icon buttons.

OWN-WORLD: Dark teal enamel sign band (#1f3b3f) carrying the line map in white and signal yellow (#ffd23f) for the current stop and the travelled line; off-white ground (#f6f4ef) for the work area; Quire teal (#2f5d62) for primary actions; humanist signage sans (Assistant, Latin + Hebrew), set large and plain. Stops are filled discs, the current stop a ringed disc with a halo; stations are tappable to go back.

STORY: The student opens Quire, taps Scan, and from then on the band tells them where they are (Scan, Adjust, Filter, Export), what that stop is for in one line, and the single next action in the bottom bar; at Export they download or share the PDF and the line is complete.

FIRST VIEWPORT: Top: the enamel band (back to Library, document name, line map with four labelled stops, "You are here: <step>" and a one-line instruction, page count and size). Middle: the step's work area. Bottom: a sticky action bar with one full-width primary "Next: <step> →" and at most one secondary action on the start side.

FORM: Campus wayfinding signs, position 1 of my grounded list (presented as Impeccable's pick, chosen by the user over the roll's assignment, position 6); seed:7c4d304b4cdf88ab.

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"
