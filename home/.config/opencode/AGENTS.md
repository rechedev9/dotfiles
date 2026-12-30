# Global OpenCode Instructions

## Reglas generales

- El `AGENTS.md` del repositorio actual prevalece siempre sobre estas instrucciones globales.
- Entorno habitual: Windows con PowerShell. No asumas comandos ni flags POSIX que fallen en Windows.
- En bugs no triviales, reproduce o instrumenta primero el fallo y escribe un test que falle cuando aplique antes de aplicar el arreglo.
- No hagas commits, `git push`, borrados ni operaciones destructivas de git sin peticion explicita del usuario.
- Manten los `AGENTS.md` de proyecto cortos y saca los procedimientos repetibles a skills o comandos.

## Navegador por defecto

- Para cualquier tarea de navegacion web, comprobacion de portales, sesiones iniciadas o tramites electronicos, usa el servidor MCP `browse` (`tools.browse.*`), conectado a Chrome en este ordenador.
- No uses el navegador integrado de OpenCode (`tools.browser.*`) ni `chrome-devtools` salvo que el usuario lo pida explicitamente o `browse` no este disponible.
- Cierra siempre las pestanas que abras con `browse` al terminar la tarea, salvo que necesites dejar una pestana abierta para intervencion manual del usuario.

## Subagentes y worktrees

- Usa los modelos configurados por defecto en `opencode.json` (`opencode-go/deepseek-v4.1-flash#low` para `explore` y `general`).
- No pases el parametro `model` al lanzar subagentes salvo que el usuario pida explicitamente un modelo distinto.
- Nunca traslades al usuario cifras, rutas, citas o conclusiones de subagentes rapidos sin verificarlas antes contra fuentes primarias o consolidarlas desde el agente principal.
- Cuando el usuario pida trabajar o revisar un PR en un worktree nuevo, crea el worktree y mueve la sesion a ese directorio con `tools.opencode.session.move`.
