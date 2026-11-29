// ============================================================================
// TRWAŁE USTAWIENIA MODUŁÓW (PERSISTENT MODULE SETTINGS)
// Uniwersalny serwis zapisu i odczytu konfiguracji dowolnego modułu w localStorage.
// Każdy istniejący oraz przyszły moduł przedmiotowy korzysta z tego kontraktu.
// ============================================================================

export const MODULE_SETTINGS_STORAGE_KEY = 'zegar_module_settings_v1';

function cloneShallowWithArrays(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return {};
  const copy = {};
  for (const [key, value] of Object.entries(obj)) {
    copy[key] = Array.isArray(value) ? [...value] : value;
  }
  return copy;
}

function readAllSettings() {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return {};
    const raw = localStorage.getItem(MODULE_SETTINGS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function writeAllSettings(allSettings) {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return false;
    localStorage.setItem(MODULE_SETTINGS_STORAGE_KEY, JSON.stringify(allSettings));
    return true;
  } catch {
    return false;
  }
}

export function pickAllowedValue(value, allowedValues, fallback) {
  return Array.isArray(allowedValues) && allowedValues.includes(value) ? value : fallback;
}

export function pickAllowedArray(values, allowedValues, fallbackArray = []) {
  if (!Array.isArray(values) || !Array.isArray(allowedValues)) {
    return [...fallbackArray];
  }
  const seen = new Set();
  const filtered = [];
  for (const item of values) {
    if (allowedValues.includes(item) && !seen.has(item)) {
      seen.add(item);
      filtered.push(item);
    }
  }
  return filtered.length > 0 ? filtered : [...fallbackArray];
}

export function loadModuleSettings(moduleId, defaults = {}, sanitize = null) {
  const base = cloneShallowWithArrays(defaults);
  const all = readAllSettings();
  const rawEntry =
    moduleId &&
    typeof moduleId === 'string' &&
    all[moduleId] &&
    typeof all[moduleId] === 'object' &&
    !Array.isArray(all[moduleId])
      ? all[moduleId]
      : null;

  const merged = rawEntry ? { ...base, ...rawEntry } : base;
  return typeof sanitize === 'function' ? sanitize(merged, base) : merged;
}

export function saveModuleSettings(moduleId, settingsPatch) {
  if (
    !moduleId ||
    typeof moduleId !== 'string' ||
    !settingsPatch ||
    typeof settingsPatch !== 'object' ||
    Array.isArray(settingsPatch)
  ) {
    return {};
  }

  const all = readAllSettings();
  const existing =
    all[moduleId] && typeof all[moduleId] === 'object' && !Array.isArray(all[moduleId])
      ? all[moduleId]
      : {};

  const updated = {
    ...existing,
    ...cloneShallowWithArrays(settingsPatch)
  };
  all[moduleId] = updated;
  writeAllSettings(all);
  return cloneShallowWithArrays(updated);
}

export function clearModuleSettings(moduleId = null) {
  try {
    if (typeof localStorage === 'undefined' || !localStorage) return;
    if (!moduleId) {
      localStorage.removeItem(MODULE_SETTINGS_STORAGE_KEY);
      return;
    }
    const all = readAllSettings();
    if (Object.prototype.hasOwnProperty.call(all, moduleId)) {
      delete all[moduleId];
      writeAllSettings(all);
    }
  } catch {
    // Ignoruj błędy dostępu do localStorage
  }
}
