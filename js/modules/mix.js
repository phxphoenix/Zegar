// ============================================================================
// MODUŁ PRZEDMIOTOWY: MIX (DYNAMICZNE ŁĄCZENIE DOSTĘPNYCH DZIAŁÓW)
// Dynamicznie wykrywa moduły źródłowe z rejestru i dziedziczy ich ustawienia.
// ============================================================================

import { i18n } from '../i18n.js';
import { MODULES } from './registry.js';
import {
  loadModuleSettings,
  saveModuleSettings,
  pickAllowedValue,
  pickAllowedArray
} from '../moduleSettings.js';

const ALLOWED_SELECTION_MODES = ['balanced', 'random'];

function getDict(lang) {
  return i18n[lang] || i18n.pl;
}

function getModuleDisplayLabel(mod, dict) {
  return dict.modules?.[mod.id]?.navLabel || mod.navLabel || mod.id;
}

function resolveModuleSummary(mod, lang, dict) {
  if (typeof mod.getSettingsSummary === 'function') {
    const summary = mod.getSettingsSummary(lang);
    if (typeof summary === 'string' && summary.trim().length > 0) {
      return summary;
    }
  }
  const mode = mod.getRankingPayload?.()?.mode;
  if (typeof mode === 'string' && mode.trim().length > 0) {
    return mode;
  }
  return dict.mix?.defaultSummary || 'Default settings';
}

function createEl(tag, className, textContent = null) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (textContent !== null && textContent !== undefined) {
    el.textContent = String(textContent);
  }
  return el;
}

export function createMixModule(getModulesFn) {
  const state = {
    includedModules: [],
    selectionMode: 'balanced',
    showSourceBadge: true,
    activeModuleId: null,
    lastModuleId: null,
    mountedSubModuleId: null,
    currentPayload: null,
    stageContainer: null,
    configContainer: null,
    lang: 'pl'
  };

  let callbacks = {
    onQuestionReady: null,
    onManualResetStreak: null,
    onSwitchModule: null
  };

  function getSourceModules() {
    const list = typeof getModulesFn === 'function' ? getModulesFn() : [];
    if (!Array.isArray(list)) return [];
    return list.filter(m => m && typeof m.id === 'string' && m.id.length > 0 && m.id !== 'mix');
  }

  function findSourceModule(id) {
    if (!id) return null;
    return getSourceModules().find(m => m.id === id) || null;
  }

  function getDefaultSettings() {
    return {
      includedModules: getSourceModules().map(m => m.id),
      selectionMode: 'balanced',
      showSourceBadge: true
    };
  }

  function sanitizeMixSettings(raw, base) {
    const allowedIds = getSourceModules().map(m => m.id);
    const fallbackIds = Array.isArray(base?.includedModules) && base.includedModules.length > 0
      ? base.includedModules
      : allowedIds;

    return {
      includedModules: pickAllowedArray(raw?.includedModules, allowedIds, fallbackIds),
      selectionMode: pickAllowedValue(raw?.selectionMode, ALLOWED_SELECTION_MODES, 'balanced'),
      showSourceBadge: typeof raw?.showSourceBadge === 'boolean' ? raw.showSourceBadge : true
    };
  }

  function syncSettingsFromStorage() {
    const defaults = getDefaultSettings();
    const saved = loadModuleSettings('mix', defaults, sanitizeMixSettings);
    state.includedModules = saved.includedModules;
    state.selectionMode = saved.selectionMode;
    state.showSourceBadge = saved.showSourceBadge;
  }

  function persistSettings() {
    saveModuleSettings('mix', {
      includedModules: [...state.includedModules],
      selectionMode: state.selectionMode,
      showSourceBadge: state.showSourceBadge
    });
  }

  function getQuestionTitleForActive(lang) {
    const dict = getDict(lang);
    const activeMod = findSourceModule(state.activeModuleId);
    if (activeMod) {
      if (typeof activeMod.getQuestionTitle === 'function') {
        const customTitle = activeMod.getQuestionTitle(lang);
        if (typeof customTitle === 'string' && customTitle.trim().length > 0) {
          return customTitle;
        }
      }
      const mode = activeMod.getRankingPayload?.()?.mode;
      const modDict = dict.modules?.[activeMod.id];
      if (modDict) {
        return (mode && modDict.questionTitleByMode?.[mode]) || modDict.questionTitle;
      }
    }
    return dict.modules?.mix?.questionTitle || '';
  }

  function updateQuestionTitleInShell(lang) {
    const questionTitleEl = document.getElementById('question-title');
    if (questionTitleEl) {
      questionTitleEl.textContent = getQuestionTitleForActive(lang);
    }
  }

  function updateSourceBadge(lang) {
    const badge =
      state.stageContainer?.querySelector('#mix-source-badge') ||
      document.getElementById('mix-source-badge');
    if (!badge) return;

    const dict = getDict(lang);
    const activeMod = findSourceModule(state.activeModuleId);

    if (!state.showSourceBadge || !activeMod) {
      badge.className = 'hidden items-center gap-2 px-4 py-1.5 rounded-full font-bold text-xs sm:text-sm shadow-sm border bg-indigo-100 text-indigo-800 border-indigo-300 transition-all duration-300';
      badge.textContent = '';
      return;
    }

    const prefix = dict.mix?.badgePrefix || dict.badges?.mixPrefix || '🎲 Mix';
    const sourceLabel = getModuleDisplayLabel(activeMod, dict);
    badge.className = 'inline-flex items-center gap-2 px-4 py-1.5 rounded-full font-bold text-xs sm:text-sm shadow-sm border bg-indigo-100 text-indigo-800 border-indigo-300 transition-all duration-300';
    badge.textContent = `${prefix} • ${sourceLabel}`;
  }

  function selectNextSourceModule() {
    const sources = getSourceModules();
    if (sources.length === 0) return null;

    const enabled = sources.filter(m => state.includedModules.includes(m.id));
    const pool = enabled.length > 0 ? enabled : sources;

    if (pool.length === 1) {
      return pool[0];
    }

    if (state.selectionMode === 'balanced' && state.lastModuleId) {
      const nonRepeatingPool = pool.filter(m => m.id !== state.lastModuleId);
      if (nonRepeatingPool.length > 0) {
        return nonRepeatingPool[Math.floor(Math.random() * nonRepeatingPool.length)];
      }
    }

    return pool[Math.floor(Math.random() * pool.length)];
  }

  function ensureSubstageMounted(activeMod, lang) {
    const substageEl =
      state.stageContainer?.querySelector('#mix-substage-container') ||
      document.getElementById('mix-substage-container');
    if (!substageEl || !activeMod) return;

    if (state.mountedSubModuleId !== activeMod.id || substageEl.childElementCount === 0) {
      substageEl.innerHTML = '';
      activeMod.mountStage(substageEl, lang);
      state.mountedSubModuleId = activeMod.id;
    }
  }

  function renderConfigDOM() {
    const configContainer = state.configContainer;
    if (!configContainer) return;

    const dict = getDict(state.lang);
    const mixDict = dict.mix;
    const sources = getSourceModules();

    configContainer.innerHTML = '';

    // Nagłówek panelu i przycisk nowego pytania
    const headerRow = createEl('div', 'flex items-center justify-between');
    const titleEl = createEl(
      'h2',
      'font-bold text-slate-700 text-sm uppercase tracking-wider',
      mixDict.panelTitle
    );
    titleEl.id = 'mix-panel-title';

    const randomBtn = createEl(
      'button',
      'text-xs bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-3 py-1.5 rounded-lg transition',
      mixDict.randomBtn
    );
    randomBtn.id = 'mix-btn-random';
    randomBtn.type = 'button';
    randomBtn.addEventListener('click', () => {
      if (callbacks.onQuestionReady) {
        callbacks.onQuestionReady(api.generateQuestion(state.lang, true));
      }
    });

    headerRow.append(titleEl, randomBtn);
    configContainer.appendChild(headerRow);

    // 1. Wybór włączonych działów (min. 1 aktywny)
    const sourcesSection = createEl('div');
    const sourcesLabel = createEl(
      'label',
      'block text-xs font-semibold text-slate-500 mb-1.5',
      mixDict.lblIncludedModules
    );
    const sourcesGrid = createEl('div', 'grid grid-cols-2 gap-2');

    sources.forEach((mod) => {
      const active = state.includedModules.includes(mod.id);
      const btn = createEl(
        'button',
        `mix-source-btn py-2 px-3 rounded-xl font-bold text-xs sm:text-sm border-2 transition flex items-center justify-center gap-1.5 ${
          active
            ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
            : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-300'
        }`,
        getModuleDisplayLabel(mod, dict)
      );
      btn.type = 'button';
      btn.setAttribute('data-module-id', mod.id);
      btn.addEventListener('click', () => {
        if (state.includedModules.includes(mod.id)) {
          if (state.includedModules.length <= 1) return;
          state.includedModules = state.includedModules.filter(id => id !== mod.id);
        } else {
          const nextSet = new Set([...state.includedModules, mod.id]);
          state.includedModules = sources.map(s => s.id).filter(id => nextSet.has(id));
        }
        persistSettings();
        renderConfigDOM();
        if (callbacks.onManualResetStreak) callbacks.onManualResetStreak(false);
        if (callbacks.onQuestionReady) {
          callbacks.onQuestionReady(api.generateQuestion(state.lang, true));
        }
      });
      sourcesGrid.appendChild(btn);
    });

    sourcesSection.append(sourcesLabel, sourcesGrid);
    configContainer.appendChild(sourcesSection);

    // 2. Strategia losowania ('balanced' vs 'random')
    const strategySection = createEl('div');
    const strategyLabel = createEl(
      'label',
      'block text-xs font-semibold text-slate-500 mb-1.5',
      mixDict.lblSelectionMode
    );
    const strategyGrid = createEl('div', 'grid grid-cols-1 sm:grid-cols-2 gap-2');

    ALLOWED_SELECTION_MODES.forEach((modeKey) => {
      const active = state.selectionMode === modeKey;
      const btn = createEl(
        'button',
        `mix-selection-btn py-2 px-3 rounded-xl font-bold text-xs sm:text-sm border-2 transition ${
          active
            ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
            : 'bg-white text-slate-700 border-slate-200 hover:border-indigo-300'
        }`,
        mixDict.selectionModes[modeKey].label
      );
      btn.type = 'button';
      btn.setAttribute('data-selection-mode', modeKey);
      btn.addEventListener('click', () => {
        if (state.selectionMode === modeKey) return;
        state.selectionMode = modeKey;
        persistSettings();
        renderConfigDOM();
      });
      strategyGrid.appendChild(btn);
    });

    strategySection.append(strategyLabel, strategyGrid);
    configContainer.appendChild(strategySection);

    // 3. Przełącznik plakietki działu
    const badgeToggleWrap = createEl('div', 'pt-1 border-t border-slate-200/80');
    const badgeToggleLabel = createEl(
      'label',
      'inline-flex items-center gap-2 cursor-pointer select-none text-xs sm:text-sm font-semibold text-slate-700'
    );
    const badgeCheckbox = document.createElement('input');
    badgeCheckbox.id = 'mix-show-badge-checkbox';
    badgeCheckbox.type = 'checkbox';
    badgeCheckbox.checked = state.showSourceBadge;
    badgeCheckbox.className = 'w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500 border-slate-300';
    badgeCheckbox.addEventListener('change', (e) => {
      state.showSourceBadge = Boolean(e.target.checked);
      persistSettings();
      updateSourceBadge(state.lang);
    });

    const badgeText = createEl('span', '', mixDict.lblShowSourceBadge);
    badgeToggleLabel.append(badgeCheckbox, badgeText);
    badgeToggleWrap.appendChild(badgeToggleLabel);
    configContainer.appendChild(badgeToggleWrap);

    // 4. Podsumowanie odziedziczonych ustawień + szybkie przejście („Zmień →” / „Edit →”)
    const summarySection = createEl('div', 'pt-2 border-t border-slate-200/80 space-y-2');
    const summaryLabel = createEl(
      'label',
      'block text-xs font-semibold text-slate-500',
      mixDict.lblInheritedSettings
    );
    const summaryHint = createEl('p', 'text-xs text-slate-500 italic', mixDict.inheritedSettingsHint);
    const summaryList = createEl('div', 'space-y-1.5');

    sources.forEach((mod) => {
      const enabled = state.includedModules.includes(mod.id);
      const row = createEl(
        'div',
        `mix-summary-row flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
          enabled
            ? 'bg-white border-slate-200 text-slate-700'
            : 'bg-slate-50 border-slate-200/70 text-slate-400 opacity-75'
        }`
      );
      row.setAttribute('data-module-id', mod.id);

      const infoWrap = createEl('div', 'flex flex-col sm:flex-row sm:items-center gap-0.5 sm:gap-2 min-w-0');
      const nameSpan = createEl('span', 'font-bold text-slate-700 shrink-0', getModuleDisplayLabel(mod, dict));
      const summarySpan = createEl(
        'span',
        'text-slate-500 truncate',
        resolveModuleSummary(mod, state.lang, dict)
      );
      infoWrap.append(nameSpan, summarySpan);

      const jumpBtn = createEl(
        'button',
        'mix-jump-btn shrink-0 text-xs font-bold text-indigo-600 hover:text-indigo-800 hover:underline px-2 py-1 rounded-lg transition',
        mixDict.editModuleBtn
      );
      jumpBtn.type = 'button';
      jumpBtn.setAttribute('data-jump-module', mod.id);
      jumpBtn.addEventListener('click', () => {
        if (callbacks.onSwitchModule) {
          callbacks.onSwitchModule(mod.id, { openPanel: true });
        }
      });

      row.append(infoWrap, jumpBtn);
      summaryList.appendChild(row);
    });

    summarySection.append(summaryLabel, summaryHint, summaryList);
    configContainer.appendChild(summarySection);
  }

  const api = {
    id: 'mix',

    mountStage(stageContainer, lang) {
      syncSettingsFromStorage();
      state.lang = lang;
      state.stageContainer = stageContainer;
      state.mountedSubModuleId = null;

      stageContainer.innerHTML = '';

      const badgeWrap = createEl('div', 'w-full flex justify-center mb-2');
      const badge = createEl(
        'div',
        'hidden items-center gap-2 px-4 py-1.5 rounded-full font-bold text-xs sm:text-sm shadow-sm border bg-indigo-100 text-indigo-800 border-indigo-300 transition-all duration-300'
      );
      badge.id = 'mix-source-badge';
      badgeWrap.appendChild(badge);

      const substage = createEl('div', 'w-full flex flex-col items-center justify-center');
      substage.id = 'mix-substage-container';

      stageContainer.append(badgeWrap, substage);

      if (state.activeModuleId) {
        const activeMod = findSourceModule(state.activeModuleId);
        if (activeMod) {
          ensureSubstageMounted(activeMod, state.lang);
          activeMod.generateQuestion(state.lang, false);
        }
      }

      updateSourceBadge(state.lang);
      updateQuestionTitleInShell(state.lang);
    },

    mountConfig(configContainer, lang, hooks) {
      syncSettingsFromStorage();
      state.lang = lang;
      state.configContainer = configContainer;
      callbacks = { ...callbacks, ...hooks };
      renderConfigDOM();
    },

    generateQuestion(lang, randomize = true) {
      syncSettingsFromStorage();
      if (lang) state.lang = lang;

      let activeMod = null;
      if (!randomize && state.activeModuleId && state.includedModules.includes(state.activeModuleId)) {
        activeMod = findSourceModule(state.activeModuleId);
      }

      if (!activeMod) {
        activeMod = selectNextSourceModule();
        if (!activeMod) {
          return { correctAnswer: '', options: [] };
        }
        state.activeModuleId = activeMod.id;
        state.lastModuleId = activeMod.id;
      }

      ensureSubstageMounted(activeMod, state.lang);
      const payload = activeMod.generateQuestion(state.lang, randomize);
      state.currentPayload = payload;

      updateSourceBadge(state.lang);
      updateQuestionTitleInShell(state.lang);

      return payload;
    },

    refreshLanguage(lang) {
      syncSettingsFromStorage();
      state.lang = lang;

      const activeMod = findSourceModule(state.activeModuleId);
      if (!activeMod) {
        if (state.configContainer) {
          renderConfigDOM();
        }
        updateSourceBadge(state.lang);
        updateQuestionTitleInShell(state.lang);
        return this.generateQuestion(state.lang, true);
      }

      const teacherPanel = document.getElementById('teacher-panel');
      const hadUnmanagedTeacherPanel = Boolean(teacherPanel && teacherPanel !== state.configContainer);
      const previousTeacherPanelHTML = hadUnmanagedTeacherPanel ? teacherPanel.innerHTML : null;

      ensureSubstageMounted(activeMod, state.lang);
      const updatedPayload = activeMod.refreshLanguage(state.lang);
      state.currentPayload = updatedPayload;

      // Przywracamy lub odświeżamy panel Mix, aby podmoduł nie nadpisał #teacher-panel
      if (state.configContainer) {
        renderConfigDOM();
      } else if (hadUnmanagedTeacherPanel && teacherPanel) {
        teacherPanel.innerHTML = previousTeacherPanelHTML;
      }

      updateSourceBadge(state.lang);
      updateQuestionTitleInShell(state.lang);

      return updatedPayload;
    },

    getRankingPayload() {
      syncSettingsFromStorage();
      return {
        moduleId: 'mix',
        mode: 'mix',
        meta: {
          includedModules: [...state.includedModules],
          selectionMode: state.selectionMode
        }
      };
    },

    getQuestionTitle(lang = 'pl') {
      return getQuestionTitleForActive(lang);
    }
  };

  return api;
}

export const mixModule = createMixModule(() => MODULES);
