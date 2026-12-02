import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createTestDOM } from './helpers/dom.js';
import { MODULE_SETTINGS_STORAGE_KEY, saveModuleSettings } from '../js/moduleSettings.js';
import { clockModule } from '../js/modules/clock.js';
import { mathModule } from '../js/modules/math.js';
import { orthographyModule } from '../js/modules/orthography.js';
import { flagsLogosModule } from '../js/modules/flagsLogos.js';
import { createMixModule, mixModule } from '../js/modules/mix.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIX_SOURCE_PATH = path.resolve(__dirname, '../js/modules/mix.js');

function createMockFlagsOnlyModule() {
  let currentLang = 'pl';
  let currentPair = { pl: 'Polska', en: 'Poland' };
  return {
    id: 'flags',
    navLabel: '🚩 Flagi',
    mountStage(stageContainer, lang) {
      currentLang = lang;
      stageContainer.innerHTML = `<div id="mock-flags-stage">${lang}</div>`;
    },
    mountConfig(configContainer, lang) {
      currentLang = lang;
      configContainer.innerHTML = '<div id="mock-flags-config">Flags config</div>';
    },
    generateQuestion(lang) {
      currentLang = lang;
      currentPair = { pl: 'Polska', en: 'Poland' };
      const stage = document.getElementById('mock-flags-stage');
      if (stage) stage.textContent = currentPair[lang] || currentPair.pl;
      return {
        correctAnswer: currentPair[lang] || currentPair.pl,
        options:
          lang === 'en'
            ? ['Poland', 'Germany', 'France', 'Spain']
            : ['Polska', 'Niemcy', 'Francja', 'Hiszpania']
      };
    },
    refreshLanguage(lang) {
      currentLang = lang;
      // Symulacja modułu, który nadpisuje #teacher-panel
      const panel = document.getElementById('teacher-panel');
      if (panel) {
        panel.innerHTML = '<div id="clobbered-by-mock-flags">Clobbered</div>';
      }
      return this.generateQuestion(lang);
    },
    getRankingPayload() {
      return {
        moduleId: 'flags',
        mode: 'flags',
        meta: { continents: ['europe'] }
      };
    },
    getQuestionTitle(lang) {
      return lang === 'en' ? 'Which country flag is this?' : 'Do jakiego kraju należy ta flaga?';
    },
    getSettingsSummary(lang) {
      return lang === 'en' ? '🚩 Flags • Europe' : '🚩 Flagi • Europa';
    }
  };
}

describe('mix - Moduł Mix (dynamiczne łączenie działów)', () => {
  const fullModules = () => [clockModule, mathModule, orthographyModule, flagsLogosModule, mixModule];

  beforeEach(() => {
    createTestDOM();
  });

  it('spełnia 5-metodowy kontrakt EducationalModule oraz opcjonalne getQuestionTitle (AC-1, AC-7)', () => {
    const mix = createMixModule(fullModules);
    assert.strictEqual(mixModule.id, 'mix');
    assert.strictEqual(mix.id, 'mix');

    const requiredMethods = [
      'mountStage',
      'mountConfig',
      'generateQuestion',
      'refreshLanguage',
      'getRankingPayload',
      'getQuestionTitle'
    ];
    for (const methodName of requiredMethods) {
      assert.strictEqual(typeof mix[methodName], 'function', `Brak metody ${methodName}`);
      assert.strictEqual(typeof mixModule[methodName], 'function', `Brak metody ${methodName} w mixModule`);
    }
  });

  it('jest przenośny do akademia-bystrzaka: brak odniesień do flags_logos/LOGOS_DATA i dynamiczne odkrywanie (AC-13)', () => {
    const sourceCode = fs.readFileSync(MIX_SOURCE_PATH, 'utf8');
    assert.ok(!sourceCode.includes('flags_logos'), 'mix.js nie może zawierać odniesień do flags_logos');
    assert.ok(!sourceCode.includes('flagsLogos'), 'mix.js nie może zawierać odniesień do flagsLogos');
    assert.ok(!sourceCode.includes('LOGOS_DATA'), 'mix.js nie może zawierać odniesień do LOGOS_DATA');

    const mockFlags = createMockFlagsOnlyModule();
    const customRegistry = [clockModule, mathModule, orthographyModule, mockFlags];
    const mix = createMixModule(() => [...customRegistry, mix]);

    const stage = document.getElementById('stage-container');
    const config = document.getElementById('teacher-panel');
    mix.mountStage(stage, 'pl');
    mix.mountConfig(config, 'pl', {});

    const sourceBtns = Array.from(config.querySelectorAll('.mix-source-btn')).map(b =>
      b.getAttribute('data-module-id')
    );
    assert.deepStrictEqual(sourceBtns, ['clock', 'math', 'orthography', 'flags']);

    const summaryRows = Array.from(config.querySelectorAll('.mix-summary-row'));
    assert.strictEqual(summaryRows.length, 4);
    assert.ok(summaryRows[3].textContent.includes('🚩 Flagi • Europa'));

    const q = mix.generateQuestion('pl', true);
    assert.strictEqual(q.options.length, 4);
    assert.ok(q.options.includes(q.correctAnswer));
  });

  it('losuje pytania z wielu włączonych działów i renderuje ich sceny w #mix-substage-container (AC-2)', () => {
    const mix = createMixModule(fullModules);
    const stage = document.getElementById('stage-container');
    const config = document.getElementById('teacher-panel');

    mix.mountStage(stage, 'pl');
    mix.mountConfig(config, 'pl', {});

    const seenStages = new Set();
    for (let i = 0; i < 30; i++) {
      const q = mix.generateQuestion('pl', true);
      assert.strictEqual(q.options.length, 4);
      assert.strictEqual(new Set(q.options).size, 4);
      assert.ok(q.options.includes(q.correctAnswer));

      const substage = document.getElementById('mix-substage-container');
      assert.ok(substage, 'Brak kontenera #mix-substage-container');

      if (substage.querySelector('#clock-svg')) seenStages.add('clock');
      if (substage.querySelector('#math-expression')) seenStages.add('math');
      if (substage.querySelector('#ortho-stage-body')) seenStages.add('orthography');
      if (substage.querySelector('#fl-stage-body')) seenStages.add('flags_logos');
    }

    assert.ok(seenStages.size >= 2, `Oczekiwano co najmniej 2 różnych scen, wylosowano: ${Array.from(seenStages)}`);
  });

  it('dziedziczy trwałe ustawienia modułów źródłowych bez duplikowania ich kontrolek (AC-3)', () => {
    saveModuleSettings('clock', { mode: 'words' });
    saveModuleSettings('math', { grade: 3, ops: ['mul'] });
    saveModuleSettings('orthography', { grade: 2, categories: ['rz_z'], quizMode: 'spot' });
    saveModuleSettings('flags_logos', { quizType: 'logos', logoCategories: ['tech'] });

    const mix = createMixModule(fullModules);
    const stage = document.getElementById('stage-container');
    const config = document.getElementById('teacher-panel');
    mix.mountStage(stage, 'pl');
    mix.mountConfig(config, 'pl', {});

    // Brak zduplikowanych edytorów z modułów źródłowych w panelu Mix
    assert.strictEqual(config.querySelector('#input-hour'), null);
    assert.strictEqual(config.querySelector('.math-grade-btn'), null);
    assert.strictEqual(config.querySelector('.ortho-grade-btn'), null);
    assert.strictEqual(config.querySelector('.fl-type-btn'), null);

    // 1. Zegar w trybie słownym
    saveModuleSettings('mix', { includedModules: ['clock'], selectionMode: 'balanced', showSourceBadge: true });
    const clockQ = mix.generateQuestion('pl', true);
    assert.ok(!/^\d{2}:\d{2}$/.test(clockQ.correctAnswer), `Oczekiwano odpowiedzi słownej, otrzymano: ${clockQ.correctAnswer}`);

    // 2. Matematyka Klasa 3 tylko mnożenie
    saveModuleSettings('mix', { includedModules: ['math'], selectionMode: 'balanced', showSourceBadge: true });
    mix.generateQuestion('pl', true);
    const mathExpr = document.getElementById('math-expression').textContent;
    assert.ok(mathExpr.includes('×'), `Oczekiwano mnożenia (×), otrzymano: ${mathExpr}`);
    assert.ok(document.getElementById('math-context-badge').textContent.includes('Klasa 3'));

    // 3. Ortografia tryb spot
    saveModuleSettings('mix', { includedModules: ['orthography'], selectionMode: 'balanced', showSourceBadge: true });
    mix.generateQuestion('pl', true);
    assert.ok(document.getElementById('ortho-context-badge').textContent.includes('Bystre oko'));

    // 4. Flaga/Logo tryb logotypy
    saveModuleSettings('mix', { includedModules: ['flags_logos'], selectionMode: 'balanced', showSourceBadge: true });
    mix.generateQuestion('pl', true);
    assert.ok(document.getElementById('fl-logo-svg'), 'Oczekiwano SVG logotypu zgodnie z ustawieniami flags_logos');

    // Przełącz na flagi (Europa) i sprawdź dziedziczenie
    saveModuleSettings('flags_logos', { quizType: 'flags', continents: ['europe'] });
    mix.generateQuestion('pl', true);
    assert.ok(document.getElementById('fl-flag-img'), 'Oczekiwano obrazu flagi po zmianie na quizType: flags');
  });

  it('filtruje wybrane działy i wymusza blokadę odznaczenia ostatniego aktywnego modułu (AC-4)', () => {
    const mix = createMixModule(fullModules);
    const stage = document.getElementById('stage-container');
    const config = document.getElementById('teacher-panel');

    mix.mountStage(stage, 'pl');
    mix.mountConfig(config, 'pl', {});

    for (const idToDisable of ['clock', 'orthography', 'flags_logos']) {
      config.querySelector(`.mix-source-btn[data-module-id="${idToDisable}"]`).click();
    }

    let payload = mix.getRankingPayload();
    assert.deepStrictEqual(payload.meta.includedModules, ['math']);

    // Próba wyłączenia ostatniego aktywnego modułu (math) powinna być zablokowana
    config.querySelector('.mix-source-btn[data-module-id="math"]').click();
    payload = mix.getRankingPayload();
    assert.deepStrictEqual(payload.meta.includedModules, ['math']);

    const stored = JSON.parse(localStorage.getItem(MODULE_SETTINGS_STORAGE_KEY));
    assert.deepStrictEqual(stored.mix.includedModules, ['math']);

    for (let i = 0; i < 8; i++) {
      mix.generateQuestion('pl', true);
      assert.ok(document.getElementById('math-expression'));
    }
  });

  it('w trybie zbalansowanym unika powtórzeń tego samego działu z rzędu oraz działa dla 1 działu i trybu losowego (AC-5)', () => {
    const mix = createMixModule(fullModules);
    const stage = document.getElementById('stage-container');
    const config = document.getElementById('teacher-panel');
    mix.mountStage(stage, 'pl');
    mix.mountConfig(config, 'pl', {});

    const detectMountedId = () => {
      const sub = document.getElementById('mix-substage-container');
      if (sub.querySelector('#clock-svg')) return 'clock';
      if (sub.querySelector('#math-expression')) return 'math';
      if (sub.querySelector('#ortho-stage-body')) return 'orthography';
      if (sub.querySelector('#fl-stage-body')) return 'flags_logos';
      return null;
    };

    let prev = null;
    for (let i = 0; i < 30; i++) {
      mix.generateQuestion('pl', true);
      const current = detectMountedId();
      assert.ok(current, 'Scena modułu powinna być zamontowana');
      if (prev !== null) {
        assert.notStrictEqual(current, prev, `Powtórzenie modułu "${current}" w kroku ${i}`);
      }
      prev = current;
    }

    // Tryb losowy
    config.querySelector('.mix-selection-btn[data-selection-mode="random"]').click();
    assert.strictEqual(mix.getRankingPayload().meta.selectionMode, 'random');
    for (let i = 0; i < 10; i++) {
      const q = mix.generateQuestion('pl', true);
      assert.strictEqual(q.options.length, 4);
    }

    // Pojedynczy moduł w trybie zbalansowanym nie zawiesza się
    saveModuleSettings('mix', { includedModules: ['clock'], selectionMode: 'balanced', showSourceBadge: true });
    for (let i = 0; i < 5; i++) {
      const q = mix.generateQuestion('pl', true);
      assert.strictEqual(q.options.length, 4);
      assert.strictEqual(detectMountedId(), 'clock');
    }
  });

  it('obsługuje przełącznik plakietki źródłowej i utrwala go między sesjami (AC-6)', () => {
    const mix1 = createMixModule(fullModules);
    const stage = document.getElementById('stage-container');
    const config = document.getElementById('teacher-panel');

    mix1.mountStage(stage, 'pl');
    mix1.mountConfig(config, 'pl', {});
    mix1.generateQuestion('pl', true);

    const badge1 = document.getElementById('mix-source-badge');
    assert.ok(badge1 && !badge1.classList.contains('hidden'), 'Plakietka powinna być domyślnie widoczna');
    assert.ok(badge1.textContent.includes('🎲 Mix'));

    const checkbox = document.getElementById('mix-show-badge-checkbox');
    assert.strictEqual(checkbox.checked, true);
    checkbox.checked = false;
    checkbox.dispatchEvent(new window.Event('change'));

    assert.ok(badge1.classList.contains('hidden'), 'Plakietka powinna zostać ukryta po odznaczeniu');

    // Symulacja nowej sesji
    const mix2 = createMixModule(fullModules);
    mix2.mountStage(stage, 'pl');
    mix2.mountConfig(config, 'pl', {});
    mix2.generateQuestion('pl', true);

    const badge2 = document.getElementById('mix-source-badge');
    assert.ok(badge2.classList.contains('hidden'), 'Preferencja ukrytej plakietki powinna przetrwać restart sesji');
    assert.strictEqual(document.getElementById('mix-show-badge-checkbox').checked, false);
  });

  it('obsługuje podpowiedzi na żądanie dla podmodułów wewnątrz sceny Mix (AC-9)', () => {
    const mix = createMixModule(fullModules);
    const stage = document.getElementById('stage-container');
    mix.mountStage(stage, 'pl');

    const cases = [
      { id: 'math', btnId: 'math-hint-btn', boxId: 'math-hint-box' },
      { id: 'orthography', btnId: 'ortho-hint-btn', boxId: 'ortho-hint-box' },
      { id: 'flags_logos', btnId: 'fl-hint-btn', boxId: 'fl-hint-box' }
    ];

    for (const c of cases) {
      saveModuleSettings('mix', { includedModules: [c.id], selectionMode: 'balanced', showSourceBadge: true });
      mix.generateQuestion('pl', true);
      const btn = document.getElementById(c.btnId);
      const box = document.getElementById(c.boxId);
      assert.ok(btn && box, `Brak przycisku/boksu podpowiedzi dla ${c.id}`);
      assert.ok(box.classList.contains('hidden'), `Podpowiedź dla ${c.id} powinna być domyślnie ukryta`);

      btn.click();
      assert.ok(!box.classList.contains('hidden'), `Podpowiedź dla ${c.id} powinna się rozwinąć po kliknięciu`);

      mix.generateQuestion('pl', true);
      const boxAfterNext = document.getElementById(c.boxId);
      assert.ok(boxAfterNext.classList.contains('hidden'), `Podpowiedź dla ${c.id} powinna się zwinąć przy kolejnym pytaniu`);
    }
  });

  it('bezpiecznie przywraca ustawienia domyślne przy uszkodzonym lub zmanipulowanym localStorage (AC-11)', () => {
    localStorage.setItem(MODULE_SETTINGS_STORAGE_KEY, '{corrupted-json');
    const mix = createMixModule(fullModules);
    mix.mountStage(document.getElementById('stage-container'), 'pl');
    mix.mountConfig(document.getElementById('teacher-panel'), 'pl', {});

    let payload = mix.getRankingPayload();
    assert.deepStrictEqual(payload.meta.includedModules, ['clock', 'math', 'orthography', 'flags_logos']);
    assert.strictEqual(payload.meta.selectionMode, 'balanced');

    localStorage.setItem(
      MODULE_SETTINGS_STORAGE_KEY,
      JSON.stringify({
        mix: {
          includedModules: ['unknown_module', 'mix'],
          selectionMode: 'hacked',
          showSourceBadge: 'nope'
        }
      })
    );

    payload = mix.getRankingPayload();
    assert.deepStrictEqual(payload.meta.includedModules, ['clock', 'math', 'orthography', 'flags_logos']);
    assert.strictEqual(payload.meta.selectionMode, 'balanced');

    const q = mix.generateQuestion('pl', true);
    assert.strictEqual(q.options.length, 4);
  });

  it('wyświetla podsumowanie odziedziczonych ustawień i wywołuje onSwitchModule przy kliknięciu "Zmień →" (AC-14)', () => {
    saveModuleSettings('math', { grade: 2, ops: ['mul', 'div'] });

    let switchedTo = null;
    let switchOpts = null;
    const mix = createMixModule(fullModules);
    const config = document.getElementById('teacher-panel');
    mix.mountConfig(config, 'pl', {
      onSwitchModule: (id, opts) => {
        switchedTo = id;
        switchOpts = opts;
      }
    });

    const mathRow = config.querySelector('.mix-summary-row[data-module-id="math"]');
    assert.ok(mathRow, 'Brak wiersza podsumowania dla matematyki');
    assert.ok(mathRow.textContent.includes('Kl. 2'), `Podsumowanie powinno zawierać "Kl. 2", jest: ${mathRow.textContent}`);

    const jumpBtn = config.querySelector('.mix-jump-btn[data-jump-module="math"]');
    assert.ok(jumpBtn, 'Brak przycisku Zmień → dla matematyki');
    assert.strictEqual(jumpBtn.textContent.trim(), 'Zmień →');
    jumpBtn.click();

    assert.strictEqual(switchedTo, 'math');
    assert.deepStrictEqual(switchOpts, { openPanel: true });
  });

  it('zachowuje panel #teacher-panel Mix i aktualne pytanie podczas refreshLanguage PL <-> EN (AC-8)', () => {
    const mix = createMixModule(fullModules);
    const stage = document.getElementById('stage-container');
    const config = document.getElementById('teacher-panel');

    for (const modId of ['math', 'orthography', 'flags_logos']) {
      saveModuleSettings('mix', { includedModules: [modId], selectionMode: 'balanced', showSourceBadge: true });
      mix.mountStage(stage, 'pl');
      mix.mountConfig(config, 'pl', {});
      const initialQ = mix.generateQuestion('pl', true);

      const refreshedEn = mix.refreshLanguage('en');
      assert.ok(document.getElementById('mix-panel-title'), `Panel Mix został nadpisany przez ${modId} przy zmianie na EN`);
      assert.strictEqual(document.getElementById('mix-panel-title').textContent.trim(), 'Mix Configuration');
      assert.strictEqual(refreshedEn.options.length, 4);
      assert.ok(refreshedEn.options.includes(refreshedEn.correctAnswer));
      if (modId === 'math' || modId === 'orthography') {
        assert.strictEqual(refreshedEn.correctAnswer, initialQ.correctAnswer);
      }

      const qTitleEn = document.getElementById('question-title').textContent;
      assert.strictEqual(qTitleEn, mix.getQuestionTitle('en'));

      const refreshedPl = mix.refreshLanguage('pl');
      assert.ok(document.getElementById('mix-panel-title'), `Panel Mix został nadpisany przez ${modId} przy powrocie na PL`);
      assert.strictEqual(document.getElementById('mix-panel-title').textContent.trim(), 'Konfiguracja Mix');
      assert.strictEqual(refreshedPl.correctAnswer, initialQ.correctAnswer);
    }
  });

  it('bezpiecznie renderuje podsumowania przez textContent (brak wstrzykiwania HTML) oraz ma fallback bez getSettingsSummary', () => {
    const xssMod = {
      id: 'custom_xss',
      navLabel: '🧪 Test',
      mountStage(el) { el.innerHTML = '<div>ok</div>'; },
      mountConfig() {},
      generateQuestion() { return { correctAnswer: 'A', options: ['A', 'B', 'C', 'D'] }; },
      refreshLanguage() { return { correctAnswer: 'A', options: ['A', 'B', 'C', 'D'] }; },
      getRankingPayload() { return { moduleId: 'custom_xss', mode: '<img src=x onerror=alert(1)>', meta: {} }; }
    };

    const mix = createMixModule(() => [xssMod]);
    const config = document.getElementById('teacher-panel');
    mix.mountConfig(config, 'pl', {});

    assert.strictEqual(config.querySelector('img'), null, 'Nie wolno wstrzykiwać HTML z podsumowania modułu');
    const row = config.querySelector('.mix-summary-row[data-module-id="custom_xss"]');
    assert.ok(row.textContent.includes('<img src=x onerror=alert(1)>'));
  });

  it('synchronizuje #question-title i getQuestionTitle(lang) z aktywnym modułem oraz trybem (AC-7)', () => {
    const mix = createMixModule(fullModules);
    const stage = document.getElementById('stage-container');

    mix.mountStage(stage, 'pl');
    assert.strictEqual(
      mix.getQuestionTitle('pl'),
      'Wylosowane pytanie ze wszystkich wybranych działów:'
    );

    saveModuleSettings('orthography', { quizMode: 'spot' });
    saveModuleSettings('mix', { includedModules: ['orthography'], selectionMode: 'balanced', showSourceBadge: true });
    mix.generateQuestion('pl', true);
    assert.strictEqual(
      document.getElementById('question-title').textContent,
      'Bystre oko: wskaż jedyny wyraz napisany BEZ błędu!'
    );
    assert.strictEqual(
      mix.getQuestionTitle('en'),
      'Sharp Eye: spot the ONLY word spelled WITHOUT an error!'
    );

    saveModuleSettings('flags_logos', { quizType: 'logos' });
    saveModuleSettings('mix', { includedModules: ['flags_logos'], selectionMode: 'balanced', showSourceBadge: true });
    mix.generateQuestion('pl', true);
    assert.strictEqual(
      document.getElementById('question-title').textContent,
      'Jakiej marki jest to logotyp?'
    );
    assert.strictEqual(
      mix.getQuestionTitle('en'),
      'Which brand does this logo belong to?'
    );
  });
});
