/* ═══════════════════════════════════════════════════════════════
   app.js — Todo App · Fase 2
   Estrutura:
     1.  Estado da aplicação
     2.  Persistência (localStorage)
     3.  Fuso horário — UTC-3 (Brasília)
     4.  Renderização
     5.  Ações (adicionar, deletar, concluir, limpar)
     6.  Filtros
     7.  Dark Mode
     8.  Urgência — badge configurável + setInterval
     9.  Notificações (Notifications API)
     10. Painel de configurações
     11. Formulário + eventos
     12. Inicialização
═══════════════════════════════════════════════════════════════ */


/* ─────────────────────────────────────────────────────────────
   1. ESTADO DA APLICAÇÃO
   Uma única fonte de verdade: tudo parte daqui.
───────────────────────────────────────────────────────────────
   Cada tarefa tem a forma:
   {
     id:          string   — identificador único (timestamp)
     text:        string   — texto da tarefa
     done:        boolean  — se está concluída
     createdAt:   number   — timestamp de criação
     deadline:    string   — ISO ex: "2025-06-15T14:30"
     notifiedAt:  string[] — alertas já disparados
                             ex: ["midnight","60min","30min","exact"]
   }
─────────────────────────────────────────────────────────────*/

const state = {
  tasks:          [],
  currentFilter:  'all',    // 'all' | 'active' | 'completed'
  urgencyMinutes: 1440,     // gatilho do badge: 60 = 1h | 1440 = 1 dia
};


/* ─────────────────────────────────────────────────────────────
   2. PERSISTÊNCIA — localStorage
   Salva e carrega as tarefas no navegador.
   Assim os dados sobrevivem ao recarregar a página.
─────────────────────────────────────────────────────────────*/

const STORAGE_KEY  = 'todo-app:tasks';
const SETTINGS_KEY = 'todo-app:settings';

/**
 * Salva o array de tarefas no localStorage como JSON.
 */
function saveTasks() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.tasks));
}

/**
 * Carrega as tarefas do localStorage.
 * Se não houver nada salvo, retorna um array vazio.
 */
function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    // Se o JSON estiver corrompido, começa do zero
    return [];
  }
}

/**
 * Salva as configurações (urgencyMinutes) no localStorage.
 */
function saveSettings() {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify({
    urgencyMinutes: state.urgencyMinutes,
  }));
}

/**
 * Carrega as configurações do localStorage.
 */
function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      state.urgencyMinutes = s.urgencyMinutes ?? 1440;
    }
  } catch {
    // mantém o padrão
  }
}


/* ─────────────────────────────────────────────────────────────
   3. FUSO HORÁRIO — UTC-3 (Brasília)

   O JavaScript trabalha internamente com UTC.
   Para exibir e interpretar datas no fuso de Brasília (UTC-3),
   usamos um offset fixo de -3 horas.

   Nota: o Brasil não adota mais horário de verão desde 2019,
   então UTC-3 é fixo o ano todo para a maior parte do país.
─────────────────────────────────────────────────────────────*/

/**
 * Formata o prazo para exibição amigável.
 * Ex: "15/06 às 14:30"
 *
 * @param {string} isoString — ex: "2025-06-15T14:30"
 * @returns {string}
 */
function formatDeadline(isoString) {
  // Converte "YYYY-MM-DDTHH:MM" → componentes manualmente
  // Isso evita bugs de fuso horário, pois o valor já é local por design
  const [datePart, timePart] = isoString.split('T');
  const [year, month, day] = datePart.split('-');
  return `${day}/${month} às ${timePart}`;
}

/**
 * Retorna a data atual no fuso de Brasília (UTC-3).
 * Usado para comparar com os prazos das tarefas.
 *
 * NOTA: como os prazos são salvos como "YYYY-MM-DDTHH:MM"
 * sem timezone, as comparações usam o fuso local do dispositivo.
 */
function nowBrasilia() {
  const TZ_OFFSET_MS = -3 * 60 * 60 * 1000;
  return new Date(Date.now() - TZ_OFFSET_MS);
}

/**
 * Retorna "hoje", "amanhã" ou a data formatada.
 * Usado na notificação de meia-noite.
 *
 * @param {string} isoString
 * @returns {string}
 */
function friendlyDate(isoString) {
  // Usa os componentes da string ISO diretamente (já é local)
  const [datePart] = isoString.split('T');
  const [dYear, dMonth, dDay] = datePart.split('-').map(Number);

  const today    = new Date();
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);

  if (dYear === today.getFullYear() && dMonth === today.getMonth() + 1 && dDay === today.getDate()) return 'hoje';
  if (dYear === tomorrow.getFullYear() && dMonth === tomorrow.getMonth() + 1 && dDay === tomorrow.getDate()) return 'amanhã';

  return formatDeadline(isoString);
}


/* ─────────────────────────────────────────────────────────────
   4. RENDERIZAÇÃO
   Responsável por atualizar o que o usuário vê na tela.
   Regra: sempre que o estado mudar, chame render().
─────────────────────────────────────────────────────────────*/

// Referências aos elementos do DOM (buscadas uma vez só)
const taskList     = document.getElementById('taskList');
const emptyState   = document.getElementById('emptyState');
const tasksCount   = document.getElementById('tasksCount');
const taskTemplate = document.getElementById('taskTemplate');

/**
 * Filtra as tarefas conforme o filtro ativo.
 * @returns {Array} — tarefas que devem aparecer na lista
 */
function getFilteredTasks() {
  switch (state.currentFilter) {
    case 'active':    return state.tasks.filter(t => !t.done);
    case 'completed': return state.tasks.filter(t =>  t.done);
    default:          return state.tasks; // 'all'
  }
}

/**
 * Calcula o status de urgência de uma tarefa.
 *
 * @param {Object} task
 * @returns {'overdue'|'urgent'|'normal'}
 */
function getUrgencyStatus(task) {
  if (task.done || !task.deadline) return 'normal';

  const now          = Date.now();
  const deadlineTime = new Date(task.deadline).getTime();
  const diffMinutes  = (deadlineTime - now) / 60000;

  if (diffMinutes < 0)                        return 'overdue'; // já passou
  if (diffMinutes <= state.urgencyMinutes)     return 'urgent';  // dentro do gatilho
  return 'normal';
}

/**
 * Cria um elemento <li> para uma tarefa
 * usando o <template> definido no HTML.
 *
 * @param {Object} task — objeto da tarefa
 * @returns {HTMLElement}
 */
function createTaskElement(task) {
  // Clona o template (true = clona todos os filhos também)
  const clone = taskTemplate.content.cloneNode(true);
  const li    = clone.querySelector('.task-item');

  // Preenche os dados
  li.dataset.id = task.id;
  li.querySelector('.task-item__text').textContent = task.text;

  // Prazo formatado
  if (task.deadline) {
    li.querySelector('.task-item__deadline').textContent =
      `📅 ${formatDeadline(task.deadline)}`;
  }

  // Aplica status visual
  if (task.done) {
    li.classList.add('task-item--done');
  } else {
    const status = getUrgencyStatus(task);
    if (status === 'overdue') li.classList.add('task-item--overdue');
    if (status === 'urgent')  li.classList.add('task-item--urgent');
  }

  // Evento: marcar/desmarcar como concluída
  li.querySelector('.task-item__check').addEventListener('click', () => {
    toggleTask(task.id, li);
  });

  // Evento: deletar tarefa
  li.querySelector('.task-item__delete').addEventListener('click', () => {
    removeTask(task.id, li);
  });

  return li;
}

/**
 * Renderiza a lista completa na tela.
 * Limpa o que estava antes e redesenha tudo.
 */
function render() {
  const filtered = getFilteredTasks();

  // Limpar a lista atual
  taskList.innerHTML = '';

  // Estado vazio
  if (filtered.length === 0) {
    emptyState.classList.add('empty-state--visible');
  } else {
    emptyState.classList.remove('empty-state--visible');
  }

  // Usa DocumentFragment para melhor performance e evita múltiplas repaints
  const fragment = document.createDocumentFragment();
  filtered.forEach(task => {
    const li = createTaskElement(task); // Cria <li class="task-item"> já com a animação
    fragment.appendChild(li);
  });

  // Insere tudo de uma vez
  taskList.appendChild(fragment);

  // Força um reflow (read offsetHeight) para garantir que o navegador
  // processe o estilo antes de pintar – isso dispara a animação CSS
  taskList.offsetHeight;

  // Atualiza o contador (conta apenas as NÃO concluídas)
  updateCounter();
}

/**
 * Atualiza o contador de tarefas pendentes.
 */
function updateCounter() {
  const pending = state.tasks.filter(t => !t.done).length;
  tasksCount.textContent = pending === 1
    ? '1 tarefa pendente'
    : `${pending} tarefas pendentes`;
}


/* ─────────────────────────────────────────────────────────────
   5. AÇÕES
   Cada ação: modifica o estado → salva → renderiza.
   Esse ciclo garante que a tela sempre reflete a realidade.
─────────────────────────────────────────────────────────────*/

/**
 * Adiciona uma nova tarefa ao estado.
 *
 * @param {string} text     — texto digitado pelo usuário
 * @param {string} deadline — ISO string ex: "2025-06-15T14:30"
 */
function addTask(text, deadline) {
  const trimmed = text.trim();
  if (!trimmed || !deadline) return;

  const newTask = {
    id:         String(Date.now()),  // ID único baseado no tempo
    text:       trimmed,
    done:       false,
    createdAt:  Date.now(),
    deadline:   deadline,            // ex: "2025-06-15T14:30"
    notifiedAt: [],                  // alertas já disparados
  };

  // Adiciona no início da lista (mais recente primeiro)
  state.tasks.unshift(newTask);
  saveTasks();

  // Agenda as 4 notificações para esta tarefa
  scheduleNotification(newTask);

  render();
}

/**
 * Alterna o estado de conclusão de uma tarefa (done ↔ não done).
 * Recebe o elemento DOM para aplicar a animação visual.
 *
 * @param {string}      id  — ID da tarefa
 * @param {HTMLElement} li  — elemento <li> correspondente
 */
function toggleTask(id, li) {
  const task = state.tasks.find(t => t.id === id);
  if (!task) return;

  task.done = !task.done;

  // Animação de feedback visual ao concluir
  li.classList.add('task-item--completing');
  li.addEventListener('animationend', () => {
    li.classList.remove('task-item--completing');
  }, { once: true }); // { once: true } remove o listener automaticamente

  // Aplica ou remove a classe de "concluída"
  li.classList.toggle('task-item--done', task.done);

  saveTasks();
  updateCounter();

  // Se o filtro ativo vai esconder essa tarefa,
  // espera a animação terminar antes de re-renderizar
  const willDisappear =
    (state.currentFilter === 'active'    &&  task.done) ||
    (state.currentFilter === 'completed' && !task.done);

  if (willDisappear) {
    setTimeout(() => render(), 350);
  }
}

/**
 * Remove uma tarefa do estado.
 * Aplica animação de saída antes de atualizar a lista.
 *
 * @param {string}      id  — ID da tarefa
 * @param {HTMLElement} li  — elemento <li> correspondente
 */
function removeTask(id, li) {
  // Animação de saída
  li.classList.add('task-item--removing');

  // Espera a animação terminar (280ms, mesmo valor do CSS)
  // antes de remover do estado e re-renderizar
  li.addEventListener('animationend', () => {
    state.tasks = state.tasks.filter(t => t.id !== id);
    saveTasks();
    render();
  }, { once: true });
}

/**
 * Remove todas as tarefas concluídas de uma vez.
 */
function clearCompleted() {
  const hasDone = state.tasks.some(t => t.done);
  if (!hasDone) return;

  state.tasks = state.tasks.filter(t => !t.done);
  saveTasks();
  render();
}


/* ─────────────────────────────────────────────────────────────
   6. FILTROS
   Atualiza qual filtro está ativo e re-renderiza.
─────────────────────────────────────────────────────────────*/

const filterBtns = document.querySelectorAll('.filter-btn');

/**
 * Ativa um filtro e atualiza a interface.
 * @param {string} filter — 'all' | 'active' | 'completed'
 */
function setFilter(filter) {
  state.currentFilter = filter;

  // Atualiza a classe ativa nos botões
  filterBtns.forEach(btn => {
    btn.classList.toggle('filter-btn--active', btn.dataset.filter === filter);
  });

  render();
}

// Escuta cliques em todos os botões de filtro
filterBtns.forEach(btn => {
  btn.addEventListener('click', () => setFilter(btn.dataset.filter));
});


/* ─────────────────────────────────────────────────────────────
   7. DARK MODE
   Alterna o atributo data-theme no <html>.
   O CSS faz o resto via [data-theme="dark"] { ... }
─────────────────────────────────────────────────────────────*/

const THEME_KEY = 'todo-app:theme';
const htmlEl    = document.documentElement;
const btnTheme  = document.getElementById('btnTheme');

/**
 * Aplica o tema e salva a preferência.
 * @param {'light'|'dark'} theme
 */
function applyTheme(theme) {
  htmlEl.setAttribute('data-theme', theme);
  localStorage.setItem(THEME_KEY, theme);
}

/**
 * Alterna entre light e dark.
 * Também atualiza o tema do Flatpickr se estiver aberto.
 */
function toggleTheme() {
  const current = htmlEl.getAttribute('data-theme');
  applyTheme(current === 'dark' ? 'light' : 'dark');

  // Sincroniza o tema do Flatpickr imediatamente
  const fp = taskDatetime?._flatpickr;
  if (fp?.calendarContainer) {
    const isDark = htmlEl.getAttribute('data-theme') === 'dark';
    fp.calendarContainer.classList.toggle('flatpickr-dark', isDark);
  }
}

btnTheme.addEventListener('click', toggleTheme);

/**
 * Carrega o tema salvo ou usa a preferência do sistema operacional.
 * window.matchMedia detecta se o OS está em dark mode.
 */
function loadTheme() {
  const saved = localStorage.getItem(THEME_KEY);
  if (saved) {
    applyTheme(saved);
  } else {
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    applyTheme(prefersDark ? 'dark' : 'light');
  }
}


/* ─────────────────────────────────────────────────────────────
   8. URGÊNCIA — badge configurável

   O setInterval verifica a cada 60 segundos se algum item
   mudou de status (urgente/atrasado) e atualiza os badges
   sem precisar re-renderizar a lista inteira.
─────────────────────────────────────────────────────────────*/

/**
 * Atualiza as classes de urgência de todos os itens visíveis
 * sem re-renderizar a lista inteira (mais eficiente).
 */
function refreshUrgencyClasses() {
  const items = taskList.querySelectorAll('.task-item');
  items.forEach(li => {
    const task = state.tasks.find(t => t.id === li.dataset.id);
    if (!task || task.done) return;

    const status = getUrgencyStatus(task);
    li.classList.toggle('task-item--urgent',  status === 'urgent');
    li.classList.toggle('task-item--overdue', status === 'overdue');
  });
}

// Verifica urgência a cada 60 segundos automaticamente
setInterval(refreshUrgencyClasses, 60_000);


/* ─────────────────────────────────────────────────────────────
   9. NOTIFICAÇÕES (Notifications API)

   Fluxo:
     a) Solicita permissão ao usuário (uma vez)
     b) Para cada tarefa, agenda 4 alertas via setTimeout:
        - às 00:00 do dia do prazo  → "Hoje você tem: X"
        - 60 minutos antes          → "Em 1 hora: X"
        - 30 minutos antes          → "Em 30 minutos: X"
        - no momento exato          → "Agora: X"
     c) notifiedAt[] evita repetir alertas já enviados

   LIMITAÇÃO DOCUMENTADA:
     setTimeout é cancelado se o navegador for fechado.
     Para notificações com navegador fechado, seria necessário
     Firebase Cloud Messaging + Service Worker com Push API.
     (Roadmap: Fase 3)
─────────────────────────────────────────────────────────────*/

/**
 * Solicita permissão para enviar notificações.
 * @returns {Promise<boolean>}
 */
async function requestNotificationPermission() {
  if (!('Notification' in window)) {
    console.warn('Este navegador não suporta notificações.');
    return false;
  }
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied')  return false;

  const result = await Notification.requestPermission();
  return result === 'granted';
}

/**
 * Dispara uma notificação imediata.
 * Usa o Service Worker se disponível (funciona sem aba em foco).
 *
 * @param {string} title
 * @param {string} body
 */
function fireNotification(title, body) {
  if (Notification.permission !== 'granted') return;

  if (navigator.serviceWorker?.controller) {
    // Via SW: funciona mesmo com a aba em background
    navigator.serviceWorker.controller.postMessage({
      type: 'SHOW_NOTIFICATION',
      title,
      body,
    });
  } else {
    // Fallback direto (requer aba em foco)
    new Notification(title, { body, icon: '📋' });
  }
}

/**
 * Agenda os 4 alertas para uma tarefa.
 * Só agenda alertas que ainda não foram disparados e estão no futuro.
 *
 * @param {Object} task
 */
function scheduleNotification(task) {
  if (!task.deadline || task.done) return;

  const deadlineMs = new Date(task.deadline).getTime();
  const now        = Date.now();

  // Os 4 momentos de alerta
  const alerts = [
    {
      key:    'midnight',
      // às 00:00 do dia do prazo (calculado via string para evitar fuso)
      timeMs: (() => {
        const [datePart] = task.deadline.split('T');
        return new Date(`${datePart}T00:00:00`).getTime();
      })(),
      title:  '📋 Lembrete de hoje',
      body:   `Hoje você tem: ${task.text}`,
    },
    {
      key:    '60min',
      timeMs: deadlineMs - 60 * 60 * 1000,
      title:  '⏰ Em 1 hora',
      body:   `${task.text}`,
    },
    {
      key:    '30min',
      timeMs: deadlineMs - 30 * 60 * 1000,
      title:  '⚡ Em 30 minutos',
      body:   `${task.text}`,
    },
    {
      key:    'exact',
      timeMs: deadlineMs,
      title:  '🔔 Agora!',
      body:   `Prazo: ${task.text}`,
    },
  ];

  alerts.forEach(alert => {
    // Pula se já foi disparado
    if (task.notifiedAt.includes(alert.key)) return;

    const delay = alert.timeMs - now;

    // Só agenda se ainda está no futuro
    if (delay <= 0) return;

    setTimeout(() => {
      // Reverifica se a tarefa ainda existe e não foi concluída
      const current = state.tasks.find(t => t.id === task.id);
      if (!current || current.done) return;

      fireNotification(alert.title, alert.body);

      // Marca como notificado para não repetir
      current.notifiedAt.push(alert.key);
      saveTasks();
    }, delay);
  });
}

/**
 * Re-agenda notificações de todas as tarefas ao carregar a página.
 * Necessário porque os setTimeout são perdidos ao recarregar.
 */
function scheduleAllNotifications() {
  // Re‑agenda todas as notificações
  state.tasks.forEach(task => {
    if (!task.done && task.deadline) scheduleNotification(task);
  });
}

/* ─────────────────────────────────────────────────────────────
   10. PAINEL DE CONFIGURAÇÕES
─────────────────────────────────────────────────────────────*/

const settingsPanel    = document.getElementById('settingsPanel');
const settingsOverlay  = document.getElementById('settingsOverlay');
const btnSettings      = document.getElementById('btnSettings');
const btnCloseSettings = document.getElementById('btnCloseSettings');

function openSettings() {
  settingsPanel.classList.add('settings-panel--open');
  settingsOverlay.classList.add('settings-overlay--visible');
  settingsPanel.setAttribute('aria-hidden', 'false');
}

function closeSettings() {
  settingsPanel.classList.remove('settings-panel--open');
  settingsOverlay.classList.remove('settings-overlay--visible');
  settingsPanel.setAttribute('aria-hidden', 'true');
}

btnSettings.addEventListener('click', openSettings);
btnCloseSettings.addEventListener('click', closeSettings);
settingsOverlay.addEventListener('click', closeSettings);

// Opções de urgência — troca o gatilho do badge
document.getElementById('urgencyOptions').addEventListener('click', (e) => {
  const btn = e.target.closest('.settings-toggle');
  if (!btn) return;

  const minutes = Number(btn.dataset.urgency);
  state.urgencyMinutes = minutes;
  saveSettings();

  // Atualiza visual dos toggles
  document.querySelectorAll('.settings-toggle').forEach(b => {
    b.classList.toggle('settings-toggle--active', b.dataset.urgency === String(minutes));
  });

  // Atualiza badges imediatamente sem esperar o próximo tick
  refreshUrgencyClasses();

  // Feedback visual
  const label = minutes === 60 ? '1 hora antes' : '1 dia antes';
  showToast(`⚡ Badge urgente: ${label}`, 'success');
});

// Botão de teste de notificação
document.getElementById('btnTestNotify').addEventListener('click', async () => {
  const granted = await requestNotificationPermission();
  if (granted) {
    fireNotification('✅ Notificações ativas!', 'Os alertas do Todo App estão funcionando.');
    showToast('✅ Notificação disparada com sucesso!', 'success');
  } else {
    showToast('🚫 Permissão negada. Habilite nas configurações do navegador.', 'error');
  }
});

/**
 * Aplica o estado salvo nas opções do painel ao carregar.
 */
function syncSettingsUI() {
  document.querySelectorAll('.settings-toggle').forEach(btn => {
    btn.classList.toggle(
      'settings-toggle--active',
      Number(btn.dataset.urgency) === state.urgencyMinutes
    );
  });
}


/* ─────────────────────────────────────────────────────────────
   TOAST — sistema de feedback visual
   Exibe mensagens temporárias no canto da tela.
   Uso: showToast('Mensagem', 'success' | 'error' | 'info')
─────────────────────────────────────────────────────────────*/

/**
 * Exibe um toast na tela por 3 segundos.
 * @param {string} message  — texto da mensagem
 * @param {'success'|'error'|'info'} type — estilo visual
 */
function showToast(message, type = 'info') {
  const container = document.getElementById('toastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast toast--${type}`;
  toast.textContent = message;

  container.appendChild(toast);

  // Força reflow para a animação de entrada funcionar
  toast.getBoundingClientRect();
  toast.classList.add('toast--visible');

  // Remove após 3s com animação de saída
  setTimeout(() => {
    toast.classList.remove('toast--visible');
    toast.classList.add('toast--hiding');
    toast.addEventListener('animationend', () => toast.remove(), { once: true });
  }, 3000);
}


/* ─────────────────────────────────────────────────────────────
   11. FORMULÁRIO — eventos
─────────────────────────────────────────────────────────────*/

const addForm       = document.getElementById('addForm');
const taskInput     = document.getElementById('taskInput');
const taskDatetime  = document.getElementById('taskDatetime');

// Valor ISO montado pelo Flatpickr — ex: "2025-06-15T14:30"
let selectedDeadline = '';

/**
 * Inicializa o Flatpickr no input unificado de data+hora.
 * enableTime: true  → ativa o seletor de hora
 * dateFormat: "Y-m-d H:i" → formato interno (ISO-friendly)
 * minDate: "today"  → bloqueia datas passadas
 * locale: "pt"      → português brasileiro
 */
function initDatetimePicker() {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';

  flatpickr(taskDatetime, {
    enableTime:    true,
    dateFormat:    'Y-m-d H:i',  // formato que vai para selectedDeadline
    altInput:      true,          // exibe formato amigável ao usuário
    altFormat:     'd/m \\à\\s H:i', // ex: "15/06 às 14:30"
    minDate:       'today',
    time_24hr:     true,
    locale:        'pt',
    disableMobile: true,          // usa o picker customizado também no mobile
    onReady(_, __, fp) {
      // Sincroniza tema ao abrir pela primeira vez
      fp.calendarContainer?.classList.toggle('flatpickr-dark', isDark);
    },
    onOpen(_, __, fp) {
      // Garante tema correto ao abrir
      const dark = document.documentElement.getAttribute('data-theme') === 'dark';
      fp.calendarContainer?.classList.toggle('flatpickr-dark', dark);
    },
    onChange(dates, dateStr) {
      // Guarda o valor ISO para usar no addTask
      selectedDeadline = dateStr; // ex: "2025-06-15 14:30"
    },
  });
}

// Submit do formulário (Enter ou clique no botão +)
addForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  const text = taskInput.value.trim();

  // Valida se data+hora foi selecionada
  if (!text) {
    taskInput.focus();
    return;
  }
  if (!selectedDeadline) {
    taskDatetime.focus();
    return;
  }

  // Flatpickr retorna "YYYY-MM-DD HH:MM" — converte para ISO "YYYY-MM-DDTHH:MM"
  const deadline = selectedDeadline.replace(' ', 'T');

  // Solicita permissão de notificação no primeiro uso
  await requestNotificationPermission();

  addTask(text, deadline);

  // Limpa o formulário
  taskInput.value = '';
  taskDatetime._flatpickr?.clear();  // limpa o Flatpickr
  selectedDeadline = '';
  taskInput.focus();
});

// Botão "Limpar concluídas"
document.getElementById('btnClearCompleted').addEventListener('click', clearCompleted);


/* ─────────────────────────────────────────────────────────────
   12. INICIALIZAÇÃO
   Ponto de entrada: roda quando a página carrega.
─────────────────────────────────────────────────────────────*/

function init() {
  loadTheme();                  // 1. aplica o tema salvo ou preferência do SO
  loadSettings();               // 2. carrega configurações (urgencyMinutes)
  syncSettingsUI();             // 3. atualiza visual do painel de config
  state.tasks = loadTasks();    // 4. carrega tarefas do localStorage
  render();                     // 5. renderiza lista na tela
  initDatetimePicker();         // 6. inicializa o Flatpickr
  scheduleAllNotifications();   // 7. re-agenda alertas das tarefas existentes
}

// DOMContentLoaded garante que o HTML já está pronto
// antes de tentar acessar qualquer elemento
document.addEventListener('DOMContentLoaded', init);