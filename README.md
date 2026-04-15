# Daily tasks.

Um gerenciador de tarefas simples e elegante com notificações de prazo.
<div align="center">
<img src="./preview-readme/preview.png" alt = "Preview do Projeto Daily tasks." width="700" />
</div>

## Funcionalidades

- Adicionar tarefas com prazos
- Marcar tarefas como concluídas
- Filtrar por status (Todas / Pendentes / Concluídas)
- Alternar entre tema claro/escuro
- Notificações locais para prazos próximos
- Suporte offline (Service Worker)

## Tecnologias

- **HTML5** - Estrutura semântica
- **CSS3** - Variáveis customizadas, animações
- **JavaScript Vanilla** - Sem frameworks
- **Service Worker** - Suporte offline

## Sobre

Este projeto foi desenvolvido por **Brendow Makino** como portfólio de aprendizado, com auxílio de IA para revisão de código e debug.

## Limitações conhecidas

- **Notificações no iOS** — O Safari não suporta `showNotification` via Service Worker. Notificações funcionam apenas enquanto a aba está aberta. (Limitação do navegador, não do app.)
- **PWA parcial** — O Service Worker funciona, mas ainda falta o `manifest.json` para instalação na tela inicial. (Planejado para próxima versão.)
- **Prazos em fusos diferentes** — Os prazos são salvos no fuso local do dispositivo. Se o usuário mudar de fuso, os horários podem não corresponder ao esperado.

## Como executar

Basta abrir o `index.html` no navegador:

```bash
# Ou use um servidor HTTP simples
npx http-server
```

## Melhorias futuras

- [ ] Arrastar e soltar para reordenar tarefas
- [ ] Exportar tarefas para JSON
- [ ] Tarefas recorrentes

---

Feito com ❤️ para fins de aprendizado.
