---
name: drawio-skill
description: Create and edit draw.io/diagrams.net diagrams as editable `.drawio` files. Covers architecture, UML/ERD/sequence, BPMN, network, and swimlane views authored from a description or converted from code, IaC, SQL, and API schemas, plus sync, query, test, review, export, and publish of existing diagrams. Use when the user asks for draw.io/diagrams.net or an editable diagram; prefer Mermaid/PlantUML when diagrams-as-code is enough.
---

# Draw.io Architecture Studio

Bundled from [Agents365-ai/drawio-skill v3.5.0](https://github.com/agents365-ai/drawio-skill/tree/c82f4270f76695f670d3f899089964daedcae15f/skills/drawio-skill) under the [MIT license](LICENSE).

Use `scripts/diagramctl.py` to build, update, and review editable `.drawio` diagrams. Start with the route below, then validate and inspect a rendered preview.

## Choose the workflow

| Task                                                        | Guide                                                                                               |
| ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| Hand-author a diagram with precise style                    | [Diagram types](references/diagram-types.md) and [XML authoring](references/xml-authoring.md)       |
| Convert a standard Mermaid diagram with draw.io 30 or newer | [Mermaid authoring](references/mermaid-authoring.md)                                                |
| Lay out a large graph                                       | [Graphviz autolayout](references/autolayout.md)                                                     |
| Build from code, IaC, SQL, OpenAPI, or CI sources           | [Build from source with Diagram IR](references/diagram-ir.md)                                       |
| Import Protobuf or GraphQL                                  | [`protoimports.py` and `graphqlerd.py`](references/toolbox.md)                                      |
| Diagram deployed resources, containers, or clusters         | [Live infrastructure importers](references/live-infra.md)                                           |
| Update a generated diagram and keep manual layout           | [Sync with Diagram IR](references/diagram-ir.md)                                                    |
| Make executive, system, deployment, or security views       | [Diagram IR views](references/diagram-ir.md)                                                        |
| Query, review, simulate, or tell a walkthrough              | [Semantic workflows](references/semantic-workflows.md)                                              |
| Register a diagram tool in an MCP host                      | [MCP setup](references/mcp.md)                                                                      |
| Adapt a request for a diagram or workflow                   | [Prompt cookbook](references/cookbook.md)                                                           |
| Check diagrams or review visual diffs in CI                 | [CI gates](references/ci-gate.md) and [PR diagram bot](references/pr-bot.md)                        |
| Transform a diagram to another format                       | [Toolbox](references/toolbox.md)                                                                    |
| Draw a workflow as a transit map                            | [Tube-map mode](references/tubemap.md)                                                              |
| Find a shape or vendor icon                                 | [Shape index](references/shapes.md) and [Databricks icons](references/databricks.md)                |
| Save or apply a style                                       | [Style presets](references/style-presets.md) and [style extraction](references/style-extraction.md) |
| Turn an image into an editable diagram                      | [Image to diagram](references/derasterize.md)                                                       |
| Fix an export or check access                               | [Troubleshooting](references/troubleshooting.md) and [permissions](references/security.md)          |

## Unified CLI

Run from this skill directory, or replace `scripts/` with the absolute path to
this skill's scripts directory:

```bash
python3 scripts/diagramctl.py doctor
python3 scripts/diagramctl.py build model.json --from ir -o architecture.drawio
python3 scripts/diagramctl.py build ./infra --from terraform --group \
  --ir-output architecture.ir.json -o architecture.drawio
python3 scripts/diagramctl.py sync architecture.drawio ./infra --from terraform \
  -o architecture.next.drawio
python3 scripts/diagramctl.py views architecture.ir.json \
  --views executive,system,deployment,dataflow,security -o views.drawio
python3 scripts/diagramctl.py test architecture.drawio --rules policy.yml
python3 scripts/diagramctl.py review architecture.drawio -o review.md
python3 scripts/diagramctl.py query architecture.drawio --from internet --to orders-db
python3 scripts/diagramctl.py whatif architecture.ir.json --fail kafka \
  --drawio kafka-failure.drawio -o impact.json
python3 scripts/diagramctl.py story architecture.ir.json -o walkthrough.html
```

`doctor` does not launch GUI tools unless `--probe` is passed. Core semantic
commands are offline and stdlib-only.

## Creation workflow

Before the first native export, resolve the draw.io CLI once (see Export
invariants below). `python3 scripts/diagramctl.py doctor` prints the absolute
path it found. The bundled exporters resolve it themselves, so a name mismatch
(`drawio` vs `draw.io.exe`) no longer blocks them.

1. Infer the diagram type, audience, scope, output format, and location from the
   request. Ask only when a missing choice materially changes the result;
   default to PNG plus `.drawio` in the working directory.

2. Select the authoring route from the table above. For a data-backed diagram,
   prefer Diagram IR and preserve provenance. For a large graph, use an importer
   or `autolayout.py`; do not hand-place more than roughly fifteen nodes.

3. Resolve an explicitly named style preset, or the user's default preset, as
   documented in `references/style-presets.md`. Structural diagram conventions
   and visual presets compose; they do not replace each other.

4. Generate the `.drawio`, then run structural validation:

   ```bash
   python3 scripts/validate.py diagram.drawio --score
   ```

   When semantic metadata or an architecture policy is in scope, also run
   `diagramctl.py test`. Do not present inferred semantic findings as verified
   runtime facts.

5. Export a draft PNG without embedded XML and inspect it visually. Fix obvious
   overlap, clipping, disconnected edges, edge-through-node routing, stacked
   edges, and unreadable labels. Stop automatic vision repair after two rounds.
   When the drawio binary is unavailable or a visual check is inconclusive,
   verify the renderer's own DOM instead (`--dump-dom` on the viewer URL, see
   `references/troubleshooting.md`): read each edge's `<path>` segments and
   label anchor coordinates directly — vision alone both misses geometry
   defects and hallucinates new ones.

6. Show the draft and apply targeted edits. Preserve existing geometry for
   local changes. Use `sync` for source-backed changes and write a reviewable
   output; use `--prune` only when deletion was requested.

7. After approval, create final requested formats and report both editable
   source and export paths.

## Export invariants

Resolve the available binary once, to an **absolute path**, and use that exact
path for the run. `scripts/drawio_cli.py` does this for every bundled exporter
(`buildup.py`, `drawio2pptx.py`, `drawiohtml.py`, `prdiff.py`, `svgflow.py`,
`timelapse.py`), and `diagramctl.py doctor` reports the result. It tries both
PATH names, then the macOS app bundle and the Windows install directories:

- macOS Homebrew and Linux packages: `drawio` (no dot)
- Windows: `draw.io.exe` (with the dot). `drawio` does not exist there, and
  `subprocess` cannot launch a `.cmd`/`.bat` shim, so never pass a bare name.
- macOS app bundle: `/Applications/draw.io.app/Contents/MacOS/draw.io`
- Windows install directories: `%ProgramFiles%\draw.io\draw.io.exe`,
  `%LOCALAPPDATA%\Programs\draw.io\draw.io.exe`

The commands below use `drawio`; substitute your resolved path.

```bash
# Draft for visual inspection: never use -e here
drawio -x -f png --width 2000 -o diagram.png diagram.drawio

# Final editable PNG
drawio -x -f png -e -s 2 -o diagram.drawio.png diagram.drawio
python3 scripts/repair_png.py diagram.drawio.png

# Final editable SVG/PDF
drawio -x -f svg -e --embed-svg-images -o diagram.svg diagram.drawio
drawio -x -f pdf -e -o diagram.pdf diagram.drawio
```

Do not combine `--width` and `-s`. Embedded PNG exports require
`repair_png.py`; draft PNGs used by vision must not use `-e`. On Linux headless,
follow `references/troubleshooting.md` rather than improvising Electron flags.
If the CLI crashes in a macOS sandbox, try one permitted escalated run, then use
`encode_drawio_url.py` or deliver XML; do not repeatedly launch it.

## Editing and identity

- Use stable semantic IDs and never reuse reserved IDs `0` or `1`.
- Every edge requires `<mxGeometry relative="1" as="geometry"/>`.
- For a local edit, change the matching cell only; for a global direction
  change, regenerate/re-layout the page.
- Keep provenance, `data-model-id`, semantic properties, manual geometry, and
  manual styles intact unless the user requests otherwise.
- When reconciling, retain removals as reviewable faded elements by default.
- For edges stacked at a boundary, run `edgeports.py`; add waypoints when an
  edge still crosses an unrelated shape. There is no CLI-only edge rerouter
  that preserves node positions.

## Quality and trust

An attractive diagram can still be wrong. Prefer source-backed relationships,
show provenance where useful, distinguish exact extraction from AI inference,
and keep architecture review findings framed as prompts. Story HTML must remain
self-contained, keyboard usable, and include a text alternative. Never include
secrets in node properties or provenance because they are embedded in outputs.

For all focused scripts and composition patterns, read `references/toolbox.md`;
load only the task-specific reference needed for the current request.
