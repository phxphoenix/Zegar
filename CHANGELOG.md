# Changelog

All notable changes to **Akademia Bystrzaka (Zegar)** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.0] - 2026-12-02

### Added
- **Mix Quiz Section (`mix`)**: New cross-disciplinary quiz tab (`🎲 Mix`) in `js/modules/mix.js` and `js/modules/registry.js` that dynamically discovers registered non-`mix` source modules and dispatches randomized questions across subjects.
- **Mix Configuration Panel**:
  - Source module filter (`includedModules`) with multi-select toggles and a minimum-1 active guard, persisted in `localStorage`.
  - Selection strategy toggle (`selectionMode`: `'balanced'` anti-consecutive-repeat default vs `'random'`).
  - Toggleable source category indicator badge (`showSourceBadge`) on the quiz stage.
  - Read-only Inherited Settings Summary per source module via `getSettingsSummary(lang)` hooks (`clock`, `math`, `orthography`, `flags_logos`) with `Zmień →` / `Edit →` quick-jump navigation buttons.
- **Mix Top 10 Leaderboard**: Dedicated `mix` bucket (`byModule.mix` / `/leaderboard/mix.json`) and Mix badge formatting in `js/leaderboard.js`.
- **Bilingual Localization**: Full `pl` and `en` translation coverage for `modules.mix`, `badges.mix*`, and `mix.*` in `js/i18n.js`.
- **Architecture & Tests**: Added `docs/specs/mix-section.md`, `docs/adr/0001-mix-dynamic-dispatch-and-edition-portability.md`, `tests/mix.test.js`, and expanded `tests/registry.test.js`, `tests/i18n.test.js`, `tests/leaderboard.test.js`, and `tests/app.test.js` (107 passing tests across 19 suites).

### Changed
- **App Shell Lifecycle (`js/app.js`)**: Added `getQuestionTitle(lang)` delegation in `updateShellLabels()`, `onSwitchModule` hook in `mountConfig()`, and `#teacher-panel` isolation in `mixModule.refreshLanguage(lang)` so language toggles, panel toggles, and wrong answers preserve the active sub-question title and Mix configuration UI.

## [1.0.0] - 2026-11-08

### Added
- Initial release of Akademia Bystrzaka with standalone Clock (`clock`), Math (`math`), Orthography (`orthography`), and Flag/Logo (`flags_logos`) quiz modules, persistent settings, bilingual PL/EN support, and Firebase RTDB / `localStorage` Top 10 leaderboards.
