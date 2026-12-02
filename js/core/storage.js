(function () {
  "use strict";

  const CURRENT_KEY = "academy_v2";
  const LEGACY_KEY = "academy_v1";
  const VERSION = 2;

  function parseJson(text, source) {
    try {
      return JSON.parse(text);
    } catch (error) {
      throw new Error(source + " contém JSON inválido: " + error.message);
    }
  }

  function validateData(value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("Os dados têm um formato inválido.");
    }
    if (!Number.isFinite(value.xp) || value.xp < 0 ||
        !Array.isArray(value.quests) || !Array.isArray(value.days)) {
      throw new Error("Os dados não contêm XP, missões e dias válidos.");
    }

    const quests = value.quests.map(function (quest, index) {
      if (!quest || typeof quest !== "object" || Array.isArray(quest) ||
          (typeof quest.id !== "number" && typeof quest.id !== "string") ||
          typeof quest.title !== "string" || typeof quest.subject !== "string" ||
          !Number.isFinite(quest.xp) || quest.xp < 0 || typeof quest.done !== "boolean") {
        throw new Error("A missão " + (index + 1) + " tem dados inválidos.");
      }
      return {
        id: quest.id,
        title: quest.title,
        subject: quest.subject,
        xp: quest.xp,
        done: quest.done
      };
    });

    if (!value.days.every(function (day) { return typeof day === "string"; })) {
      throw new Error("A lista de dias activos contém dados inválidos.");
    }

    return { xp: value.xp, quests: quests, days: value.days.slice() };
  }

  function saveData(value) {
    const data = validateData(value);
    localStorage.setItem(CURRENT_KEY, JSON.stringify({ version: VERSION, data: data }));
  }

  function loadData() {
    const current = localStorage.getItem(CURRENT_KEY);
    if (current !== null) {
      const envelope = parseJson(current, "Os dados guardados");
      if (!envelope || envelope.version !== VERSION || !envelope.data) {
        throw new Error("A versão dos dados guardados não é suportada.");
      }
      return validateData(envelope.data);
    }

    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy !== null) {
      const migrated = validateData(parseJson(legacy, "Os dados da versão anterior"));
      saveData(migrated);
      return migrated;
    }

    return { xp: 0, quests: [], days: [] };
  }

  function parseImport(text) {
    const imported = parseJson(text, "O ficheiro importado");
    if (imported && imported.version === VERSION) {
      return validateData(imported.data);
    }
    return validateData(imported);
  }

  function clearData() {
    localStorage.removeItem(CURRENT_KEY);
    localStorage.removeItem(LEGACY_KEY);
  }

  window.AcademyStorage = {
    clearData: clearData,
    loadData: loadData,
    parseImport: parseImport,
    saveData: saveData
  };
}());
