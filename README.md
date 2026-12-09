# Una conexión que continúa · DevFest

## Nuevo: encontrar un punto en común durante el tap

El botón **¿Qué tenemos en común?** compara los temas que ambas personas eligieron escribir en sus perfiles. Si compartieron usuarios de GitHub, consulta hasta tres repositorios públicos recientes por persona y muestra enlaces a esos repos. Gemini propone dos preguntas para conversar en persona, basándose solo en ese contexto; si no está disponible, hay preguntas locales. La app diferencia una coincidencia exacta de un posible puente entre intereses distintos. Una persona sin perfil puede usar una señal rápida sin guardar datos.

La comparación usa **los dos primeros intereses de cada persona**. Cuando la dueña abre su propio perfil, se le solicita la señal de quien tiene enfrente para evitar compararse consigo misma. Ambas personas pueden abrir búsquedas públicas en Google, verificar un titular y su fuente para cada una y pulsar **Crear preguntas con estas pistas**. Estos resultados no se importan automáticamente; Gemini solo recibe las pistas que ambas eligieron. Si devuelve preguntas genéricas sin mencionar las pistas, la app muestra preguntas concretas de respaldo.

Los perfiles también tienen **Puedo compartir** y **Me gustaría aprender**. Esas intenciones aparecen durante el encuentro y pueden orientar las preguntas. Después de conversar, una persona puede proponer un siguiente paso concreto; la otra lo ve en la solicitud y decide si confirma. La nota **Lo que escuché** admite texto escrito o una grabación de hasta 20 segundos: únicamente al pulsar **Transcribir con Gemini** se envía el audio a AI Logic; la transcripción se revisa y edita antes de crear un mensaje. Si la cuota se agota, se puede escribir la nota y usar el mensaje sencillo.

Cuando dos personas tienen perfiles publicados y la visitante ha iniciado sesión con Google, puede proponer guardar el encuentro. La otra persona lo confirma desde **Mi constelación**; solo entonces aparece una línea en el grafo privado de ambas. Las solicitudes y el grafo solo son legibles por sus participantes mediante reglas de Firestore. No se publican mapas con nombres ni se generan vínculos automáticamente al abrir una página. El evento está identificado como `devfest-2026` en el prototipo; una versión para múltiples comunidades necesitaría configurarlo.

GitHub se agregó como canal público del perfil. **LinkedIn e Instagram no se importan automáticamente**: desde el encuentro hay búsquedas de Google acotadas al perfil público y una búsqueda de artículos; la persona comprueba si un resultado realmente pertenece a quien acaba de conocer. Gemini no recibe el contenido de esos resultados. El inicio de sesión básico de LinkedIn no da acceso general al historial laboral y publicaciones; la API de Instagram requiere cuenta profesional, permisos y revisión para muchos casos. No se hace scraping de redes. El grafo representa encuentros confirmados en la app, no seguidores externos. Tras la confirmación, cada persona puede abrir un recordatorio para el día siguiente en Google Calendar y decidir si lo guarda.

### Ejercicio para el taller: ¿qué pasa después del tap?

1. Por parejas, ambos publican dos o tres temas, algo que pueden compartir y algo que quieren aprender; GitHub es opcional.
2. Una persona abre el perfil de la otra y pulsa **¿Qué tenemos en común?**. Comprueban si la coincidencia procede de los temas escritos o de un repo público, y distinguen coincidencia de puente.
3. Eligen una pregunta sugerida, escuchan la respuesta y formulan una pregunta de seguimiento. Dictan o escriben un detalle que escucharon, revisan la transcripción y lo usan para editar el mensaje.
4. Una propone un siguiente paso concreto y el encuentro; la otra lee la propuesta y lo confirma desde **Mi constelación**. Explican por qué el grafo se construye con dos decisiones y qué ocurre si Gemini no responde o una API social no ofrece datos.
5. Abren un recordatorio opcional de Google Calendar y, al día siguiente, comprueban si pudieron retomar la conversación. Como extensión de código: añaden una pista pública con su fuente, una explicación verificable o un siguiente paso compartido. Comparan si produjo una segunda interacción, no solo un follow.

**Demo de respaldo:** si no hay dos cuentas publicadas, usa la señal rápida para mostrar coincidencias y preguntas; el grafo requiere dos perfiles y dos sesiones de Google. El botón de guardar se oculta en la portada de ejemplo. La consulta pública de GitHub puede quedar limitada por su cuota sin autenticación; los temas declarados y la pregunta local siguen disponibles.

## Experiencia interactiva y escena 3D

La interfaz empieza con una entrada animada y una escena Three.js real: dos manos volumétricas con textura de píxeles se acercan a un portal, una mariposa de alas curvas y nervaduras aletea encima, y un disco de acreción luminoso gira entre partículas y señales. El cursor mueve la cámara; tocar el gráfico activa un pulso. Al tocar **Conectemos**, el visitante recorre tres escenas breves: su nombre, dónde se conocieron y qué quiere recordar. Una transición visual acompaña cada pregunta. Después, Gemini (o el mensaje sencillo) abre un borrador editable y los canales públicos del perfil. Crear o editar el perfil usa un recorrido corto de identidad y canales.

La escena Three.js se carga solo cuando se abre el perfil, limita la resolución y los cuadros por segundo en móvil, y se pausa al salir de la escena o pestaña. Con movimiento reducido o sin WebGL se muestra una ilustración estática. Las transiciones no cargan ni envían datos por sí mismas; Firebase y los enlaces conservan su comportamiento anterior. Para probar el recorrido sin credenciales, usa `npm run dev` sin `.env`: verás un perfil de ejemplo y podrás generar el mensaje sencillo. Para probar el perfil publicado en el proyecto real, copia `.env.example` a `.env` antes de compilar; `.env` no se empaqueta en este ZIP.

Para actualizar Hosting en el proyecto existente después de aplicar las reglas para conexiones, desde esta carpeta:

```bash
cp .env.example .env
npm ci
npm run build
firebase deploy --only firestore:rules,hosting --project devfest-nfc-jeaneth-2026-1207
```

Comprueba después la URL `https://devfest-nfc-jeaneth-2026-1207.web.app/` en un teléfono. Cuando publiques tu perfil, prueba también la URL `?p=tu-slug` en otro dispositivo. Este despliegue publica reglas que permiten propuestas y confirmaciones privadas sin cambiar documentos existentes.

Webapp móvil para un wearable NFC: el tag solo guarda una URL `https://devfest-nfc-jeaneth-2026-1207.web.app/?p=tu-slug`. Firebase Hosting sirve la página, Firestore guarda perfiles públicos y Firebase AI Logic genera **un borrador editable** con Gemini. Las personas deciden el canal y envían el mensaje.

**Proyecto Firebase dedicado:** `devfest-nfc-jeaneth-2026-1207` (Spark, sin facturación). [Abrir la webapp publicada](https://devfest-nfc-jeaneth-2026-1207.web.app/). Hosting, Firestore, reglas, inicio de sesión con Google, App Check y AI Logic están configurados. El recorrido interactivo y la generación con Gemini se comprobaron desde la URL pública el 9 de diciembre. La portada contiene un perfil de ejemplo hasta que alguien publique el suyo.

## Abrir el proyecto (importante)

Este ZIP contiene **código fuente de Vite**. Abrir `index.html` con doble clic (`file://`) no ejecuta la app: necesita el servidor de desarrollo o publicarse en Firebase Hosting. Descomprime la carpeta, abre una terminal dentro de `devfest-nfc-webapp` y ejecuta:

```bash
npm ci
npm run dev
```

Abre la URL local que imprima Vite (normalmente `http://localhost:5173/`). Este ZIP incluye `.env.example` con la configuración pública del proyecto, pero **no incluye `.env`**. Copia el archivo con `cp .env.example .env` para conectar Firebase. Para probar Gemini en localhost con App Check enforced, registra un *debug token* según la guía indicada abajo. Sin `.env`, puedes editar un perfil de **vista previa local** y probar enlaces y **Usar mensaje sencillo**; esa vista no sirve como URL pública para el NFC. `npm run build` genera `dist/` para Hosting.

## Qué sí hace el prototipo

- Editar perfil tras entrar con Google; publicar una URL estable por slug.
- Recoger nombre, lugar, recuerdo escuchado y siguiente paso; opcionalmente tomar foto y grabar hasta 20 s de audio en el dispositivo. La transcripción con Gemini se solicita mediante un botón separado.
- Redactar seguimiento con Gemini o un texto determinista si se agota la cuota.
- Abrir WhatsApp con texto precargado, email con asunto/cuerpo, o los perfiles de Instagram, LinkedIn y X para pegar el texto.
- Mostrar desde el primer momento los canales configurados. La dueña del NFC puede editar un saludo rápido de WhatsApp con `{nombre}` y `{lugar}`; quien escanea abre el chat y decide si envía. Si rellena el formulario, el mensaje personalizado está escrito **de quien escanea para la dueña del NFC**.
- Abrir la hoja nativa de compartir para foto/audio **si el navegador y la app de destino lo admiten**. El visitante confirma el envío.

No se sube, guarda ni envía automáticamente información de visitantes. Los archivos no se adjuntan automáticamente a `wa.me`, `mailto:` o redes sociales. Esto evita prometer capacidades que esas rutas no ofrecen y permite montar la demo en Spark.

## Publicar tu perfil en el proyecto existente

1. Entra a [la webapp](https://devfest-nfc-jeaneth-2026-1207.web.app/) y elige **Crear mi perfil → Entrar con Google**.
2. Escribe un slug (por ejemplo, `jeaneth-devfest`), tu presentación y los canales que quieras hacer públicos. El número de WhatsApp lleva código de país y solo dígitos. Puedes dejar cualquier canal vacío.
3. Pulsa **Publicar perfil**. En **Hazlo tuyo** aparece la URL completa: en Chrome para Android compatible puedes pulsar **Grabar mi NFC desde esta web**, conceder permiso y acercar una etiqueta NDEF escribible. Esto reemplaza lo que hubiera grabado. También puedes copiar el enlace para programarlo con otra herramienta. Safari en iPhone no permite escribir etiquetas desde la web; una vez programada la URL, un iPhone compatible puede leerla y abrir el perfil sin instalar la webapp. Prueba la etiqueta con otro teléfono.

El proyecto está bajo `cyberdystopy@gmail.com`. Antes de invitar a participantes a publicar perfiles, decide si usarán este mismo proyecto y sus cuotas compartidas.

## Crear una copia en otro proyecto Firebase (opcional)

1. Crea un proyecto [Firebase](https://console.firebase.google.com/) en **Spark** y registra una app Web.
2. Activa **Authentication → Google**, **Cloud Firestore** (modo producción) y **Hosting**.
3. En **AI Services → AI Logic**, elige **Gemini Developer API**. Registra tu web en **App Check** con reCAPTCHA Enterprise y copia la *site key*. AI Logic exige App Check. Revisa el modelo y la cuota vigentes en tu consola.
4. Copia `.env.example` a `.env` y pega la configuración pública de Firebase y la site key. No pegues claves de Gemini en el cliente. En Authentication → Settings → Authorized domains añade `TU-PROYECTO.web.app` si hace falta.
5. Instala y ejecuta:

   ```bash
   npm install
   npm run dev
   ```

6. Para desarrollo local con App Check enforced, registra un *debug token* en Firebase Console según [la guía oficial](https://firebase.google.com/docs/ai-logic/get-started?platform=web). No publiques el token. Para probar sin esto usa **Usar mensaje sencillo**.
7. Instala Firebase CLI, inicia sesión y despliega (sustituye el ID):

   ```bash
   npm install -g firebase-tools
   firebase login
   firebase use --add
   firebase deploy --only firestore:rules,hosting
   ```

8. En la web publicada, inicia sesión con Google, escribe un slug y completa tus canales. Copia la URL resultante a los tags NFC. Para comprobarla, abre el enlace en otro teléfono en ventana privada.

## Guion de taller de 40 minutos

| Tiempo | Actividad | Resultado |
|---|---|---|
| 0–4 | Demo: toque NFC → temas en común → charla → mensaje posterior | Se ve el objetivo de continuar una conversación. |
| 4–9 | Arquitectura: Hosting, Firestore con reglas, Auth, App Check, AI Logic | Saben qué pieza hace qué. |
| 9–18 | Abren la plantilla publicada, crean perfil, eligen slug y canales | URL propia lista para el NFC. |
| 18–26 | En parejas: comparan temas y GitHub, abren una búsqueda pública si quieren y platican dos minutos | Punto de partida verificado y un detalle para recordar. |
| 26–33 | Proponen y confirman el encuentro; generan y editan mensaje para WhatsApp/email | Grafo privado y contacto deliberado. |
| 33–38 | Abren recordatorio opcional en Google Calendar y comparan pregunta de Gemini con fallback | Un siguiente paso concreto. |
| 38–40 | Forks, PRs y experimento: ¿retomaron la charla al día siguiente? | Cierre y contribución al proyecto. |

**Para 40 min:** prepara Firebase, reglas, despliegue y App Check antes; no hagas que 25 personas configuren proyectos desde cero. Si quieres que todos creen perfil en **el mismo proyecto**, habilita Google sign-in y prueba previamente el límite de nuevas cuentas y cuotas de Gemini con un grupo pequeño. Lleva 2–3 perfiles de respaldo y una grabación de 30 s de la demo.

## Condiciones para anunciar a participantes

- Traer teléfono con navegador y cuenta Google; audífonos no necesarios.
- Conexión a Internet. El NFC es opcional para probar el enlace.
- Foto/audio solo con permiso de la otra persona. La foto no se manda a Gemini; el audio se manda únicamente si se pulsa **Transcribir con Gemini**. Revisa la transcripción antes de generar el mensaje.

## Limitaciones y evolución

- La app usa un solo proyecto Firebase de la ponente: cada visitante que edita perfil consume sus cuotas. La cuota Gemini se comparte por proyecto; si se agota, el texto sencillo sigue funcionando.
- Una URL compartida de perfil es pública. No pongas teléfono/email si no quieres mostrarlos. Firestore valida la propiedad por UID; si ya existe un slug de otra persona, hay que escoger otro.
- El editor usa `signInWithPopup`; en algunos navegadores móviles puede requerir alternativa por redirección. Prueba en los teléfonos que usarás en sala.
- Si el objetivo cambia a **recibir y conservar** foto/audio en una bandeja propia, hace falta añadir Storage y diseño de consentimiento, acceso y borrado; Cloud Storage for Firebase requiere Blaze. Para notificaciones automáticas por WhatsApp hacen falta sus APIs y permisos, con posibles costos. Son una fase posterior, no parte de esta demo Spark.

## Archivos

- `src/main.js`: perfil, encuentro, Gemini y compartir.
- `src/style.css`: interfaz adaptable y escenas visuales.
- `src/motion.js`: carga de la escena 3D, interacción y pausa según visibilidad.
- `src/cosmic-scene.js`: geometría, shaders y animaciones Three.js de la escena 3D.
- El prólogo, las transiciones entre preguntas y el epílogo comparten el mismo mundo 3D: la mariposa lleva el mensaje y las manos se acercan al cerrarse el encuentro. El botón para saltar la introducción y la preferencia de movimiento reducido evitan bloquear el recorrido.
- `src/assets/holograma.webp`: ilustración de respaldo para navegadores sin WebGL o con movimiento reducido.
- `firestore.rules`: lectura pública y edición solo por propietario autenticado.
- `firebase.json`: Hosting SPA y reglas.
