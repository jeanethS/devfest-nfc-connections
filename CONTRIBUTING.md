# Contribuir

Este proyecto es una base para encuentros en comunidad. Puedes bifurcarlo para otro evento y cambiar la identidad visual, las preguntas, el ID de evento y el recorrido.

Para proponer una mejora común:

1. Abre un issue con el problema observado y cómo comprobarías que la mejora ayudó a mantener el contacto.
2. Haz fork, crea una rama y cambia solo lo necesario. No incluyas `.env`, claves, tokens, fotos de asistentes ni datos de conversaciones reales.
3. Ejecuta `npm ci` y `npm run build`. Si cambias reglas, verifica la compilación y la autorización con dos usuarios de prueba antes de proponerlas.
4. Abre un pull request que explique qué cambió, cómo lo probaste, qué dato nuevo se recoge y si hay impacto de cuotas o privacidad.

Ideas: explicación verificable de una coincidencia; recordatorios optativos que no envíen mensajes sin revisión; exportación privada del grafo; configuración del ID de evento; accesibilidad de la escena 3D.
