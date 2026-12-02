import { test, describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { createTestDOM } from './helpers/dom.js';

describe('app - Integracja powłoki aplikacji (App Shell & Quiz Engine)', () => {
  let env;

  before(async () => {
    env = createTestDOM();
    // Import powłoki aplikacji montuje aplikację w DOM
    await import('../js/app.js');
  });

  it('inicjalizuje aplikację z domyślnym modułem zegara i wynikiem 0', () => {
    const tabs = document.querySelectorAll('#module-tabs button');
    assert.strictEqual(tabs.length, 5, 'Górny pasek powinien zawierać 5 zakładek przedmiotów (z Mix)');
    assert.strictEqual(tabs[0].textContent.trim(), '🕒 Zegar');
    assert.strictEqual(tabs[3].textContent.trim(), '🚩 Flaga/Logo');
    assert.strictEqual(tabs[4].textContent.trim(), '🎲 Mix');
    assert.ok(tabs[0].classList.contains('bg-indigo-600'), 'Domyślnie aktywny powinien być moduł zegara');

    const scoreBadge = document.getElementById('score-badge');
    assert.strictEqual(scoreBadge.textContent.trim(), '🔥 Wynik: 0');

    const options = document.querySelectorAll('#options-container button');
    assert.strictEqual(options.length, 4, 'Powinny być wyrenderowane 4 warianty odpowiedzi');

    const teacherPanel = document.getElementById('teacher-panel');
    assert.ok(teacherPanel.classList.contains('hidden'), 'Panel opcji powinien być domyślnie ukryty');
  });

  it('obsługuje poprawną i błędną odpowiedź gracza oraz serię punktową', async () => {
    // Odczytujemy opcje
    const optionBtns = Array.from(document.querySelectorAll('#options-container button'));
    assert.strictEqual(optionBtns.length, 4);

    // Aby znaleźć poprawny przycisk, możemy sprawdzić, który przycisk ma odpowiedź pasującą do wskazówek
    // Lub klikamy pierwszy przycisk i sprawdzamy reakcję aplikacji
    const firstBtn = optionBtns[0];
    const firstText = firstBtn.textContent;
    firstBtn.click();

    const scoreBadge = document.getElementById('score-badge');
    const feedback = document.getElementById('feedback-box');

    // Po kliknięciu albo wynik wzrósł (jeśli był poprawny), albo pozostał 0 z informacją o błędzie
    if (scoreBadge.textContent.includes('Wynik: 1')) {
      assert.ok(firstBtn.classList.contains('border-emerald-500'));
      assert.ok(feedback.textContent.includes('Brawo'));
    } else {
      assert.ok(scoreBadge.textContent.includes('Wynik: 0'));
      assert.ok(firstBtn.classList.contains('border-rose-400'));
      assert.ok(feedback.textContent.includes('Błąd'));
    }
  });

  it('przełącza moduły przedmiotowe (Zegar -> Matematyka -> Ortografia)', () => {
    const tabs = document.querySelectorAll('#module-tabs button');
    const mathTab = tabs[1];
    const orthoTab = tabs[2];
    const clockTab = tabs[0];

    // Przełącz na Matematykę
    mathTab.click();
    const qTitleMath = document.getElementById('question-title');
    assert.ok(qTitleMath.textContent.includes('Ile to jest'), 'Tytuł pytania powinien odpowiadać matematyce');
    assert.ok(document.getElementById('math-expression'), 'Scena matematyki powinna być zamontowana');

    // Przełącz na Ortografię
    orthoTab.click();
    const qTitleOrtho = document.getElementById('question-title');
    assert.ok(
      qTitleOrtho.textContent.includes('Jak') || qTitleOrtho.textContent.includes('Bystre'),
      'Tytuł pytania powinien odpowiadać ortografii'
    );
    assert.ok(document.getElementById('ortho-context-badge'), 'Scena ortografii powinna być zamontowana');

    // Przełącz na Flaga/Logo
    const flTab = tabs[3];
    flTab.click();
    const qTitleFl = document.getElementById('question-title');
    assert.ok(
      qTitleFl.textContent.includes('flaga') || qTitleFl.textContent.includes('logotyp'),
      'Tytuł pytania powinien odpowiadać sekcji Flaga/Logo'
    );
    assert.ok(document.getElementById('fl-context-badge'), 'Scena Flaga/Logo powinna być zamontowana');

    // Powrót do Zegara
    clockTab.click();
    const qTitleClock = document.getElementById('question-title');
    assert.ok(qTitleClock.textContent.includes('godzina'), 'Tytuł pytania powinien odpowiadać zegarowi');
    assert.ok(document.getElementById('clock-svg'), 'Tarcza zegara powinna być zamontowana');
  });

  it('przełącza widoczność panelu konfiguracji (⚙️ Opcje)', () => {
    const toggleBtn = document.getElementById('toggle-panel-btn');
    const panel = document.getElementById('teacher-panel');

    assert.ok(panel.classList.contains('hidden'));

    toggleBtn.click();
    assert.ok(!panel.classList.contains('hidden'), 'Panel powinien być widoczny po kliknięciu');
    assert.ok(toggleBtn.textContent.includes('Ukryj opcje'));

    toggleBtn.click();
    assert.ok(panel.classList.contains('hidden'), 'Panel powinien być ponownie ukryty');
    assert.ok(toggleBtn.textContent.includes('Opcje'));
  });

  it('przełącza język interfejsu (PL <-> EN)', () => {
    const langBtn = document.getElementById('lang-btn');
    assert.strictEqual(langBtn.textContent.trim(), '🌐 PL');

    // Przełącz na angielski
    langBtn.click();
    assert.strictEqual(langBtn.textContent.trim(), '🌐 EN');
    assert.ok(document.getElementById('score-badge').textContent.includes('Score:'));
    assert.ok(document.getElementById('ranking-btn').textContent.includes('Ranking'));

    // Powrót do polskiego
    langBtn.click();
    assert.strictEqual(langBtn.textContent.trim(), '🌐 PL');
    assert.ok(document.getElementById('score-badge').textContent.includes('Wynik:'));
  });

  it('obsługuje przycisk zakończenia quizu przy wyniku 0 (wyświetla podpowiedź)', async () => {
    const finishBtn = document.getElementById('finish-quiz-btn');
    const feedback = document.getElementById('feedback-box');

    finishBtn.click();

    assert.ok(
      feedback.textContent.includes('Brak punktów') || feedback.textContent.includes('rozwiąż chociaż'),
      'Powinien wyświetlić zachętę do zdobycia punktów'
    );
  });

  it('otwiera i zamyka modal rankingu przyciskiem i klawiszem Escape', () => {
    const rankingBtn = document.getElementById('ranking-btn');
    const rankingModal = document.getElementById('ranking-modal');

    rankingBtn.click();
    assert.ok(!rankingModal.classList.contains('hidden'), 'Modal rankingu powinien być otwarty');

    // Klawisz Escape
    const escapeEvent = new env.window.KeyboardEvent('keydown', { key: 'Escape' });
    document.dispatchEvent(escapeEvent);

    assert.ok(rankingModal.classList.contains('hidden'), 'Modal rankingu powinien być zamknięty po naciśnięciu Escape');
  });

  it('zapisuje ustawienia modułów w localStorage z poziomu interfejsu aplikacji', () => {
    const tabs = document.querySelectorAll('#module-tabs button');
    const orthoTab = tabs[2];
    const clockTab = tabs[0];

    // Przełącz na Ortografię i zmień tryb wyzwania na "spot" (Bystre oko)
    orthoTab.click();
    const modeSelect = document.getElementById('ortho-mode-select');
    modeSelect.value = 'spot';
    modeSelect.dispatchEvent(new env.window.Event('change'));

    const rawSaved = localStorage.getItem('zegar_module_settings_v1');
    assert.ok(rawSaved, 'Ustawienia powinny zostać zapisane w localStorage');
    const parsed = JSON.parse(rawSaved);
    assert.strictEqual(parsed.orthography.quizMode, 'spot');

    // Przełącz na Zegar i z powrotem na Ortografię — tryb i tytuł pytania zostają zachowane
    clockTab.click();
    orthoTab.click();
    assert.strictEqual(document.getElementById('ortho-mode-select').value, 'spot');
    assert.ok(document.getElementById('question-title').textContent.includes('Bystre'));
  });

  it('przełącza do modułu Mix, losuje pytania między działami i renderuje 4 odpowiedzi (AC-1, AC-2)', () => {
    const tabs = document.querySelectorAll('#module-tabs button');
    const mixTab = tabs[4];
    assert.strictEqual(mixTab.textContent.trim(), '🎲 Mix');

    mixTab.click();

    assert.ok(document.getElementById('mix-source-badge'), 'Powinna być zamontowana plakietka źródła Mix');
    assert.ok(document.getElementById('mix-substage-container'), 'Powinien być zamontowany kontener podsceny Mix');
    assert.ok(document.getElementById('mix-panel-title'), 'Powinien być zamontowany panel konfiguracji Mix');
    assert.strictEqual(document.querySelectorAll('#options-container button').length, 4);

    // Losowanie kolejnych pytań przez przycisk Mix powinno trafiać w różne działy źródłowe
    const seenSubjects = new Set();
    const randomBtn = document.getElementById('mix-btn-random');
    for (let i = 0; i < 30; i++) {
      if (document.getElementById('clock-svg')) seenSubjects.add('clock');
      if (document.getElementById('math-expression')) seenSubjects.add('math');
      if (document.getElementById('ortho-stage-body')) seenSubjects.add('orthography');
      if (document.getElementById('fl-stage-body')) seenSubjects.add('flags_logos');
      assert.strictEqual(document.querySelectorAll('#options-container button').length, 4);
      randomBtn.click();
    }

    assert.ok(seenSubjects.size >= 2, `Mix powinien losować z wielu działów, wylosowano: ${Array.from(seenSubjects).join(', ')}`);
  });

  it('utrzymuje dokładny #question-title przy otwieraniu/zamykaniu Opcji i po błędnej odpowiedzi w Mix (AC-7)', () => {
    const tabs = document.querySelectorAll('#module-tabs button');
    tabs[4].click(); // Mix

    // Znajdź pytanie z Matematyki lub Zegara (moduły, które polegają na updateShellLabels w kwestii #question-title)
    const randomBtn = document.getElementById('mix-btn-random');
    let foundMathOrClock = false;
    for (let i = 0; i < 25; i++) {
      if (document.getElementById('math-expression') || document.getElementById('clock-svg')) {
        foundMathOrClock = true;
        break;
      }
      randomBtn.click();
    }
    assert.ok(foundMathOrClock, 'Powinno udać się wylosować pytanie z matematyki lub zegara');

    const expectedTitle = document.getElementById('question-title').textContent.trim();
    assert.ok(
      expectedTitle.includes('Ile to jest') || expectedTitle.includes('godzina'),
      `Oczekiwano tytułu pytania podmodułu, otrzymano: "${expectedTitle}"`
    );

    // 1. Otwarcie i zamknięcie panelu ⚙️ Opcje nie może nadpisać #question-title ogólnym tytułem Mix
    const toggleBtn = document.getElementById('toggle-panel-btn');
    toggleBtn.click();
    assert.strictEqual(document.getElementById('question-title').textContent.trim(), expectedTitle);
    toggleBtn.click();
    assert.strictEqual(document.getElementById('question-title').textContent.trim(), expectedTitle);

    // 2. Błędna odpowiedź wywołuje updateShellLabels() — #question-title musi pozostać dokładny
    let wrongBtn = null;
    if (document.getElementById('math-expression')) {
      const exprText = document.getElementById('math-expression').textContent.trim();
      const match = exprText.match(/^(\d+)\s*([+\-−×:])\s*(\d+)\s*=\s*\?$/);
      if (match) {
        const a = Number(match[1]);
        const op = match[2];
        const b = Number(match[3]);
        const expected =
          op === '+' ? a + b : op === '×' ? a * b : op === ':' ? a / b : a - b;
        wrongBtn = Array.from(document.querySelectorAll('#options-container button'))
          .find(btn => Number(btn.textContent.trim()) !== expected);
      }
    } else {
      // Dla zegara w najgorszym razie spróbuj kliknąć, aż trafi zła odpowiedź (max 2 kliknięcia)
      const btns = Array.from(document.querySelectorAll('#options-container button'));
      wrongBtn = btns[0];
    }

    wrongBtn.click();
    if (document.getElementById('score-badge').textContent.includes('Wynik: 1')) {
      // Jeśli pierwsza opcja zegara była przypadkiem poprawna, przejdź do kolejnego pytania zegara/matematyki i wybierz błędną
      tabs[4].click();
      for (let i = 0; i < 25; i++) {
        if (document.getElementById('math-expression')) break;
        document.getElementById('mix-btn-random').click();
      }
      const titleBeforeWrong = document.getElementById('question-title').textContent.trim();
      const exprText = document.getElementById('math-expression').textContent.trim();
      const match = exprText.match(/^(\d+)\s*([+\-−×:])\s*(\d+)\s*=\s*\?$/);
      const a = Number(match[1]);
      const op = match[2];
      const b = Number(match[3]);
      const expected =
        op === '+' ? a + b : op === '×' ? a * b : op === ':' ? a / b : a - b;
      const mathWrongBtn = Array.from(document.querySelectorAll('#options-container button'))
        .find(btn => Number(btn.textContent.trim()) !== expected);
      mathWrongBtn.click();
      assert.strictEqual(document.getElementById('question-title').textContent.trim(), titleBeforeWrong);
    } else {
      assert.strictEqual(document.getElementById('question-title').textContent.trim(), expectedTitle);
    }
  });

  it('tłumaczy opcje, scenę, #question-title i panel Mix przy zmianie języka PL <-> EN bez nadpisywania #teacher-panel (AC-8)', () => {
    const tabs = document.querySelectorAll('#module-tabs button');
    tabs[4].click(); // Mix

    // Wylosuj pytanie z modułu, który domyślnie nadpisuje #teacher-panel przy refreshLanguage (np. math/orthography/flags_logos)
    const randomBtn = document.getElementById('mix-btn-random');
    for (let i = 0; i < 25; i++) {
      if (
        document.getElementById('math-expression') ||
        document.getElementById('ortho-stage-body') ||
        document.getElementById('fl-stage-body')
      ) {
        break;
      }
      randomBtn.click();
    }

    const panel = document.getElementById('teacher-panel');
    if (panel.classList.contains('hidden')) {
      document.getElementById('toggle-panel-btn').click();
    }

    assert.ok(document.getElementById('mix-panel-title'), 'Panel Mix powinien być obecny przed zmianą języka');
    const activeSubBefore =
      document.getElementById('math-expression') ? 'math' :
      document.getElementById('ortho-stage-body') ? 'ortho' :
      document.getElementById('fl-stage-body') ? 'fl' : 'clock';

    const langBtn = document.getElementById('lang-btn');
    langBtn.click(); // PL -> EN

    assert.strictEqual(langBtn.textContent.trim(), '🌐 EN');
    assert.ok(document.getElementById('mix-panel-title'), 'Panel #teacher-panel Mix nie może zostać nadpisany przez podmoduł');
    assert.ok(
      document.getElementById('mix-panel-title').textContent.includes('Mix Configuration'),
      'Tytuł panelu Mix powinien przetłumaczyć się na EN'
    );
    assert.strictEqual(
      document.querySelector('.mix-jump-btn').textContent.trim(),
      'Edit →',
      'Przyciski szybkiego przejścia powinny być w EN'
    );

    const enTitle = document.getElementById('question-title').textContent.trim();
    assert.ok(
      !enTitle.includes('Wylosowane') && !enTitle.includes('Random question from'),
      `#question-title powinien odpowiadać aktywnemu podmodułowi w EN, otrzymano: "${enTitle}"`
    );

    if (activeSubBefore === 'math') assert.ok(document.getElementById('math-expression'));
    if (activeSubBefore === 'ortho') assert.ok(document.getElementById('ortho-stage-body'));
    if (activeSubBefore === 'fl') assert.ok(document.getElementById('fl-stage-body'));
    if (activeSubBefore === 'clock') assert.ok(document.getElementById('clock-svg'));

    // Powrót do PL
    langBtn.click();
    assert.strictEqual(langBtn.textContent.trim(), '🌐 PL');
    assert.ok(document.getElementById('mix-panel-title').textContent.includes('Konfiguracja Mix'));
  });

  it('przycisk "Zmień →" w podsumowaniu ustawień Mix przełącza do docelowego modułu z otwartym #teacher-panel (AC-14)', () => {
    const tabs = document.querySelectorAll('#module-tabs button');
    tabs[4].click(); // Mix

    const panel = document.getElementById('teacher-panel');
    if (panel.classList.contains('hidden')) {
      document.getElementById('toggle-panel-btn').click();
    }

    const jumpToMathBtn = document.querySelector('.mix-jump-btn[data-jump-module="math"]');
    assert.ok(jumpToMathBtn, 'Powinien istnieć przycisk Zmień → dla Matematyki');

    jumpToMathBtn.click();

    const updatedTabs = document.querySelectorAll('#module-tabs button');
    assert.ok(updatedTabs[1].classList.contains('bg-indigo-600'), 'Zakładka Matematyki powinna zostać aktywowana');
    assert.ok(document.getElementById('math-expression'), 'Scena Matematyki powinna zostać zamontowana');
    assert.ok(document.getElementById('math-panel-title'), 'Panel konfiguracji Matematyki powinien zostać zamontowany');
    assert.ok(!panel.classList.contains('hidden'), '#teacher-panel powinien pozostać widoczny po kliknięciu Zmień →');
    assert.ok(
      document.getElementById('toggle-panel-btn').textContent.includes('Ukryj opcje'),
      'Przycisk toggle-panel-btn powinien odzwierciedlać otwarty stan panelu'
    );

    // Weryfikacja spójności stanu panelVisible w appState (jedno kliknięcie zamyka panel)
    document.getElementById('toggle-panel-btn').click();
    assert.ok(panel.classList.contains('hidden'), 'Pojedyncze kliknięcie powinno ukryć panel');
  });

  it('zapisuje wynik z serii Mix do niezależnego rankingu byModule.mix (AC-10)', async () => {
    localStorage.removeItem('zegar_leaderboards_by_module_v2');
    const tabs = document.querySelectorAll('#module-tabs button');
    tabs[4].click(); // Mix

    // Wylosuj pytanie z Matematyki, aby pewnie wyliczyć poprawną odpowiedź
    const randomBtn = document.getElementById('mix-btn-random');
    for (let i = 0; i < 30; i++) {
      if (document.getElementById('math-expression')) break;
      randomBtn.click();
    }
    const exprEl = document.getElementById('math-expression');
    assert.ok(exprEl, 'Powinno wylosować się pytanie z matematyki');

    const match = exprEl.textContent.trim().match(/^(\d+)\s*([+\-−×:])\s*(\d+)\s*=\s*\?$/);
    assert.ok(match, `Nieoczekiwany format wyrażenia matematycznego: "${exprEl.textContent}"`);
    const a = Number(match[1]);
    const op = match[2];
    const b = Number(match[3]);
    const expected =
      op === '+' ? a + b : op === '×' ? a * b : op === ':' ? a / b : a - b;

    const correctBtn = Array.from(document.querySelectorAll('#options-container button'))
      .find(btn => Number(btn.textContent.trim()) === expected);
    assert.ok(correctBtn, 'Powinien istnieć przycisk z poprawnym wynikiem');

    correctBtn.click();
    assert.strictEqual(document.getElementById('score-badge').textContent.trim(), '🔥 Wynik: 1');

    // Kliknij "Zakończ i zapisz" (bedtime finish)
    document.getElementById('finish-quiz-btn').click();

    // Poczekaj na asynchroniczne fetchLeaderboard + otwarcie modala
    await new Promise(resolve => setTimeout(resolve, 30));

    const rankingModal = document.getElementById('ranking-modal');
    assert.ok(!rankingModal.classList.contains('hidden'), 'Modal rankingu powinien się otworzyć dla wyniku Mix');
    assert.ok(
      document.getElementById('ranking-modal-title').textContent.includes('🎲 Mix'),
      'Nagłówek modala rankingu powinien wskazywać sekcję 🎲 Mix'
    );

    const newScoreSection = document.getElementById('new-score-section');
    assert.ok(!newScoreSection.classList.contains('hidden'), 'Formularz zapisu rekordu powinien być widoczny');

    document.getElementById('player-name-input').value = 'Zosia';
    document.getElementById('save-score-btn').click();
    await new Promise(resolve => setTimeout(resolve, 30));

    const savedRaw = localStorage.getItem('zegar_leaderboards_by_module_v2');
    assert.ok(savedRaw, 'Ranking powinien zostać zapisany w localStorage');
    const savedByModule = JSON.parse(savedRaw);
    assert.ok(Array.isArray(savedByModule.mix) && savedByModule.mix.length === 1, 'Wynik powinien trafić do byModule.mix');
    assert.strictEqual(savedByModule.mix[0].name, 'Zosia');
    assert.strictEqual(savedByModule.mix[0].score, 1);
    assert.strictEqual(savedByModule.mix[0].moduleId, 'mix');
    assert.strictEqual(savedByModule.mix[0].mode, 'mix');

    const listText = document.getElementById('ranking-list-container').textContent;
    assert.ok(listText.includes('Zosia'));
    assert.ok(listText.includes('🎲 Mix'), 'Wpis w rankingu powinien wyświetlać plakietkę 🎲 Mix');

    // Zamknij modal na czysto
    document.getElementById('ranking-close-btn').click();
    assert.ok(rankingModal.classList.contains('hidden'));
  });
});
