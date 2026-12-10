# Una conexión que continúa · NFC + Firebase + Gemini

Código abierto para talleres y comunidades. Un tag NFC, sticker, llavero, brazalete o enlace abre un perfil. Dos personas que ya están conversando descubren intereses o tecnologías en común, eligen una pregunta y pueden retomar la charla después del evento. [Demo de Jeaneth](https://devfest-nfc-jeaneth-2026-1207.web.app/).

La página principal comienza con tres preguntas para crear tu propia identidad digital; no muestra un perfil de ejemplo. El cuestionario, identidad y canales ocupan pantallas completas, sin ventanas modales. Al abrir una URL de perfil `?p=slug` o tocar un NFC ya vinculado `?t=id`, se ve el perfil de esa persona y desde ahí se inicia la conexión. La entrada usa una mano animada, la transición a identidad digital mueve esa mano y la pantalla de canales presenta la mariposa.

**NFC opcional:** la entrada y cada perfil publicado tienen QR descargables. La estación genera además un QR público por señal con exactamente la URL que se grabaría en el NFC. Se puede imprimir y usar como sustituto físico del chip; antes de activarla muestra el flujo para vincularla y después abre el perfil. La estación acepta lotes de hasta 100 señales nuevas; revisa cuántas ya preparaste antes de crear más.

## Qué incluye

- Perfil público con WhatsApp, email, Instagram, LinkedIn, X y GitHub. Cada persona decide qué mostrar.
- Intereses, «Puedo compartir / Quiero aprender» y hasta tres repositorios públicos recientes de GitHub por perfil. Gemini sugiere dos preguntas basadas en esos datos; hay preguntas locales cuando no responde.
- Seguimiento: nombre, contexto, un detalle que la persona escuchó y un siguiente paso propuesto generan un borrador editable. Una nota de voz de hasta 20 segundos se transcribe con Gemini solo al pulsar el botón; la persona revisa el texto. Foto y audio permanecen en el dispositivo hasta que se comparten explícitamente.
- Encuentros y siguiente paso propuestos por una persona y confirmados por la otra. El grafo privado muestra solo encuentros confirmados; Firestore limita lectura y escritura a participantes.
- Búsquedas en Google para revisar titulares o artículos públicos de los perfiles, y un enlace opcional para crear un recordatorio de seguimiento en Google Calendar. La persona verifica resultados y guarda el recordatorio si le sirve.
- Escena Three.js de manos, mariposa y portal, con alternativa estática para movimiento reducido o falta de WebGL.

La app **no** importa automáticamente el historial de LinkedIn/Instagram, detecta seguidores ni envía mensajes o follow automáticos. El grafo refleja confirmaciones dentro de la app, no relaciones inferidas de redes sociales.

**Agente de continuidad (opcional, listo en código y pendiente de desplegar):** `agent-service/` prepara con Cloud Run un siguiente paso y un borrador editable a partir de dos perfiles y una nota voluntaria. Verifica Google Auth/App Check, consulta GitHub solo si se elige, y deja toda acción externa en manos de las personas. Sin `VITE_AGENT_API_URL` la web conserva el flujo actual. Lee [su guía de despliegue y costos](agent-service/README.md); este servicio no está activo en la demo pública y requiere acceso al proyecto Cloud Run y permisos de lectura al Firestore de la web. El proyecto propuesto para Cloud Run es `gdp-event-vx6lce`; aún falta autenticar `jeaneth.hernandez.rios@gmail.com` y comprobar sus créditos.
Las búsquedas abren Google; sus resultados no se incorporan a Gemini sin revisión. El grounding automático de Gemini con Google Search no está disponible en el nivel gratuito del modelo de esta demo, y la antigua Custom Search JSON API está cerrada a nuevos clientes.

La comparación toma los **dos primeros intereses de cada persona**. Si la dueña abre su propio enlace, la app pide los datos de quien está con ella. Opcionalmente, ambas pueden elegir un resultado de Google con título y URL por persona y pedir nuevas preguntas. Gemini recibe únicamente las pistas elegidas, y si responde de forma genérica se muestran preguntas locales basadas en las pistas.

## Prueba local

```bash
npm ci
npm run dev
```

Abre la dirección que muestra Vite. Sin `.env` hay perfil de muestra, coincidencias locales y seguimiento sencillo; no se guardan encuentros ni se publica un perfil propio. No abras `index.html` mediante `file://`.

## Tu propio evento en Firebase

1. Crea un proyecto Firebase y registra una app web. Activa Authentication con Google, Firestore y Hosting.
2. Para las preguntas y mensajes con IA, configura Firebase AI Logic con Gemini Developer API y App Check con reCAPTCHA Enterprise. Comprueba el modelo y la cuota disponibles para tu proyecto.
3. Copia `.env.example` a `.env` y sustituye todos los valores. Son datos de configuración pública de Firebase, pero no publiques tokens de depuración ni secretos del servidor. Para localhost con App Check enforced, registra un debug token según [la guía de Firebase](https://firebase.google.com/docs/ai-logic/get-started?platform=web).
4. Cambia los datos del perfil de ejemplo en `src/main.js`, el nombre del evento en `index.html`, y `devfest-2026` **tanto** en `src/main.js` como en `firestore.rules`. En Authentication, autoriza tu dominio de Hosting.
5. Instala la CLI de Firebase, inicia sesión y despliega:

   ```bash
   npm run build
   firebase login
   firebase use --add
   firebase deploy --only firestore:rules,hosting
   ```

6. Publica dos perfiles desde cuentas distintas, abre el enlace `?p=slug` y comprueba la propuesta y confirmación de un encuentro. En el perfil publicado aparece **Grabar mi NFC desde esta web** si el navegador admite Web NFC (por ejemplo, Chrome en Android): concede permiso y acerca una etiqueta NDEF escribible; se reemplaza su contenido anterior. También puedes copiar la URL completa. En iPhone, Safari no permite escribir desde la web, pero un iPhone compatible puede leer la URL ya grabada sin instalar una app. El chip no necesita datos personales.

El prototipo está diseñado para un proyecto Spark. Las cuotas de Firebase y Gemini se comparten por proyecto y pueden variar; prepara perfiles de respaldo y prueba con el volumen esperado de asistentes. No uses Cloud Functions ni Storage si tu objetivo es seguir en Spark. El perfil de muestra y la identidad visual son intencionalmente de Jeaneth para la demo: hazlos tuyos al bifurcar el repo.

## Etiquetas pregrabadas para iPhone

En la cuenta autorizada para la estación, **Preparar NFC** crea identificadores y dos QR por señal (hasta 100 por lote). El **QR público** contiene `?t=identificador`, igual que el NFC; se puede descargar, pegar o compartir. La **tarjeta privada** contiene `?claim=identificador#code=secreto` y solo se entrega a quien recibirá la señal. Imprime ambos lotes por separado. La persona escanea la tarjeta privada con su iPhone, inicia sesión, elige un perfil y lo vincula. Después puede editarlo sin cambiar el QR público ni regrabar el chip. No publiques las tarjetas privadas. En un fork, configura las cuentas de la estación en `firestore.rules` y `src/main.js`. Prueba el flujo con dos cuentas y un QR físico antes del evento.

## Participa

Puedes hacer **fork** y adaptar el recorrido a tu evento, o mandar un **pull request** con una mejora reutilizable. Lee [CONTRIBUTING.md](CONTRIBUTING.md) y el [ejercicio del taller](docs/workshop.md). Un aporte valioso mide si las personas volvieron a conversar, no cuántas tarjetas se abrieron.

## Datos y límites

- Los perfiles son públicos: publica solo los canales que quieras compartir. Las pistas de GitHub provienen de repos públicos. La señal rápida no se guarda en Firestore; el nombre, los temas y los repos consultados se incluyen en la solicitud a Gemini cuando está disponible.
- Las solicitudes de encuentro y el grafo solo son legibles por las dos personas implicadas. Confirmar requiere una cuenta y un perfil de cada parte. No hay detección automática de taps: NFC abre una URL.
- WhatsApp abre un borrador precargado. La persona decide si lo envía. Instagram, LinkedIn y X se abren como perfiles; no hay API de publicación integrada. La foto no viaja a Gemini. El audio se envía a Gemini solo si la persona pide la transcripción; ningún archivo se guarda en Firestore.
- La consulta pública de GitHub puede quedar limitada sin autenticación. Hay preguntas locales de respaldo. En teléfonos, prueba el inicio de sesión con Google antes del taller.

Licencia: MIT.
