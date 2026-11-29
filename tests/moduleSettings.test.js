import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createTestDOM } from './helpers/dom.js';
import {
  MODULE_SETTINGS_STORAGE_KEY,
  loadModuleSettings,
  saveModuleSettings,
  clearModuleSettings,
  pickAllowedValue,
  pickAllowedArray
} from '../js/moduleSettings.js';
import { clockModule } from '../js/modules/clock.js';
import { mathModule } from '../js/modules/math.js';
import { orthographyModule } from '../js/modules/orthography.js';
import { flagsLogosModule } from '../js/modules/flagsLogos.js';

describe('moduleSettings - Trwały zapis ustawień modułów między sesjami', () => {
  let env;

  beforeEach(() => {
    env = createTestDOM();
  });

  it('obsługuje uniwersalny zapis i odczyt dla dowolnego (również przyszłego) modułu', () => {
    const defaults = { level: 'easy', topics: ['shapes', 'angles'] };
    assert.deepStrictEqual(loadModuleSettings('geometry', defaults), defaults);

    saveModuleSettings('geometry', { level: 'hard', topics: ['triangles'] });
    const snapshot = localStorage.getItem(MODULE_SETTINGS_STORAGE_KEY);
    assert.ok(snapshot, 'Dane powinny być zapisane w localStorage');

    // Symulacja nowej sesji przeglądarki
    env = createTestDOM();
    localStorage.setItem(MODULE_SETTINGS_STORAGE_KEY, snapshot);

    const restored = loadModuleSettings('geometry', defaults);
    assert.deepStrictEqual(restored, { level: 'hard', topics: ['triangles'] });

    clearModuleSettings('geometry');
    assert.deepStrictEqual(loadModuleSettings('geometry', defaults), defaults);
  });

  it('bezpiecznie radzi sobie z uszkodzonym JSON i nieprawidłowymi wartościami w localStorage', () => {
    localStorage.setItem(MODULE_SETTINGS_STORAGE_KEY, '{uszkodzony_json');
    assert.deepStrictEqual(loadModuleSettings('clock', { mode: 'digital' }), { mode: 'digital' });

    assert.strictEqual(pickAllowedValue('invalid', ['digital', 'words'], 'digital'), 'digital');
    assert.deepStrictEqual(pickAllowedArray(['bad', 'add', 'add'], ['add', 'sub'], ['add', 'sub']), ['add']);
    assert.deepStrictEqual(pickAllowedArray([], ['add', 'sub'], ['add', 'sub']), ['add', 'sub']);

    // Uszkodzone struktury dla istniejących modułów
    localStorage.setItem(
      MODULE_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        clock: { mode: 'unknown_mode' },
        math: { grade: 99, ops: [] },
        orthography: { grade: -1, categories: ['wrong'], ruleFilter: 'none', quizMode: 'bad', showContextSentence: 'yes' },
        flags_logos: { quizType: 'cars', continents: [], logoCategories: ['invalid'] }
      })
    );

    assert.strictEqual(clockModule.getRankingPayload().mode, 'digital');
    assert.deepStrictEqual(mathModule.getRankingPayload().meta, { grade: 1, ops: ['add', 'sub'] });
    assert.deepStrictEqual(orthographyModule.getRankingPayload().meta, {
      grade: 1,
      categories: ['u_o', 'rz_z', 'ch_h'],
      ruleFilter: 'all',
      quizMode: 'gap'
    });
    assert.strictEqual(flagsLogosModule.getRankingPayload().mode, 'flags');
    assert.strictEqual(flagsLogosModule.getRankingPayload().meta.continents.length, 6);
  });

  it('trwale zapisuje i odtwarza ustawienia modułu Zegar po restarcie sesji', () => {
    let stage = document.getElementById('stage-container');
    let config = document.getElementById('teacher-panel');

    clockModule.mountStage(stage, 'pl');
    clockModule.mountConfig(config, 'pl', {});

    const modeSelect = document.getElementById('mode-select');
    modeSelect.value = 'words';
    modeSelect.dispatchEvent(new env.window.Event('change'));

    const savedSnapshot = localStorage.getItem(MODULE_SETTINGS_STORAGE_KEY);

    // Nowa sesja przeglądarki z zachowanym localStorage
    env = createTestDOM();
    localStorage.setItem(MODULE_SETTINGS_STORAGE_KEY, savedSnapshot);
    stage = document.getElementById('stage-container');
    config = document.getElementById('teacher-panel');

    clockModule.mountStage(stage, 'pl');
    clockModule.mountConfig(config, 'pl', {});
    const q = clockModule.generateQuestion('pl', true);

    assert.strictEqual(document.getElementById('mode-select').value, 'words');
    assert.strictEqual(clockModule.getRankingPayload().mode, 'words');
    assert.ok(!/^\d{2}:\d{2}$/.test(q.correctAnswer), 'Odpowiedź po restarcie powinna pozostać w trybie słownym');
  });

  it('trwale zapisuje i odtwarza ustawienia modułu Matematyka (klasa i działania)', () => {
    let stage = document.getElementById('stage-container');
    let config = document.getElementById('teacher-panel');

    mathModule.mountStage(stage, 'pl');
    mathModule.mountConfig(config, 'pl', {});

    // Wybór Klasy 3 oraz wyłącznie mnożenia i dzielenia
    config.querySelector('button[data-grade="3"]').click();
    config.querySelector('button[data-op="mul"]').click();
    config.querySelector('button[data-op="div"]').click();
    config.querySelector('button[data-op="add"]').click();
    config.querySelector('button[data-op="sub"]').click();

    const savedSnapshot = localStorage.getItem(MODULE_SETTINGS_STORAGE_KEY);

    // Nowa sesja
    env = createTestDOM();
    localStorage.setItem(MODULE_SETTINGS_STORAGE_KEY, savedSnapshot);
    stage = document.getElementById('stage-container');
    config = document.getElementById('teacher-panel');

    mathModule.mountStage(stage, 'pl');
    mathModule.mountConfig(config, 'pl', {});
    mathModule.generateQuestion('pl', true);

    const payload = mathModule.getRankingPayload();
    assert.strictEqual(payload.meta.grade, 3);
    assert.deepStrictEqual(payload.meta.ops.sort(), ['div', 'mul']);
    assert.ok(config.querySelector('button[data-grade="3"]').classList.contains('bg-indigo-600'));
    assert.ok(config.querySelector('button[data-op="mul"]').classList.contains('bg-emerald-600'));
    assert.ok(!config.querySelector('button[data-op="add"]').classList.contains('bg-emerald-600'));
  });

  it('trwale zapisuje i odtwarza wszystkie 5 ustawień modułu Ortografia', () => {
    let stage = document.getElementById('stage-container');
    let config = document.getElementById('teacher-panel');

    orthographyModule.mountStage(stage, 'pl');
    orthographyModule.mountConfig(config, 'pl', {});

    // Zmiana: Klasa 2, wyłączenie u_o, reguła memory, tryb word, wyłączenie zdania kontekstowego
    config.querySelector('button[data-grade="2"]').click();
    config.querySelector('button[data-cat="u_o"]').click();
    config.querySelector('button[data-rule="memory"]').click();

    const modeSelect = document.getElementById('ortho-mode-select');
    modeSelect.value = 'word';
    modeSelect.dispatchEvent(new env.window.Event('change'));

    const contextCheckbox = document.getElementById('ortho-context-checkbox');
    contextCheckbox.checked = false;
    contextCheckbox.dispatchEvent(new env.window.Event('change'));

    const savedSnapshot = localStorage.getItem(MODULE_SETTINGS_STORAGE_KEY);

    // Nowa sesja
    env = createTestDOM();
    localStorage.setItem(MODULE_SETTINGS_STORAGE_KEY, savedSnapshot);
    stage = document.getElementById('stage-container');
    config = document.getElementById('teacher-panel');

    orthographyModule.mountStage(stage, 'pl');
    orthographyModule.mountConfig(config, 'pl', {});
    orthographyModule.generateQuestion('pl', true);

    const payload = orthographyModule.getRankingPayload();
    assert.strictEqual(payload.mode, 'word');
    assert.strictEqual(payload.meta.grade, 2);
    assert.deepStrictEqual(payload.meta.categories.sort(), ['ch_h', 'rz_z']);
    assert.strictEqual(payload.meta.ruleFilter, 'memory');
    assert.strictEqual(document.getElementById('ortho-mode-select').value, 'word');
    assert.strictEqual(document.getElementById('ortho-context-checkbox').checked, false);
    assert.ok(!document.getElementById('ortho-stage-body').innerHTML.includes('„'), 'Zdanie kontekstowe powinno pozostać ukryte');
  });

  it('trwale zapisuje i odtwarza ustawienia modułu Flaga/Logo (tryb, kontynenty i kategorie marek)', () => {
    let stage = document.getElementById('stage-container');
    let config = document.getElementById('teacher-panel');

    flagsLogosModule.mountStage(stage, 'pl');
    flagsLogosModule.mountConfig(config, 'pl', {});

    // Ogranicz kontynenty do Europy i Azji
    for (const cont of ['africa', 'north_america', 'south_america', 'oceania']) {
      config.querySelector(`button[data-continent="${cont}"]`).click();
    }

    // Przełącz na Logotypy i zostaw tylko automotive + tech
    config.querySelector('button[data-quiz-type="logos"]').click();
    for (const cat of ['fashion', 'food', 'entertainment', 'other']) {
      config.querySelector(`button[data-logo-cat="${cat}"]`).click();
    }

    const savedSnapshot = localStorage.getItem(MODULE_SETTINGS_STORAGE_KEY);

    // Nowa sesja
    env = createTestDOM();
    localStorage.setItem(MODULE_SETTINGS_STORAGE_KEY, savedSnapshot);
    stage = document.getElementById('stage-container');
    config = document.getElementById('teacher-panel');

    flagsLogosModule.mountStage(stage, 'pl');
    flagsLogosModule.mountConfig(config, 'pl', {});
    flagsLogosModule.generateQuestion('pl', true);

    const logosPayload = flagsLogosModule.getRankingPayload();
    assert.strictEqual(logosPayload.mode, 'logos');
    assert.deepStrictEqual(logosPayload.meta.categories.sort(), ['automotive', 'tech']);
    assert.ok(document.getElementById('fl-logo-svg'), 'Po restarcie powinien załadować się tryb logotypów');

    // Po przełączeniu na Flagi kontynenty również pamiętają wcześniejszy wybór (Europa + Azja)
    config.querySelector('button[data-quiz-type="flags"]').click();
    const flagsPayload = flagsLogosModule.getRankingPayload();
    assert.deepStrictEqual(flagsPayload.meta.continents.sort(), ['asia', 'europe']);
  });
});
