/* ═══════════════════════════════════════════════════════════════
   sw.js — Service Worker · Todo App Fase 2

   Responsabilidades:
     1. Receber mensagens do app.js via postMessage
     2. Exibir notificações mesmo com a aba em background
     3. Manter cache básico para funcionamento offline (PWA base)

   Como funciona:
     O app.js calcula QUANDO cada notificação deve aparecer.
     Ele envia uma mensagem { type: 'SHOW_NOTIFICATION', ... }
     para cá via postMessage com um delay (setTimeout).
     O SW exibe a notificação usando showNotification(),
     que funciona mesmo sem a aba estar em foco.

   LIMITAÇÃO:
     Se o navegador inteiro for fechado, os setTimeout do app.js
     são cancelados e as notificações não chegam.
     Para isso seria necessário Push API + servidor backend.
     (Roadmap: Fase 3 com Firebase Cloud Messaging)
═══════════════════════════════════════════════════════════════ */

const SW_VERSION  = 'todo-app-v3';
const CACHE_URLS  = [
  './',
  './index.html',
  './app.js',
  './style/index.css',
  './style/tokens.css',
  './style/base.css',
  './style/buttons.css',
  './style/header.css',
  './style/layout.css',
  './style/add-form.css',
  './style/filters.css',
  './style/tasks-meta.css',
  './style/tasks.css',
  './style/settings.css',
  './style/responsive.css',
];

/* ─────────────────────────────────────────────────────────────
   INSTALAÇÃO
   Faz cache dos arquivos principais para acesso offline.
─────────────────────────────────────────────────────────────*/
self.addEventListener('install', event => {
  console.log('[SW] Instalando versão:', SW_VERSION);

  event.waitUntil(
    caches.open(SW_VERSION).then(cache => {
      return cache.addAll(CACHE_URLS);
    })
  );

  // Ativa imediatamente sem esperar fechar abas antigas
  self.skipWaiting();
});

/* ─────────────────────────────────────────────────────────────
   ATIVAÇÃO
   Remove caches de versões antigas.
─────────────────────────────────────────────────────────────*/
self.addEventListener('activate', event => {
  console.log('[SW] Ativado:', SW_VERSION);

  event.waitUntil(
    caches.keys().then(keys =>
      Promise.all(
        keys
          .filter(key => key !== SW_VERSION)
          .map(key => {
            console.log('[SW] Removendo cache antigo:', key);
            return caches.delete(key);
          })
      )
    )
  );

  // Assume controle de todas as abas abertas imediatamente
  self.clients.claim();
});

/* ─────────────────────────────────────────────────────────────
   FETCH — Estratégia: Cache First com fallback para rede
   Para os arquivos do app, serve do cache se disponível.
   Para outros recursos (fontes, etc.), vai direto à rede.
─────────────────────────────────────────────────────────────*/
self.addEventListener('fetch', event => {
  // Ignora requisições não-GET (POST, etc.)
  if (event.request.method !== 'GET') return;

  event.respondWith(
    caches.match(event.request).then(cached => {
      // Retorna do cache se disponível, senão busca na rede
      return cached || fetch(event.request);
    })
  );
});

/* ─────────────────────────────────────────────────────────────
   MENSAGENS — recebe do app.js via postMessage

   O app.js envia:
   {
     type:  'SHOW_NOTIFICATION',
     title: string,
     body:  string,
   }
─────────────────────────────────────────────────────────────*/
self.addEventListener('message', event => {
  const { type, title, body } = event.data || {};

  if (type !== 'SHOW_NOTIFICATION') return;

  // showNotification() funciona mesmo com aba em background
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon:   './icon.png',   // opcional: adicione um ícone 192x192
      badge:  './icon.png',
      tag:    `todo-${Date.now()}`, // tag única evita agrupar notificações
      renotify: true,
      data: { timestamp: Date.now() },
    })
  );
});

/* ─────────────────────────────────────────────────────────────
   CLIQUE NA NOTIFICAÇÃO
   Foca a aba do app ao clicar na notificação.
─────────────────────────────────────────────────────────────*/
self.addEventListener('notificationclick', event => {
  event.notification.close();

  event.waitUntil(
    // Busca abas abertas com a URL do app
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clientList => {
      // Se já tem uma aba aberta, foca nela
      for (const client of clientList) {
        if (client.url.includes('index.html') || client.url.endsWith('/')) {
          return client.focus();
        }
      }
      // Se não tem aba aberta, abre uma nova
      return clients.openWindow('./');
    })
  );
});