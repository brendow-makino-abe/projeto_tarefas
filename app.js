/* ═══════════════════════════════════════════════════════════════
   app.js — Todo App
   Estrutura:
     1. Estado da aplicação
     2. Persistência (localStorage)
     3. Renderização
     4. Ações (adicionar, deletar, concluir, limpar)
     5. Filtros
     6. Dark Mode
     7. Inicialização
═══════════════════════════════════════════════════════════════ */


/* ─────────────────────────────────────────────────────────────
   1. ESTADO DA APLICAÇÃO
   Uma única fonte de verdade: tudo parte daqui.
───────────────────────────────────────────────────────────────
   Cada tarefa tem a forma:
   {
     id:        string  — identificador único (timestamp)
     text:      string  — texto da tarefa
     done:      boolean — se está concluída
     createdAt: number  — timestamp de criação
   }
───────────────────────────────────────────────────────────────*/

const state = {
  tasks:         [],        // array com todas as tarefas
  currentFilter: 'all',     // 'all' | 'active' | 'completed'
};


/* ─────────────────────────────────────────────────────────────
   2. PERSISTÊNCIA — localStorage
   Salva e carrega as tarefas no navegador.
   Assim os dados sobrevivem ao recarregar a página.
─────────────────────────────────────────────────────────────*/

const STORAGE_KEY = 'todo-app:tasks';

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


/* ─────────────────────────────────────────────────────────────
   3. RENDERIZAÇÃO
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
 * Cria um elemento <li> para uma tarefa
 * usando o <template> definido no HTML.
 *
 * Usar template é mais eficiente do que montar
 * strings de HTML dentro do JS (evita XSS também).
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

  // Se já está concluída, aplica a classe visual
  if (task.done) {
    li.classList.add('task-item--done');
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
 *
 * Isso é intencional: manter a lista sincronizada
 * com o estado é mais simples do que fazer updates parciais.
 */
function render() {
  const filtered = getFilteredTasks();

  // Limpa a lista atual
  taskList.innerHTML = '';

  // Mostra estado vazio ou a lista
  if (filtered.length === 0) {
    emptyState.classList.add('empty-state--visible');
  } else {
    emptyState.classList.remove('empty-state--visible');
    filtered.forEach(task => {
      taskList.appendChild(createTaskElement(task));
    });
  }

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
   4. AÇÕES
   Cada ação: modifica o estado → salva → renderiza.
   Esse ciclo garante que a tela sempre reflete a realidade.
─────────────────────────────────────────────────────────────*/

/**
 * Adiciona uma nova tarefa ao estado.
 * @param {string} text — texto digitado pelo usuário
 */
function addTask(text) {
  const trimmed = text.trim();

  // Ignora se estiver vazio
  if (!trimmed) return;

  const newTask = {
    id:        String(Date.now()),   // ID único baseado no tempo
    text:      trimmed,
    done:      false,
    createdAt: Date.now(),
  };

  // Adiciona no início da lista (mais recente primeiro)
  state.tasks.unshift(newTask);

  saveTasks();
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
   5. FILTROS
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
   6. DARK MODE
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
 */
function toggleTheme() {
  const current = htmlEl.getAttribute('data-theme');
  applyTheme(current === 'dark' ? 'light' : 'dark');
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
   7. EVENTOS DO FORMULÁRIO E BOTÃO LIMPAR
─────────────────────────────────────────────────────────────*/

const addForm   = document.getElementById('addForm');
const taskInput = document.getElementById('taskInput');

// Submit do formulário (Enter ou clique no botão +)
addForm.addEventListener('submit', (e) => {
  e.preventDefault(); // impede o reload da página
  addTask(taskInput.value);
  taskInput.value = ''; // limpa o campo após adicionar
  taskInput.focus();    // mantém o foco para digitar a próxima
});

// Botão "Limpar concluídas"
document.getElementById('btnClearCompleted').addEventListener('click', clearCompleted);


/* ─────────────────────────────────────────────────────────────
   8. INICIALIZAÇÃO
   Ponto de entrada: roda quando a página carrega.
─────────────────────────────────────────────────────────────*/

function init() {
  loadTheme();               // 1. aplica o tema salvo
  state.tasks = loadTasks(); // 2. carrega tarefas do localStorage
  render();                  // 3. desenha a lista na tela
}

// DOMContentLoaded garante que o HTML já está pronto
// antes de tentar acessar qualquer elemento
document.addEventListener('DOMContentLoaded', init);