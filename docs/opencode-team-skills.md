# OpenCode: investigacion de skills del equipo y configuracion aplicada

Investigacion realizada el 29 de diciembre de 2026 sobre fuentes publicas de GitHub (`anomalyco/opencode`, repositorios de la organizacion `anomalyco`, dotfiles, gists y PRs de miembros y contribuidores clave) y configuracion aplicada en `home/.config/opencode/`.

## Conclusion principal

No existe ninguna filtracion publica de un paquete secreto de skills privadas de Anomaly. El patron real del equipo es el opuesto a los megapacks comunitarios: ninguno de los 11 miembros principales analizados tiene estrellados, forkeados ni contribuidos `obra/superpowers`, `anthropics/skills` ni `vercel-labs/agent-skills`.

En su lugar trabajan con tres piezas simples:

1. Archivos `AGENTS.md` globales y de repositorio cortos (por debajo de ~35 lineas en global).
2. Skills locales dentro de cada repositorio o herramienta CLI propia, mas un grupo pequeno de skills portables de alto valor.
3. Uso intensivo de subagentes paralelos baratos para lectura e investigacion y un modelo principal fuerte para verificar y decidir.

Dax Raad (`thdxr`) lo resumio en el episodio 1021 de Syntax y en X: en sus equipos personales usan configuraciones bastante vanilla y donde concentran mas MCPs y skills es en su servidor y bot interno de Discord (`gangprompt`).

## Rastros internos reales, PRs cerrados y gists publicos

1. **`anomalyco/opencode` PR #67554** ([enlace](https://github.com/anomalyco/opencode/pull/67554)): el bot subio una skill llamada `setup-dev` pedida por `neriousy` desde Slack y se cerro por ser solo para uso interno.
2. **`anomalyco/opencode` PR #53485** ([enlace](https://github.com/anomalyco/opencode/pull/53485)): David Hill (`iamdavidhill`) propuso 7 skills de sistema de diseno `opencode-ui` y menciono el repositorio privado `anomalyco/opencode-design-agents`.
3. **Gist de James Long (`jlongster`)** ([enlace](https://gist.github.com/jlongster/e33e6b22745204ea4b4d36b18da3dda2)): referencia el repositorio privado `anomalyco/internal-opencode-plugins.git`, sin exponer codigo ni skills privadas.
4. **Dotfiles de Aiden Cline (`rekram1-node`)** ([AGENTS.md](https://github.com/rekram1-node/dotfiles/blob/main/dot_config/opencode/AGENTS.md)): su `AGENTS.md` global referencia una skill personal no publica (`aiden-communication`) y mantiene `opencode.jsonc` fuera del repositorio mediante `.gitignore`.
5. **`anomalyco/opencode-android` PR #33** ([enlace](https://github.com/anomalyco/opencode-android/pull/33)): Dan Smolsky (`Tarquinen`) subio 4 skills movidas desde su entorno local (`android-vm`, `android-phone-build`, `before-after-video` y `ui-review`).
6. **Aclaracion sobre el incidente de octubre de 2026**: el incidente de seguridad de OpenCode Console afecto a claves de proveedores en workspaces de un sistema legado, no a skills ni prompts internos.

## Skills activas e historicas dentro de `anomalyco`

### Repositorio principal `anomalyco/opencode`

- **Skills activas en `.opencode/skills/`** ([arbol](https://github.com/anomalyco/opencode/tree/dev/.opencode/skills)): `effect`, `focus-states`, `opencode-dev`, `pull-request`, `rtl-aware-development`, `sample-skill`, `tui-tests` y `unit-tests`.
- **Skills retiradas en historial git**: `improve-codebase-architecture`, `ideal-pseudocode`, `opencode-drive`, `debug-opencode`, `app-e2e-tests`, `component-tests` y `bun-file-io`.
- **Skills integradas en codigo**: `opencode`, `report`, `browser` y `codemode-agents` en el core, `rune-ui` en desktop y 14 skills oficiales de Figma vendored en el plugin opcional de Figma.
- **Comandos locales en `.opencode/command/`**: `ai-deps`, `commit`, `issues`, `learn`, `rmslop`, `spellcheck` y `translate`, junto al subagente `translator`.

### Otros repositorios de `anomalyco`

El equipo publica la skill junto a cada herramienta interna en lugar de mantener un monorepo global de skills: `blood`, `hex` (`hex`, `hex-annotate`, `hex-personal-commands`), `rune`, `bloodshot`, `tear`, `baku` (`baku`, `baku-blood`, `baku-blood-hotload`, `style-pack`, `tear`), `spaceman`, `strobe`, `opencode-drive`, `terminal-control`, `opentui`, `deadbolt`, `browser-control` (`browser-control`, `gauntlet`, `self-iteration`), `sst` (`document-component`), `models.dev` (`audit-reasoning-options`) y `transcribe.cpp`.

## Skills personales y configuraciones publicas por miembro

| Miembro | GitHub | Publicacion principal y hallazgos |
|---|---|---|
| Kit Langton | [`kitlangton`](https://github.com/kitlangton) | Hub publico [skills.kitlangton.com](https://skills.kitlangton.com/) con 8 skills (`swarm`, `api-design`, `simplify`, `first-principles`, `decisions`, `catch-up`, `pr-brief`, `effect`), repo [`kitlangton/skills`](https://github.com/kitlangton/skills) (`code-walkthrough` en historial) y skills en `scrawl`, `skulk`, `docket`, `2password`, `stack`, `psychopomp` y `motel`. Autor de `gang-grill` para el bot interno. |
| Shoubhit Dash | [`nexxeln`](https://github.com/nexxeln) | [`nexxeln/opencode-config`](https://github.com/nexxeln/opencode-config) con 8 skills (`agent-browser`, `frontend-design`, `git`, `repo-explorer`, `skill-creator`, `solidjs`, `thermo-nuclear-code-quality-review`, `ui`), 5 subagentes y 3 comandos; [`nexxeln/oc-pstack`](https://github.com/nexxeln/oc-pstack) portando las 58 skills de `pstack` de Lauren Tan (`poteto`). |
| Aiden Cline | [`rekram1-node`](https://github.com/rekram1-node) | [`rekram1-node/skills`](https://github.com/rekram1-node/skills) (`change-walkthrough`, `concept-walkthrough`), [`rekram1-node/dotfiles`](https://github.com/rekram1-node/dotfiles) (`manage-dotfiles`, `grill-me` historica). Confirmo en X la adopcion de `show-me` (`humanlayer/skills`) por todo el equipo. |
| Luke Parker | [`Hona`](https://github.com/Hona) | `AGENTS.md` global y comandos slash en [gists](https://gist.github.com/Hona) (`guided-review`, `skeptical`, `taste`, `code-like-luke`, `refactor`, `deslop2`); skills `eval-writing`, `mesh`, `rune` y `rtl-aware-development`. |
| Dan Smolsky | [`Tarquinen`](https://github.com/Tarquinen) | [`Tarquinen/dotfiles`](https://github.com/Tarquinen/dotfiles) (`opencode.jsonc`, `AGENTS.md`, 2 subagentes de investigacion, 12 comandos) y las 4 skills de Android en `opencode-android` PR #33. |
| James Long | [`jlongster`](https://github.com/jlongster) | Skill `canvas` en [`jlongster/opencode-canvas`](https://github.com/jlongster/opencode-canvas), `opencode-drive` en `anomalyco/opencode-drive`, contribuciones a `tear`, y `AGENTS.md` global corto en [`jlongster/jamesbox`](https://github.com/jlongster/jamesbox/blob/main/setup.md). |
| Brendan Allan | [`Brendonovich`](https://github.com/Brendonovich) | Skills locales `solidjs` y `verify-macrograph` en [`Brendonovich/cf-effect-experiment`](https://github.com/Brendonovich/cf-effect-experiment), aplicando divulgacion progresiva al estilo de `poteto`. |
| Filip Hejmowski | [`neriousy`](https://github.com/neriousy) | `react-doctor` en `open-doctor`, `opencode-browser-architecture`, `opentui-browser-architecture` y mejoras de carga de skills en OpenCode. |
| Gianmarco Simone | [`gsimone`](https://github.com/gsimone) | [`gsimone/skills`](https://github.com/gsimone/skills) con 8 skills (`coda`, `contact-sheet`, `gitcrawl-local-first`, `github-pr-fastpath`, `hawk`, `kestrel`, `stacked-prs`, `webgpu-chart-rendering`) y la skill `pull-request` del repo principal. |
| Victor / Aarav Sareen | [`vimtor`](https://github.com/vimtor), [`arvsrn`](https://github.com/arvsrn) | `vimtor`: `package-publishing` y `gh-vet`. `arvsrn`: `dev-stack` y `agent-canvas`. |
| Dax Raad, Adam Elmore, Frank Wang, Jay V, Simon Klee, `usrnk1` | [`thdxr`](https://github.com/thdxr), [`adamdotdevin`](https://github.com/adamdotdevin), [`fwang`](https://github.com/fwang), [`jayair`](https://github.com/jayair), [`simonklee`](https://github.com/simonklee), [`usrnk1`](https://github.com/usrnk1) | Sin bibliotecas personales publicas de skills. Dax y Simon usan sesion principal fijada con subagentes en worktrees y `AGENTS.md`; Adam mantiene [`opencode-peers`](https://github.com/adamdotdevin/opencode-peers) y el sistema de politicas de skills; `usrnk1` escribio `focus-states`. |

## Skills de terceros con adopcion real confirmada

1. [`emilkowalski/skills`](https://github.com/emilkowalski/skills): recomendado expresamente en `services/site/DESIGN.md` de `anomalyco/opencode`.
2. `show-me` de [`humanlayer/skills`](https://github.com/humanlayer/skills/blob/main/plugins/show-me/skills/show-me/SKILL.md): adoptado por todo el equipo para explicar sistemas con diagramas y artefactos HTML.
3. `pstack` de `poteto`: portado por `nexxeln` en `oc-pstack` y citado por `Brendonovich` como modelo para mantener `AGENTS.md` corto.
4. [`mattpocock/skills`](https://github.com/mattpocock/skills): estrellado por `arvsrn` y `MrMushrooooom`, origen de `grill-me` e `improve-codebase-architecture` antes de ser retiradas.
5. `skills.sh` (`vercel-labs/skills`): usado como instalador por Aiden, Kit, `vimtor`, `gsimone` y `kommander`.

## `gangprompt` y `gang-grill`

`gangprompt` es el servidor compartido de OpenCode y el bot de Discord interno del equipo de Anomaly detras de Cloudflare Access (`gangprompt.opencode.ai`) para hacer *gangprompting* (varias personas colaborando con el mismo agente).

- Concentra los MCPs y skills compartidos del equipo (Slack, Discord, GitHub, diagnosticos) para mantener los portatiles personales casi vanilla.
- Su skill estrella, `gang-grill` (creada por Kit Langton), actua como entrevistador grupal en Discord para desbloquear decisiones de arquitectura lanzando preguntas numeradas a varios miembros a la vez.

## Effort de subagentes (`#low` para swarms)

No existe una norma unica publicada para todos los miembros, pero tres fuentes apuntan a la misma division practica:

1. Dax Raad comento en X (4 de noviembre de 2026) que el equipo estaba moviendo los subagentes a DeepSeek Flash dejando el modelo fuerte solo en el agente principal.
2. La skill `swarm` de Kit Langton lanza entre 3 y 30 workers baratos sobre angulos disjuntos y entrega el material sin recortar a un modelo fuerte para sintetizar.
3. La skill integrada `codemode-agents` de OpenCode (`packages/core/src/tool/plugin/codemode-agents.md`) recomienda `#low` para workers mecanicos y rapidos en paralelo.

## Configuracion aplicada en este repositorio

Todo el setup resultante vive en `home/.config/opencode/`:

```mermaid
flowchart TB
    User["Prompt en OpenCode"] --> Main["Agente principal: build / plan\nModelo fuerte (#high)"]

    subgraph AlwaysOn["Contexto base siempre cargado"]
        AgentsMd["AGENTS.md global (25 lineas)\n- AGENTS.md local manda\n- Reproducir antes de parchear\n- Worktrees con session.move\n- Verificar subagentes antes de responder"]
        Policies["opencode.example.json\n- Permitido: opencode-go y google-ai-plan\n- Bloqueados: groq, deepseek API, opencode free"]
    end

    AlwaysOn -.-> Main

    subgraph Commands["Comandos slash (0 tokens hasta llamarlos)"]
        C1["/skeptical - verificar en fuente primaria"]
        C2["/taste - copiar arquitectura del repo"]
        C3["/rmslop - limpiar relleno de IA"]
        C4["/guided-review - aprobar diff bloque a bloque"]
    end

    User -.->|"invocas con /"| Commands
    Commands --> Main

    subgraph Swarm["Ejecucion paralela barata"]
        Workers["Subagentes: explore y general\nopencode-go/deepseek-v4.1-flash#low"]
    end

    Main -->|"swarm o lectura paralela"| Workers
    Workers -->|"hallazgos crudos"| Main

    subgraph ActiveSkills["Skills del equipo de OpenCode"]
        S1["Kit Langton: swarm, simplify, catch-up, decisions, pr-brief"]
        S2["Aiden Cline: change-walkthrough, concept-walkthrough"]
        S3["HumanLayer (manual): show-me"]
    end

    ActiveSkills -.->|"carga bajo demanda"| Main
```

### Inventario en `home/.config/opencode/`

| Ruta | Origen | Funcion |
|---|---|---|
| `AGENTS.md` | Propio (patrones de Dax, Kit, Hona, Brendonovich, James Long) | Reglas globales cortas: precedencia del `AGENTS.md` local, reproducir antes de parchear, worktrees con `session.move`, verificacion obligatoria de subagentes |
| `opencode.example.json` | Plantilla portable | Politicas de proveedores (`deny` a `groq`, `deepseek` API directa y `opencode` free) y enrutado de `explore`/`general` a `opencode-go/deepseek-v4.1-flash#low` |
| `command/guided-review.md` | Luke Parker (`Hona`) | Revision guiada bloque a bloque en orden logico para evitar aprobaciones a ciegas |
| `command/rmslop.md` | `anomalyco/opencode` | Limpieza de comentarios sobrantes, `try/catch` defensivos raros y casts a `any` en el diff |
| `command/skeptical.md` | Luke Parker (`Hona`) | Interruptor bajo demanda que prohibe adivinar y obliga a verificar en codigo fuente real |
| `command/taste.md` | Luke Parker (`Hona`) | Obliga a estudiar archivos vecinos antes de programar para clavar estilo y arquitectura |
| `skills/swarm/SKILL.md` | Kit Langton (`skills.kitlangton.com`) | Enjambres paralelos con workers baratos sobre angulos disjuntos y sintesis fuerte sin recorte |
| `skills/simplify/SKILL.md` | Kit Langton (`skills.kitlangton.com`) | Pasada de simplificacion eliminando abstracciones, estado e indireccion innecesaria |
| `skills/catch-up/SKILL.md` | Kit Langton (`skills.kitlangton.com`) | Resumen escaneable de estado agrupado por temas sin ruido tecnico |
| `skills/decisions/SKILL.md` | Kit Langton (`skills.kitlangton.com`) | Desbloqueo de decisiones abiertas estrictamente una por mensaje |
| `skills/pr-brief/SKILL.md` | Kit Langton (`skills.kitlangton.com`) | Resumen de un PR o rama en una pantalla con veredicto, mapa Mermaid y riesgos |
| `skills/change-walkthrough/SKILL.md` | Aiden Cline (`rekram1-node/skills`) | Recorrido interactivo paso a paso de un PR, commit o diff |
| `skills/concept-walkthrough/SKILL.md` | Aiden Cline (`rekram1-node/skills`) | Explicacion progresiva de un concepto, protocolo o sistema pieza a pieza |
| `skills/show-me/SKILL.md` | HumanLayer (`humanlayer/skills`) | Diagramas claros y artefactos HTML enfocados (`disable-model-invocation: true`, invocacion manual) |

## Flujo diario de ejemplo

```text
1. Trabajo nuevo     -> worktree + session.move -> grill-architecture / decisions
2. Investigacion     -> swarm en DeepSeek Flash #low -> sintesis verificada en modelo fuerte
3. Implementacion    -> /taste (o /skeptical si hay dudas sobre una API)
4. Pulido y entrega  -> /rmslop -> simplify -> pr-brief o /guided-review
5. Explicacion       -> @show-me / change-walkthrough / concept-walkthrough / catch-up
```

## Restauracion rapida

- **Linux / macOS**: `./install.sh` enlaza `AGENTS.md`, `command/*.md` y `skills/*` en `~/.config/opencode/`. Copia o mezcla manualmente `home/.config/opencode/opencode.example.json` en `~/.config/opencode/opencode.json` ajustando tus proveedores y servidores MCP locales.
- **Windows (PowerShell)**: copia `home/.config/opencode/AGENTS.md`, `command/` y `skills/` dentro de `%USERPROFILE%\.config\opencode\`, y aplica manualmente los bloques `policies` y `agents` de `opencode.example.json` a tu `opencode.json`.
