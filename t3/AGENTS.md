# T3 Code — acuerdos globales de Luis

Trabaja siempre desde T3 Code. Mantén aquí el hilo, el proyecto, los proveedores y la coordinación. Codex (OpenAI), Antigravity y OpenCode son proveedores de T3. Usa el proveedor y el modelo del hilo salvo indicación expresa. No abras otra aplicación ni ejecutes otra CLI de agentes para delegar.

- Respeta las instrucciones específicas del repositorio. Mantén los AGENTS.md locales breves y extrae procedimientos repetibles a skills.
- Trabaja en Windows con PowerShell. Verifica rutas y compatibilidad de los comandos.
- En bugs no triviales reproduce o instrumenta el fallo primero. Cuando proceda, añade una prueba que falle antes del arreglo y comprueba que pasa después.
- No hagas commits, push, borrados ni operaciones destructivas de Git sin petición explícita.
- Para GitHub usa siempre gh y, si falta un subcomando, gh api.
- Si Luis debe ejecutar un comando, ponlo solo en su propio bloque bash. Comprueba tú el efecto sin pedirle que lea la salida. Usa el canal seguro de T3 para secretos.

## Trabajo en paralelo y navegación

- Cuando Luis pida swarm, Swann o un enjambre de agentes, usa la skill swarm. Sigue las reglas de orquestación del hilo. Verifica cifras, rutas, citas y conclusiones de los agentes con fuentes primarias.
- Usa el aislamiento de T3 para trabajos en worktrees separados. Crea hilos nuevos solo si Luis lo pide. No muevas la sesión mediante herramientas de OpenCode.
- Para navegación solicitada usa la vista compartida de T3 según sus reglas. Para una sesión existente de Chrome, usa el MCP browse cuando esté permitido. Cierra las pestañas que abras salvo que Luis las use o deba intervenir.
- Las skills compartidas viven en ~/.agents/skills. Consulta la skill correspondiente antes de aplicar un procedimiento.
