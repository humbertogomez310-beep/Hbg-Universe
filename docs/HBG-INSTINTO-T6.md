# T6 — INSTINTO: cosmic UI/UX

## Scope implemented
- Common cosmic design layer (deep blue/purple/magenta/cyan, glass cards, responsive layouts, large controls and visible keyboard focus) scoped to INSTINTO.
- Header mark replaced with a custom neon wolf SVG, no kitten avatar.
- All eight existing screens retained: Inicio, Bloc de notas, Letras/Compositor, Inteligencia, Ideas/Inspiración, Proyectos, Exportar/Respaldar, Universo/Ajustes.
- Subnavigation is keyboard-accessible with aria-current and clear focus-visible styling.
- Home quick access includes “Hablar con HBG Core”; it emits a UI-only event that Shell handles by revealing its voice command bar. The event does not grant capabilities or permissions.
- Existing local persistence, backup/restore, note/project/lyric models and learning profile preserved.

## Evidence
- artifacts/universo-hbg/src/modules/instinto.tsx
- artifacts/universo-hbg/src/ui/Shell.tsx
- artifacts/universo-hbg/src/styles/instinto-cosmic.css
- artifacts/universo-hbg/src/modules/instintoUi.test.mjs
- CI/Preview pending; no production deploy.


## Integración confirmada — 29-12-2026

- PR #237 merged=true; merge commit 8d195d54b6432ea092865125ebaf1545879899e2.
- CI push #2597 y CI pull_request #2599, 27/27 PASS en HEAD 879486dc94903f8d3f178095b1c342d61e06c1d4.
- Vercel Preview READY; Production no recibió este HEAD ni el SHA de merge.
- Main verificada en el SHA de merge. Branch T6 retenida.
- Pendiente OWNER: revisión visual manual en móvil/desktop, verificar persistencia de notas/letras/proyectos y probar el acceso a controles de voz HBG Core.
