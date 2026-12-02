# ADR-0001: Mix Dynamic Module Dispatch & Edition Portability

- **Status**: Accepted
- **Date**: 2026-12-02
- **Related Spec**: `docs/specs/mix-section.md`

## Context
Akademia Bystrzaka (`phxphoenix/Zegar`) is a zero-build Vanilla ES Modules application (`type="module"`) with four standalone subject modules (`clock`, `math`, `orthography`, `flags_logos`). A separate edition repository (`phxphoenix/akademia-bystrzaka`) omits brand logos due to copyright constraints and provides a Flags-only module (`flags`) instead of `flags_logos`.

Introducing a cross-disciplinary **Mix** (`id: 'mix'`) section requires solving four architectural constraints without adding a build step or duplicating per-module configuration UIs:
1. **Edition portability**: `mix.js` must work identically across `Zegar` and `akademia-bystrzaka` without importing `flagsLogos.js`, `flagsLogosData.js`, or `LOGOS_DATA`, and without hardcoding `flags_logos`.
2. **Settings inheritance without duplication**: Mix must reuse each source module's persisted settings (`zegar_module_settings_v1`) and display a localized read-only summary + quick-jump link (`Zmień →` / `Edit →`) without embedding per-module editors or duplicating per-module schemas inside `mix.js`.
3. **Shell synchronization (`#question-title`)**: `app.js` `updateShellLabels()` sets `#question-title` from static `i18n[lang].modules[activeModuleId]` on panel toggle, wrong answer, and language switch, which would overwrite the active sub-question's prompt in Mix mode.
4. **`#teacher-panel` isolation during `refreshLanguage()`**: `math.js`, `orthography.js`, and `flagsLogos.js` re-render `document.getElementById('teacher-panel')` inside `refreshLanguage(lang)`, which would clobber Mix's config panel when switching `PL <-> EN`.

## Decision
1. **Factory + Lazy Registry Discovery (`createMixModule`)**:
   - `js/modules/mix.js` exports `createMixModule(getModulesFn)` and `mixModule = createMixModule(() => MODULES)`.
   - Source modules are discovered dynamically at runtime via `getModulesFn().filter(m => m && m.id !== 'mix')`. The `() => MODULES` thunk avoids ES module top-level cyclic TDZ errors between `registry.js` and `mix.js` and allows isolated testing against arbitrary module registries (e.g., Flags-only `[clock, math, orthography, flags]`).
   - `mix.js` MUST NOT import any individual subject module (`clock.js`, `math.js`, `orthography.js`, `flagsLogos.js`) or dataset (`flagsLogosData.js`).
2. **Optional `EducationalModule` Extension Hooks**:
   - Existing required 5-method contract (`mountStage`, `mountConfig`, `generateQuestion`, `refreshLanguage`, `getRankingPayload`) remains unchanged.
   - Modules MAY implement two optional methods:
     - `getQuestionTitle(lang): string` — used by `app.js` `updateShellLabels()` before falling back to static `i18n[lang].modules[id]`. `mixModule` delegates this to the currently active source module.
     - `getSettingsSummary(lang): string` — used by `mixModule` to render each source module's read-only Inherited Settings Summary without knowing internal setting schemas. If a module does not implement `getSettingsSummary`, `mix.js` gracefully falls back to `getRankingPayload()?.mode` or `i18n[lang].mix.defaultSummary`.
   - `app.js` passes an optional `onSwitchModule(moduleId, { openPanel })` callback in `mountConfig(..., hooks)` so Mix's `Zmień →` / `Edit →` buttons can navigate directly to a source module tab while keeping `#teacher-panel` open.
3. **Sub-Stage & Config Panel Isolation in `mix.js`**:
   - `mixModule.mountStage()` renders `#mix-source-badge` and a dedicated `#mix-substage-container` inside `#stage-container`, mounting source stages only into `#mix-substage-container`.
   - `mixModule.refreshLanguage(lang)` delegates to `activeSourceMod.refreshLanguage(lang)`, refreshes `#mix-source-badge` and `#question-title`, and immediately re-renders Mix's own `#teacher-panel` DOM (or restores `#teacher-panel` if `mountConfig` was not called), preventing any source module from clobbering Mix's options UI.

## Alternatives Considered
1. **Hardcode per-module summary formatters inside `mix.js`**:
   - *Rejected*: Would couple `mix.js` to `flags_logos` (`continents`, `logoCategories`), `math`, and `orthography` schemas, violating portability to `akademia-bystrzaka`.
2. **Modify `math.js`, `orthography.js`, and `flagsLogos.js` `refreshLanguage(lang)` signatures to accept `{ skipConfig }` flags**:
   - *Rejected as primary mechanism*: Fragile if a future/edition module ignores the flag. Restoring/re-rendering `#teacher-panel` inside `mix.js` works defensively with all existing and future modules while leaving source module `refreshLanguage` behavior intact.
3. **Replicate source-module settings inside `mix` storage namespace**:
   - *Rejected*: Causes settings drift and violates the specification's single-source-of-truth requirement.

## Consequences
- **Positive**:
  - `js/modules/mix.js` is completely decoupled from `flagsLogos.js` / `LOGOS_DATA` and can be cherry-picked to `akademia-bystrzaka` with zero logo-specific edits.
  - Existing source modules retain 100% backward compatibility with all existing unit and integration tests.
  - Adding new subject modules in the future automatically includes them in Mix discovery.
- **Trade-offs & Risks**:
  - Calling `activeSourceMod.refreshLanguage(lang)` briefly writes to `#teacher-panel` before `mix.js` re-renders Mix's config DOM; synchronous execution inside the JS event loop ensures zero visual flicker in browsers and JSDOM, provided `mix.js` always re-renders/restores synchronously immediately afterward.
- **Compliance / Guardrails**:
  - `tests/mix.test.js` must verify dynamic discovery against a custom Flags-only registry (`flags` module without `flags_logos`) and statically/functionally ensure `mix.js` has no `flagsLogos` or `LOGOS_DATA` dependencies.
  - `tests/app.test.js` must verify `#question-title` and `#teacher-panel` preservation across `togglePanel()`, wrong answers, and `toggleLang()`.
