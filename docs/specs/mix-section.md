# Specification: Mix Quiz Section (`mix`)

- **Slug**: `mix-section`
- **Track**: `feature`
- **Status**: `Ready for Architecture`
- **Date**: `2026-12-02`

---

## 1. Problem Statement & Goal

**Akademia Bystrzaka (Smart Kids Academy)** currently offers four standalone educational sections (`clock`, `math`, `orthography`, `flags_logos`), each with its own tab, stage UI, configuration panel, and Top 10 leaderboard. While children can practice one subject at a time, there is no cross-disciplinary quiz mode that challenges them with a randomized mix of questions across subjects in a single streak.

**Goal**: Introduce a new **"Mix"** (`id: 'mix'`) section that dynamically dispatches each question to a randomly selected source module (`clock`, `math`, `orthography`, `flags_logos`), **inherits** each source module's active persisted settings from `moduleSettings.js` without duplicating their configuration controls, supports full PL/EN localization, maintains its own Top 10 leaderboard, and offers focused Mix-specific options (source selection, anti-repeat strategy, and source indicator badge).

---

## 2. Existing Codebase Findings

A thorough inspection of the repository (`main` and `stage` branches, both at commit `fda9a40`) revealed the following architectural facts and constraints:

### 2.1 Educational Module Contract (`js/modules/registry.js`, `js/app.js`)
- `MODULES` in `js/modules/registry.js` currently registers 4 modules: `['clock', 'math', 'orthography', 'flags_logos']`.
- Every module implements the 5-method contract verified by `tests/registry.test.js`:
  - `id: string`
  - `mountStage(stageContainer, lang)`
  - `mountConfig(configContainer, lang, hooks)` where `hooks = { onQuestionReady, onManualResetStreak }`
  - `generateQuestion(lang, randomize = true)` -> `{ correctAnswer: string, options: string[] }` (4 options)
  - `refreshLanguage(lang)` -> `{ correctAnswer: string, options: string[] }`
  - `getRankingPayload()` -> `{ moduleId, mode, meta }`
- **Existing test coupling**:
  - `tests/registry.test.js` asserts `MODULES.length === 4` and exact IDs `['clock', 'math', 'orthography', 'flags_logos']`.
  - `tests/app.test.js` asserts `#module-tabs button` count is `4`.
  - `tests/i18n.test.js` validates `pl` and `en` key parity across `modules`.

### 2.2 Persistent Settings & Inheritance (`js/moduleSettings.js`)
- All 4 source modules persist their settings in `localStorage` under `MODULE_SETTINGS_STORAGE_KEY` (`'zegar_module_settings_v1'`) using `loadModuleSettings(moduleId, defaults, sanitize)` and `saveModuleSettings(moduleId, patch)`:
  - `clock`: `{ mode: 'digital' | 'words' }` (default: `{ mode: 'digital' }`).
  - `math`: `{ grade: 1 | 2 | 3, ops: ('add' | 'sub' | 'mul' | 'div')[] }` (default: `{ grade: 1, ops: ['add', 'sub'] }`).
  - `orthography`: `{ grade: 1 | 2 | 3, categories: ('u_o' | 'rz_z' | 'ch_h')[], ruleFilter: 'all' | 'explainable' | 'memory', quizMode: 'gap' | 'word' | 'spot', showContextSentence: boolean }` (default: `{ grade: 1, categories: ['u_o', 'rz_z', 'ch_h'], ruleFilter: 'all', quizMode: 'gap', showContextSentence: true }`).
  - `flags_logos`: `{ quizType: 'flags' | 'logos', continents: string[], logoCategories: string[] }` (default: `{ quizType: 'flags', continents: [all 6], logoCategories: [all 6] }`).
- Crucially, **every source module already invokes `syncSettingsFromStorage()` inside `mountStage()`, `mountConfig()`, `generateQuestion()`, and `getRankingPayload()`**. Therefore, calling `sourceMod.generateQuestion(lang, true)` automatically reads and applies the latest persisted settings of that module—even if the user has not opened that module's tab in the current session.

### 2.3 Edition / Mode Split Findings ("Flaga/Logo" vs "tylko Flaga w wersji Akademia Bystrzaka")
- **Git & CI/CD state**:
  - `git branch -a` and `git ls-remote origin` contain only `main` and `stage`, both pointing to `fda9a40`. There are no separate edition branches (`flags-only`, `akademia-bystrzaka`, etc.) or tags.
  - `.github/workflows/ci.yml` runs `npm test` on `main` and `stage` (Node `22.x`, `24.x` on Ubuntu/Windows).
  - `.github/workflows/pages.yml` deploys `.` directly from `main` to GitHub Pages with no build step or environment variable injection.
  - `index.html`, `package.json`, `js/i18n.js`, `README.md`, and `README_EN.md` all name this application **Akademia Bystrzaka (Smart Kids Academy)** and include the full `flags_logos` module (`"🚩 Flaga/Logo"`).
- **Mode split inside `js/modules/flagsLogos.js` & `js/leaderboard.js`**:
  - `flagsLogos.js` contains two datasets in `js/modules/flagsLogosData.js`: `FLAGS_DATA` (197 country flags across 6 `FLAG_CONTINENTS`) and `LOGOS_DATA` (197 brand logos across 6 `LOGO_CATEGORIES`).
  - `flagsLogos.js` enforces a **single-choice** `quizType` (`'flags' | 'logos'`, defaulting to `'flags'`). There is currently no `'both'` option inside `flagsLogos.js`.
  - `leaderboard.js` splits `flags_logos` into two separate Top 10 storage buckets (`flags_logos_flags` and `flags_logos_logos`) via `resolveStorageBucketKey()`.
- **Gap & Stakeholder Resolution (`Zegar` vs `akademia-bystrzaka`)**:
  - `https://github.com/phxphoenix/Zegar` (this repo) includes the combined `"Flaga/Logo"` (`flags_logos`) module, whereas the separate business repository `https://github.com/phxphoenix/akademia-bystrzaka` removed brand logos due to copyright risk and includes only a `"Flagi"` module.
  - Consequently, Mix **must not** hardcode `flags_logos` or logo-specific imports (`LOGOS_DATA`). Instead, Mix must dynamically discover source modules from `MODULES` (all modules where `m.id !== 'mix'`) so the feature can be cleanly ported/cherry-picked to `akademia-bystrzaka` without breaking when `flags_logos` is replaced by a Flags-only module (`flags`). In `Zegar`, Mix inherits `flags_logos`'s persisted `quizType`, `continents`, and `logoCategories` without duplicating them.

### 2.4 Critical Integration Behaviors in `app.js` and Source Modules
Inspecting `app.js` and the 4 modules uncovered three non-trivial runtime behaviors that Mix must handle cleanly:
1. **`refreshLanguage(lang)` DOM overwrite hazard**:
   - `mathModule.refreshLanguage(lang)`, `orthographyModule.refreshLanguage(lang)`, and `flagsLogosModule.refreshLanguage(lang)` directly query `document.getElementById('teacher-panel')` and **overwrite it** with their own configuration panel DOM (`this.mountConfig(configContainer, ...)`).
   - If `mixModule.refreshLanguage(lang)` delegates to the active source module without restoring or isolating `#teacher-panel`, switching `PL <-> EN` while in Mix mode will clobber Mix's configuration panel!
2. **`#question-title` synchronization**:
   - `app.js` `updateShellLabels()` updates `#question-title` using `i18n[lang].modules[activeModuleId]`. It is called on `switchModule()`, `checkAnswer()` (both right and wrong!), `togglePanel()`, and `toggleLang()`.
   - `orthographyModule` and `flagsLogosModule` also mutate `#question-title` directly inside their `update*StageUI(lang)`, whereas `clockModule` and `mathModule` do **not** touch `#question-title`.
   - In Mix mode, if `app.js` calls `updateShellLabels()` (e.g., when clicking `⚙️ Opcje` or answering wrong) and `mix` uses a static generic `questionTitle`, `#question-title` would overwrite the specific prompt (e.g., *"Ile to jest?"* or *"Która godzina jest na zegarze?"*). Mix must ensure `#question-title` always reflects the currently active source question (both on new question generation AND after `updateShellLabels()`).
3. **`clock.js` config input references**:
   - `clockModule.generateQuestion(lang, true)` safely null-checks `#input-hour` and `#input-minute`, so calling it when Mix's config panel is mounted will not throw.
4. **Leaderboard badge fallback (`js/leaderboard.js`)**:
   - `formatEntryBadge()` in `js/leaderboard.js` falls through to Clock (`clockDigital` / `clockWords`) for any unknown `moduleId` that lacks `meta.customBadge`. Mix requires explicit `moduleId === 'mix'` badge formatting and i18n keys (`badges.mixPrefix`).

---

## 3. Scope Boundaries

### In Scope
- Adding `mixModule` (`id: 'mix'`) in `js/modules/mix.js` implementing the full `EducationalModule` contract and registering it in `js/modules/registry.js`.
- **Dynamic source-module discovery & edition portability**: Discovering available source modules dynamically from `MODULES` (`m.id !== 'mix'`) without hardcoding module imports (`clock.js`, `math.js`, `orthography.js`, `flagsLogos.js`) or `LOGOS_DATA`, ensuring clean portability to `phxphoenix/akademia-bystrzaka` (Flags-only edition).
- Pulling/inheriting active settings of each source module (`clock`, `math`, `orthography`, `flags_logos` / `flags`) via `moduleSettings.js` and the module's own `generateQuestion()` / `getRankingPayload()` without duplicating their configuration controls in Mix.
- Implementing all 4 approved Mix-specific options in `⚙️ Opcje`:
  1. Source Modules Filter (`includedModules`, multi-select, min. 1 active, all enabled by default)
  2. Selection Strategy (`selectionMode`: `'balanced'` anti-consecutive-repeat [default] vs `'random'`)
  3. Source Category Badge toggle (`showSourceBadge`: boolean, default `true`)
  4. Read-Only Inherited Settings Summary + Quick-Jump Links (`Zmień →` / `Edit →`) per source module
- Persisting Mix's own settings in `localStorage` under `zegar_module_settings_v1` (`mix` key) via `moduleSettings.js`.
- Dispatching question generation, stage mounting, visual/contextual hints, and language refreshing (`PL <-> EN`) to the currently active source module without breaking Mix's `#teacher-panel` or `#question-title`.
- Supporting streak scoring, wrong-answer reset, "Koniec na dziś / Pora spać" flow, and an independent `mix` Top 10 leaderboard in `js/leaderboard.js` (with Firebase RTDB + `localStorage` fallback and a dedicated Mix badge).
- Bilingual (`pl` / `en`) translations in `js/i18n.js`.
- Automated tests (`node:test` + `jsdom`) covering Mix logic, dynamic discovery/portability, settings inheritance, UI integration, i18n parity, and leaderboard formatting.

### Out of Scope (Non-Goals)
- Duplicating or embedding source-module editors (e.g., Math grade buttons, Clock hour/min inputs, Orthography rule filters, Flag continent checkboxes) inside Mix's `⚙️ Opcje` panel.
- Modifying the pedagogical content or question-generation algorithms of `clock`, `math`, `orthography`, or `flags_logos`.
- Introducing a build system, bundler, or backend server (must remain zero-build Vanilla ES Modules compatible with GitHub Pages).
- Timed/speed-run modes or per-module probability weight sliders in v1 (see Section 6).

---

## 4. Actors, Permissions & Security Boundaries

- **Actors**:
  - **Child / Player**: Selects the `Mix` tab, answers 4-option multiple-choice questions, toggles on-demand hints rendered by the active sub-module, uses "Koniec na dziś", and submits a player name (max 16 chars) on Top 10 qualification.
  - **Parent / Teacher**: Opens `⚙️ Opcje` to configure Mix-specific options (e.g., included source modules, selection mode, badge visibility) and configures per-module difficulty in each source tab.
- **Data & Client-Side Security Boundaries**:
  - All `localStorage` reads for `mix` settings MUST go through `loadModuleSettings('mix', DEFAULT_SETTINGS, sanitizeMixSettings)` with strict allowlist validation (`pickAllowedArray` / `pickAllowedValue`) so corrupted JSON or tampered `localStorage` cannot break Mix or cause an empty module pool.
  - Player names and leaderboard entries continue to follow existing `leaderboard.js` sanitization (`slice(0, 16)`, `textContent` rendering, score `> 0`).
  - No new external network endpoints or user-supplied HTML strings; all badge/summary text must be rendered safely (prefer `textContent` for dynamic values).

---

## 5. Functional Requirements & User Flows

### 5.1 Primary Flow
1. **Navigation, Dynamic Discovery & Initialization**:
   - The top `#module-tabs` bar displays the **"🎲 Mix"** tab alongside registered source tabs (in `Zegar`: `🕒 Zegar`, `🧮 Matematyka`, `✍️ Ortografia`, `🚩 Flaga/Logo`; in `akademia-bystrzaka`: whatever source modules are registered in `MODULES` with `id !== 'mix'`).
   - Mix discovers its available source modules dynamically from `MODULES` (filtering `m.id !== 'mix'`). Mix MUST NOT hardcode `'flags_logos'` or import `flagsLogos.js` / `flagsLogosData.js` / `LOGOS_DATA` directly.
   - Clicking **Mix** invokes `switchModule('mix')`, resets current streak `score = 0` (standard `app.js` behavior), mounts Mix's stage container and Mix's config panel (`⚙️ Opcje`), and generates the first random question from the enabled source modules.
2. **Settings Inheritance & Quick-Jump Summary**:
   - Mix **never** duplicates or stores copies of `clock.mode`, `math.grade`, `math.ops`, `orthography.*`, or `flags_logos.*` (`quizType`, `continents`, `logoCategories`).
   - Whenever Mix generates a question via a source module, that source module reads its own persisted settings from `moduleSettings.js` (`zegar_module_settings_v1`).
   - In `Zegar`, `flags_logos` inherits its persisted `quizType` (`'flags' | 'logos'`), `continents`, and `logoCategories`. In `akademia-bystrzaka`, a Flags-only module (`flags` or equivalent) inherits its own persisted settings automatically.
   - If a user changes a setting in `Math` (e.g., Grade 3, Multiplication only) and switches back to `Mix`, every subsequent `Math` question in `Mix` uses Grade 3 Multiplication only.
   - If a source module has never been configured by the user, its `DEFAULT_SETTINGS` apply automatically.
   - Inside Mix's `⚙️ Opcje` panel, a **read-only Inherited Settings Summary** shows each source module's active settings (derived cleanly from module metadata / `getRankingPayload()` / i18n without coupling to `LOGOS_DATA`) alongside a **"Zmień →" / "Edit →"** quick-jump button that switches directly to that source module's tab.
3. **Random Module Dispatch & Stage Rendering**:
   - On `generateQuestion(lang, true)`, Mix selects one source module from its active `includedModules` list (according to the chosen selection strategy).
   - Mix mounts the selected source module's stage inside a dedicated sub-stage container inside `#stage-container` (so Mix can optionally display a Mix source indicator badge above it without the source module overwriting Mix's badge).
   - Mix calls `sourceMod.generateQuestion(lang, true)` and returns `{ correctAnswer, options }` to `app.js`.
   - `#question-title` is updated to the exact localized prompt corresponding to the selected source module (and its active sub-mode, e.g. `orthography` `gap`/`word`/`spot` or `flags_logos` `flags`/`logos`).
   - On-demand visual/educational hints inside the mounted source stage (`#math-hint-btn`, `#ortho-hint-btn`, `#fl-hint-btn`) work identically to standalone mode.
4. **Language Toggle (`PL <-> EN`)**:
   - Clicking `🌐 PL/EN` calls `mixModule.refreshLanguage(lang)`.
   - Mix translates the **current** active sub-question in-place (without rolling a new random module or new question), keeps Mix's own `#teacher-panel` config intact (not overwritten by the sub-module's `refreshLanguage`), and updates `#question-title`, Mix badges, and inherited settings summary in the new language.
5. **Streak, Bedtime Flow & Leaderboard**:
   - Answering correctly increments `appState.score` by 1 and after `1200ms` calls `mixModule.generateQuestion(lang, true)`, which picks the next random source module and question.
   - Answering incorrectly or clicking **🌙 Koniec na dziś** checks `qualifiesForTop10` against the dedicated `mix` leaderboard bucket (`byModule.mix` / `/leaderboard/mix.json`), displaying a Mix-specific modal header and saving entries with `moduleId: 'mix'`, `mode: 'mix'`, and `meta` describing active Mix configuration.

### 5.2 Edge & Error Flows
- **Single source module enabled**: If the parent leaves only 1 source module enabled in Mix options, Mix blocks unchecking that last module (consistent with `math`, `orthography`, and `flags_logos` multi-select rules) and reliably generates questions from that 1 module without infinite loops in anti-repeat logic.
- **Corrupted `localStorage` for `mix` or source modules**: `sanitizeMixSettings` falls back to valid defaults; source modules fall back to their own valid defaults.
- **Panel toggle / wrong answer / shell label refresh**: Calling `updateShellLabels()` in `app.js` must NOT overwrite the active sub-question's `#question-title` with a generic placeholder while a specific source question is displayed.

---

## 6. Approved Mix Configuration Options (v1)

Because Mix does **not** duplicate per-module settings, its `⚙️ Opcje` panel stays clean and focused on cross-module orchestration. All four Mix-specific options below are **approved** for v1:

| Option | Type & Control | Default | Persistence Key (`mix.*`) | Behavior & Rationale |
| :--- | :--- | :--- | :--- | :--- |
| **1. Source Modules Filter** | Multi-select pill buttons dynamically populated from `MODULES.filter(m => m.id !== 'mix')` (e.g., `🕒 Zegar`, `🧮 Matematyka`, `✍️ Ortografia`, `🚩 Flaga/Logo` in `Zegar`, or `🚩 Flagi` in `akademia-bystrzaka`), with min. 1 active lock | All discovered source modules enabled | `includedModules: string[]` | Lets parents/kids tailor Mix (e.g., Math + Orthography before a school test). Dynamic discovery ensures portability when `flags_logos` is absent or replaced by `flags`. |
| **2. Selection Strategy** | Single-choice toggle: `🔄 Zbalansowany (bez powtórzeń z rzędu)` vs `🎲 Czysty los` | `'balanced'` | `selectionMode: 'balanced' \| 'random'` | Balanced mode avoids consecutive repeats of the same source module when ≥ 2 modules are active; Random picks uniformly on each question. |
| **3. Source Category Badge** | Checkbox: `🏷️ Pokazuj plakietkę działu (skąd pochodzi pytanie)` | `true` | `showSourceBadge: boolean` | Displays a badge such as `🎲 Mix • 🧮 Matematyka` on the stage so children see which subject is active. Toggleable off for a "mystery challenge" feel. |
| **4. Inherited Settings Summary + Quick-Jump Links** | Read-only status list in `#teacher-panel` + `Zmień →` / `Edit →` button per source module | Always shown | N/A (read-only) | Shows active inherited settings per module (e.g. `Kl. 2 • ➕➖`) and switches directly to that module's tab on click so parents can edit them at the source. |
| *(Out of Scope for v1)* Timer / Weighted Sliders | Countdown timer or % weights per subject | Excluded | — | Conflicts with the app's stress-free/bedtime philosophy (`README_EN.md`) and clutters the parent panel. |

---

## 7. Acceptance Criteria (Traceability Source)

- **AC-1 (Module Registration & Navigation)**:
  - **Given** the application loads `index.html` and `js/app.js`,
  - **When** the module tabs render in `#module-tabs`,
  - **Then** the `Mix` tab (`id: 'mix'`) is present in `MODULES`, satisfies the 5-method `EducationalModule` contract, and clicking it mounts the Mix stage and config panel and renders 4 answer options.

- **AC-2 (Random Cross-Module Question Dispatch)**:
  - **Given** Mix is active with at least 2 source modules enabled (e.g., `clock`, `math`, `orthography`, `flags_logos`),
  - **When** `generateQuestion(lang, true)` is invoked repeatedly (e.g., 30 times),
  - **Then** generated questions come from multiple enabled source modules, each renders its corresponding stage UI (e.g., `#clock-svg`, `#math-expression`, `#ortho-stage-body`, `#fl-stage-body`), and each returns 4 options containing `correctAnswer`.

- **AC-3 (Settings Inheritance — No Duplication)**:
  - **Given** the user configures `math` (e.g., `grade: 3`, `ops: ['mul']`), `clock` (`mode: 'words'`), `orthography` (`grade: 2`, `quizMode: 'spot'`), and `flags_logos` (`quizType: 'logos'`, `logoCategories: ['tech']` or `quizType: 'flags'`, `continents: ['europe']`) via `moduleSettings.js` / respective tabs,
  - **When** the user switches to `Mix` and generates questions,
  - **Then** Mix does not render per-module settings editors in its config panel, and every dispatched question strictly obeys the source module's persisted settings (e.g., Math only generates Grade 3 multiplication; Clock generates word-format answers; `flags_logos` respects the active `quizType`, `continents`, and `logoCategories`).

- **AC-4 (Source Module Filter & Minimum-1 Guard)**:
  - **Given** Mix's `⚙️ Opcje` panel is open,
  - **When** the user deselects all source modules except one (e.g., `math`) and then clicks the last active module button again,
  - **Then** the last active module remains selected (min. 1 guard), all subsequent Mix questions come solely from that module, and the `includedModules` array is persisted to `zegar_module_settings_v1` in `localStorage`.

- **AC-5 (Balanced / Anti-Consecutive-Repeat Selection)**:
  - **Given** Mix is configured with `selectionMode: 'balanced'` and ≥ 2 source modules enabled,
  - **When** consecutive questions are generated (`generateQuestion(lang, true)`),
  - **Then** two consecutive questions never come from the exact same source module.

- **AC-6 (Source Category Badge Toggle)**:
  - **Given** Mix is active,
  - **When** `showSourceBadge` is `true` (default), a Mix source badge indicating the active subject is visible on the stage; when `showSourceBadge` is toggled to `false`, the Mix source badge is hidden and this preference persists across sessions.

- **AC-7 (Question Title & Shell Sync)**:
  - **Given** Mix displays a question from any source module (including `clock` or `math` or `orthography` in `spot` mode or `flags_logos` in `flags` mode),
  - **When** the question is generated, or the user toggles `⚙️ Opcje`, or submits a wrong answer,
  - **Then** `#question-title` accurately matches the active source module/mode's question title and is not overwritten by an incorrect or generic label.

- **AC-8 (Language Switching Preservation)**:
  - **Given** Mix is displaying a question (e.g., a Clock or Flag question) and Mix's `#teacher-panel` is mounted,
  - **When** the user clicks `🌐 PL/EN` (`toggleLang()`),
  - **Then** the current question's options, stage UI, `#question-title`, and Mix's `#teacher-panel` config UI all update to the target language **without** changing the current sub-question and **without** `#teacher-panel` being overwritten by the source module's config UI.

- **AC-9 (On-Demand Hints in Mix)**:
  - **Given** Mix displays a question from `math`, `orthography`, or `flags_logos`,
  - **When** the user clicks the sub-module's hint button (`#math-hint-btn`, `#ortho-hint-btn`, or `#fl-hint-btn`),
  - **Then** the hint box expands with the contextual hint for that question, and resets to hidden on the next generated question.

- **AC-10 (Streak, Bedtime Flow & Independent Top 10 Leaderboard)**:
  - **Given** the user achieves a streak score > 0 in `Mix` and either answers incorrectly or clicks `🌙 Koniec na dziś`,
  - **When** the score qualifies for Top 10,
  - **Then** the score is saved under `moduleId: 'mix'` (`byModule.mix`), displayed in the Mix Top 10 modal with a dedicated Mix badge (not falling back to a Clock badge), and does not mix with `clock`, `math`, `orthography`, or `flags_logos` leaderboards.

- **AC-11 (Corrupted Storage Resilience)**:
  - **Given** `localStorage` (`zegar_module_settings_v1`) contains invalid JSON or invalid `mix` fields (e.g., `includedModules: ['unknown']` or `[]`, `selectionMode: 'invalid'`),
  - **When** Mix initializes or generates a question,
  - **Then** `sanitizeMixSettings` safely recovers to `DEFAULT_SETTINGS` without throwing errors.

- **AC-12 (Bilingual Dictionary Parity)**:
  - **Given** `js/i18n.js`,
  - **When** `tests/i18n.test.js` validates `pl` and `en` structures,
  - **Then** all `mix` keys under `modules.mix`, `badges`, and `i18n[lang].mix` exist and match in both `pl` and `en`.

- **AC-13 (Dynamic Module Discovery & `akademia-bystrzaka` Edition Portability)**:
  - **Given** Mix operates without hardcoding `flags_logos` or importing `flagsLogos.js` / `flagsLogosData.js` / `LOGOS_DATA`, and is tested against an arbitrary set of registered non-`mix` modules (including a Flags-only registry without `flags_logos`, e.g. `clock`, `math`, `orthography`, `flags`),
  - **When** Mix initializes, sanitizes `includedModules`, renders its config panel, and generates questions,
  - **Then** Mix dynamically discovers only the registered non-`mix` modules, gracefully formats inherited summaries and badges without logo assumptions, and runs with zero errors.

- **AC-14 (Read-Only Inherited Settings Summary & Quick-Jump Links)**:
  - **Given** Mix's `⚙️ Opcje` panel is open,
  - **When** the config panel renders,
  - **Then** each discovered source module shows a read-only summary of its active inherited settings (e.g. Math grade/ops, Clock mode, Orthography grade/mode, Flags/Logos mode/filters) alongside a quick-jump (`Zmień →` / `Edit →`) button that switches directly to that module's tab when clicked.

---

## 8. Data, Migration & Non-Functional Requirements

- **Data / Storage Impact**:
  - `localStorage['zegar_module_settings_v1']` gains a new optional `"mix"` namespace (where `includedModules` dynamically defaults to all registered source module IDs where `id !== 'mix'`):
    ```json
    {
      "mix": {
        "includedModules": ["clock", "math", "orthography", "flags_logos"],
        "selectionMode": "balanced",
        "showSourceBadge": true
      }
    }
    ```
  - `localStorage['zegar_leaderboards_by_module_v2']` and Firebase RTDB `/leaderboard/mix.json` gain an independent `"mix"` bucket; existing module buckets remain untouched (backward compatible, no migration needed).
- **Performance & Reliability**:
  - Zero-build native ES Modules (`type="module"`); no external dependencies added.
  - Question dispatch latency remains synchronous and instantaneous (< 5 ms in browser/JSDOM).
- **Accessibility & UX**:
  - All new buttons and checkboxes use semantic `<button type="button">` / `<label><input type="checkbox">` controls matching existing Tailwind classes and mobile focus styles.
- **Testability**:
  - Existing tests in `tests/registry.test.js` and `tests/app.test.js` that hardcode `4` modules/tabs will be updated to reflect the 5th `mix` module, alongside dedicated unit & integration tests for `mix`.

---

## 9. Risks, Stakeholder Decisions & Open Questions

### Stakeholder Decisions (Resolved)
- **OQ-1 (Edition Branching: `Zegar` vs `akademia-bystrzaka`)**: Resolved. `Zegar` keeps `flags_logos` (and Mix inherits its persisted `quizType`, `continents`, and `logoCategories`), while `akademia-bystrzaka` has a Flags-only module (`flags`). Mix discovers source modules dynamically from `MODULES` (`m.id !== 'mix'`) and never hardcodes `flags_logos` or imports `LOGOS_DATA`, ensuring seamless portability between both repositories.
- **OQ-2 (Extra Mix Options)**: Resolved. All 4 options in Section 6 are approved for v1 (`includedModules` min. 1 active, `selectionMode` `'balanced'` default vs `'random'`, `showSourceBadge` default `true`, and Read-Only Inherited Settings Summary + Quick-Jump Links).

### Open Questions
- None (all resolved).

### Architectural Risks (Non-Blocking)
- **R-1 (`refreshLanguage` side effects in existing modules)**: Because `math.js`, `orthography.js`, and `flagsLogos.js` re-render `#teacher-panel` inside `refreshLanguage()`, `sdlc-architect` should design a clean mechanism (either a non-clobbering parameter/hook or Mix re-mounting `#teacher-panel` right after sub-module `refreshLanguage`) without breaking existing module tests.
- **R-2 (`#question-title` clobbering in `app.js`)**: `app.js` `updateShellLabels()` resets `#question-title` on panel toggle and wrong answers; `sdlc-architect` should allow `activeMod.getQuestionTitle?.(lang)` (or equivalent) so Mix preserves the active sub-question's title.
- **R-3 (Clean cherry-pick / port to `akademia-bystrzaka`)**: Keep Mix's source discovery, settings summary formatting, and `i18n` labels decoupled from `flagsLogosData.js` / `LOGOS_DATA` (e.g., via module contract metadata or `getRankingPayload()` + `i18n` lookup) so `git cherry-pick` or porting into `akademia-bystrzaka` requires zero logo-related edits in `js/modules/mix.js`.
