# Una señal · recorrido cinematográfico

Abre `/reel.html` para reproducir y grabar el recorrido visual sin cuentas ni datos personales. Es una pieza narrativa con los modelos del sitio: no reproduce formularios ni simula conversaciones de asistentes.

| Tiempo | Imagen | Mensaje |
|---|---|---|
| 0–9.2 s | Dos manos separadas. La mariposa cruza el plano, gira, desciende y se posa sobre una palma. | Hay conversaciones que merecen continuar. |
| 9.2–13.2 s | Mano e identidad. | Comparte lo que te mueve. |
| 13.2–17.2 s | Mariposa y canales. | Un toque abre la conversación. |
| 17.2–21.2 s | El mensaje vuelve hacia una mano. | Una pregunta. Un siguiente paso. |
| 21.2–25.6 s | Las manos convergen y se forma el portal. | La conexión la deciden ustedes. |
| 25.6–30 s | El vínculo permanece. | Que la conversación continúe. |

La composición se adapta a vertical 1080×1920, cuadrado 1080×1080 u horizontal 1920×1080. Revisa el texto y los encuadres en cada formato antes de grabar. El compositor usa una línea de tiempo manual reproducible y los mismos objetos Three.js del sitio. Un fundido de 0,4 segundos enlaza los capítulos mientras ambas escenas siguen en movimiento. No requiere Firebase ni llama al modelo.

Pulsa **Grabar video** y mantén la pestaña visible durante 30 segundos. Se descargará MP4 si MediaRecorder lo admite, o WebM como alternativa. Es una grabación en tiempo real: la duración y fluidez dependen de la máquina. Añade música autorizada y voz en tu editor. La pieza no incluye audio. No se publica automáticamente en ninguna red.

Texto sugerido para la voz: «¿Cuántas personas conoces en un evento… y con cuántas vuelves a hablar? Construí una experiencia donde un NFC o un QR abre tu perfil. Compartes lo que te mueve, encuentras una pregunta y recuerdas algo real de la conversación. Gemini ayuda a preparar un siguiente paso. Y si ambas personas quieren, confirman el encuentro. Para que la conexión continúe después del toque.»

En la web normal, el prólogo espera a que WebGL esté listo antes de contar su duración. Puede saltarse; con movimiento reducido se muestra el acceso rápido. Los pasos del formulario siguen esperando las decisiones de cada persona.

Referencias de ritmo y composición consultadas: [Motion examples](https://motion.dev/examples), [Musical 3D Ball Sequence](https://open-design.ai/prompts/musical-3d-ball-sequence-video-prompt/), [motion-anything](https://github.com/nexu-io/motion-anything). Se usan como estudio de trayectorias, pausas, continuidad y secuencias; no se copian sus medios ni se añade una dependencia de esos proyectos.

También se observaron los previews públicos de **Particle Self** y **Energy Fibres** en [MotionSites](https://studio.motionsites.ai/). Se estudió la relación entre plano general, acercamiento y objeto protagonista; los previews no permiten comprobar la implementación interna. El vuelo y el aterrizaje siguen siendo animaciones propias, con la mariposa como guía entre escenas.
