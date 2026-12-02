(function () {
  "use strict";

  const subjects = [
    "Segurança I",
    "Linguagem de Programação VII",
    "Engenharia de Software I",
    "Gestão de Conhecimento",
    "Administração de Bases de Dados I",
    "Multimédia",
    "Computação de Sistemas Distribuídos I",
    "Comércio Electrónico",
    "M.I.C I"
  ];
  const defaults = [
    ["Rever conceitos da última aula", "Segurança I", 25],
    ["Resolver 3 perguntas de interpretação", "Segurança I", 50],
    ["Praticar programação durante 25 minutos", "Linguagem de Programação VII", 50],
    ["Explicar um conceito por palavras próprias", "Engenharia de Software I", 50],
    ["Rever os apontamentos", "Gestão de Conhecimento", 25]
  ];
  const status = document.getElementById("status");
  let data;

  function showStatus(message, isError) {
    status.textContent = message;
    status.classList.toggle("error", Boolean(isError));
    status.hidden = false;
  }

  function showFailure(error) {
    showStatus("Não foi possível guardar ou carregar os dados: " + error.message, true);
  }

  function newQuest(title, subject, xp) {
    return { id: Date.now() + Math.random(), title: title, subject: subject, xp: xp, done: false };
  }

  function save() {
    try {
      AcademyStorage.saveData(data);
      render();
    } catch (error) {
      showFailure(error);
    }
  }

  function safe(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[character];
    });
  }

  function render() {
    const quests = document.getElementById("quests");
    quests.innerHTML = data.quests.map(function (quest) {
      return '<div class="quest ' + (quest.done ? "done" : "") + '">' +
        '<input type="checkbox" data-id="' + safe(quest.id) + '"' + (quest.done ? " checked" : "") +
        ' aria-label="Concluir missão: ' + safe(quest.title) + '">' +
        '<div class="questbody"><b class="qt">' + safe(quest.title) + "</b><br><small>" +
        safe(quest.subject) + '</small></div><span class="xp">+' + quest.xp + " XP</span></div>";
    }).join("") || "<p class='muted'>Sem missões. Cria a primeira!</p>";

    const complete = data.quests.filter(function (quest) { return quest.done; }).length;
    const level = Math.floor(data.xp / 300) + 1;
    const currentXp = data.xp % 300;
    document.getElementById("total").textContent = data.xp;
    document.getElementById("complete").textContent = complete;
    document.getElementById("pending").textContent = data.quests.length - complete;
    document.getElementById("days").textContent = data.days.length;
    document.getElementById("level").textContent = "NÍVEL " + level;
    document.getElementById("xpLabel").textContent = currentXp + " / 300 XP";
    document.getElementById("fill").style.width = (currentXp / 300 * 100) + "%";
    document.querySelector('[role="progressbar"]').setAttribute("aria-valuenow", currentXp);
    document.getElementById("rank").textContent = level >= 20 ? "S" : level >= 12 ? "A" :
      level >= 8 ? "B" : level >= 5 ? "C" : level >= 3 ? "D" : "E";

    quests.querySelectorAll('input[type="checkbox"]').forEach(function (element) {
      element.onchange = function () {
        const quest = data.quests.find(function (item) { return String(item.id) === element.dataset.id; });
        if (!quest) return;
        quest.done = element.checked;
        data.xp = Math.max(0, data.xp + (quest.done ? quest.xp : -quest.xp));
        if (quest.done && !data.days.includes(dateKey())) data.days.push(dateKey());
        save();
      };
    });
  }

  function dateKey() {
    return new Date().toLocaleDateString("en-CA");
  }

  function setup() {
    document.getElementById("date").textContent = new Date().toLocaleDateString("pt-PT", {
      weekday: "long",
      day: "numeric",
      month: "long"
    });
    const subjectSelect = document.getElementById("subject");
    subjects.forEach(function (subject) { subjectSelect.add(new Option(subject, subject)); });
    document.getElementById("subjects").innerHTML = subjects.map(function (subject, index) {
      return '<div class="subject"><b>' + safe(subject) + "</b><br><small>Área " +
        String(index + 1).padStart(2, "0") + "</small></div>";
    }).join("");

    if (!data.quests.length) data.quests = defaults.map(function (quest) { return newQuest.apply(null, quest); });
    document.getElementById("form").onsubmit = function (event) {
      event.preventDefault();
      data.quests.push(newQuest(
        document.getElementById("name").value.trim(),
        subjectSelect.value,
        Number(document.getElementById("points").value)
      ));
      event.target.reset();
      save();
    };
    document.getElementById("reset").onclick = function () {
      if (confirm("Remover missões concluídas? O XP ganho será mantido.")) {
        data.quests = data.quests.filter(function (quest) { return !quest.done; });
        save();
      }
    };
    document.getElementById("export").onclick = function () {
      const backup = JSON.stringify({ version: 2, data: data }, null, 2);
      const url = URL.createObjectURL(new Blob([backup], { type: "application/json" }));
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "academy-progresso.json";
      anchor.click();
      URL.revokeObjectURL(url);
    };
    document.getElementById("importBtn").onclick = function () {
      document.getElementById("file").click();
    };
    document.getElementById("file").onchange = async function (event) {
      const file = event.target.files[0];
      if (!file) return;
      try {
        const imported = AcademyStorage.parseImport(await file.text());
        AcademyStorage.saveData(imported);
        data = imported;
        render();
        showStatus("Progresso importado.", false);
      } catch (error) {
        showFailure(error);
      } finally {
        event.target.value = "";
      }
    };
    document.getElementById("clear").onclick = function () {
      if (confirm("Apagar todo o progresso deste navegador?")) {
        try {
          AcademyStorage.clearData();
          window.location.reload();
        } catch (error) {
          showFailure(error);
        }
      }
    };
    save();
  }

  function setupRecovery() {
    const fileInput = document.getElementById("file");
    document.getElementById("importBtn").onclick = function () { fileInput.click(); };
    fileInput.onchange = async function (event) {
      const file = event.target.files[0];
      if (!file) return;
      try {
        const imported = AcademyStorage.parseImport(await file.text());
        AcademyStorage.saveData(imported);
        window.location.reload();
      } catch (error) {
        showFailure(error);
      } finally {
        event.target.value = "";
      }
    };
    document.getElementById("clear").onclick = function () {
      if (confirm("Apagar os dados locais?")) {
        try {
          AcademyStorage.clearData();
          window.location.reload();
        } catch (error) {
          showFailure(error);
        }
      }
    };
  }

  try {
    data = AcademyStorage.loadData();
    setup();
  } catch (error) {
    showFailure(error);
    setupRecovery();
  }
}());
