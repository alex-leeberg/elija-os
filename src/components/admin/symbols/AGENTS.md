# Symbols / activity editor

- New activities open in the guided creator (`GuidedActivityCreator`), a presentation layer over the SymbolsWorkbench form/save; it defers `onCreated` until finish so silent picture-step saves never insert into the day early.
- The guided creator uses Radix Dialog Root/Portal/Content, not a bare body portal, so underlying Vaul focus traps pause and text inputs remain focusable; preserve visual-viewport geometry and nested drawer layers.
- Its theme picker uses the shared Vaul drawer, not KidSheet's standalone portal, so the nested picker participates in the modal focus stack.
- "Für mehrere Themes generieren" (`MultiThemeBatchDrawer`) starts one 1-picture `symbol_batch_jobs` row per theme via `startMultiThemeBatch`, reusing the batch worker and model catalog (`multiThemePlan.ts`) — no second generation pipeline, same price and charge.
- Guided focus symbols edit the workbench form and reuse core suggestions; the shared icon picker uses the focus-editor layer so it stays clickable above guided and Pro overlays.
