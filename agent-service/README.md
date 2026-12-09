# Agente de continuidad · Cloud Run

Servicio para preparar un seguimiento con una persona que ya publicó su perfil y abrió el perfil de otra. Cloud Run está desplegado en `gdp-event-vx6lce` en `us-central1` como `devfest-connection-agent`. Su URL base es `https://devfest-connection-agent-434232547107.us-central1.run.app`. La app muestra el botón cuando se configura `VITE_AGENT_API_URL` y se vuelve a compilar/desplegar Hosting.

## Qué hace

1. Comprueba Firebase ID token y, al desplegar con `REQUIRE_APPCHECK=true`, también App Check. `FIREBASE_PROJECT_ID` apunta explícitamente al proyecto de la web, aunque Cloud Run esté en otro proyecto.
2. Lee en Firestore los dos perfiles públicos, verifica que el perfil propio pertenezca al usuario y que el otro sea de otra cuenta.
3. Compara dos intereses por persona. Solo si se marca la casilla expone a Gemini la función `lookup_public_repos`, limitada a los dos handles declarados; el modelo puede solicitarla y el servidor valida el nombre y argumentos antes de consultar GitHub. Máximo una ronda y dos llamadas a la herramienta; nunca rastrea LinkedIn o Instagram.
4. Pide a Gemini una pregunta, un siguiente paso y un borrador editable. Si falla, produce un plan local sin registrar la nota. Limita la generación a tres solicitudes por UID por minuto **por instancia**; para producción, usa un límite centralizado adicional.
5. La persona puede copiar el borrador o poner el paso en una propuesta que la otra persona debe confirmar. El servicio no envía mensajes ni crea una conexión por sí solo.

## Seguridad y límites

`ALLOWED_ORIGIN` restringe el navegador, pero **no sustituye** Firebase Auth. Cloud Run recibe peticiones públicas para permitir el bearer de Firebase en la propia app; `verifyIdToken` y la propiedad de Firestore son el verdadero control. El endpoint de salud es público. El código no escribe notas en Firestore ni guarda perfiles en logs; no hay tarea programada. El limitador en memoria no es una garantía global contra abuso. Establece cuotas y un tope de gasto para Gemini, además de `max-instances`.

## Prueba local de la lógica

```bash
cd agent-service
npm test
```

Para arrancar el servidor hace falta `npm install`, credenciales de aplicación con permiso de lectura a Firestore y a Gemini platform en `GOOGLE_CLOUD_PROJECT`. `GEMINI_API_KEY` queda como alternativa local si no se configura el proyecto Cloud; no publiques esa clave ni la pongas en Vite.

## Despliegue entre dos proyectos

- **Web, Google Auth, App Check y Firestore:** `devfest-nfc-jeaneth-2026-1207`.
- **Cloud Run y sus recursos de ejecución:** `gdp-event-vx6lce`; facturación habilitada. Verifica las condiciones de sus créditos promocionales. No cambies el proyecto de Firebase de la web.
- La cuenta de servicio `agent-runtime@gdp-event-vx6lce.iam.gserviceaccount.com` necesita `roles/datastore.viewer` **en el proyecto Firebase** para leer perfiles y `roles/aiplatform.user` en el proyecto Cloud Run para invocar Gemini. El Admin SDK usa `FIREBASE_PROJECT_ID=devfest-nfc-jeaneth-2026-1207` para validar tokens y consultar ese Firestore.
- El modelo se invoca por Gemini platform con la identidad del servicio, sin API key. Las llamadas se facturan al proyecto Cloud Run según su plan; verifica las condiciones específicas de los créditos promocionales. No se supone cobertura de créditos por el mero hecho de desplegar.

Despliega en la región comprobada:

```bash
gcloud run deploy devfest-connection-agent \
  --project gdp-event-vx6lce \
  --source agent-service \
  --region us-central1 \
  --service-account agent-runtime@gdp-event-vx6lce.iam.gserviceaccount.com \
  --allow-unauthenticated \
  --min-instances 0 --max-instances 2 --cpu 1 --memory 512Mi \
  --set-env-vars ALLOWED_ORIGIN=https://devfest-nfc-jeaneth-2026-1207.web.app,FIREBASE_PROJECT_ID=devfest-nfc-jeaneth-2026-1207,GOOGLE_CLOUD_PROJECT=gdp-event-vx6lce,REQUIRE_APPCHECK=true
```

En el `.env` **de la web**, define `VITE_AGENT_API_URL` con la URL base de Cloud Run (sin `/api/agent/plan`). Compila y despliega Hosting. Prueba con dos perfiles de cuentas distintas y una nota inventada. Se verificaron `/health` (200), una solicitud sin sesión (401) y una llamada directa al modelo en el proyecto (200). Aún falta la prueba de extremo a extremo con dos cuentas y App Check.

Para un evento de 40–80 conversaciones y dos llamadas de ~1,500 tokens de entrada + 300 de salida por conversación, Cloud Run con escala a cero probablemente estará dentro de su nivel gratuito. Gemini 3.5 Flash-Lite en tier de pago cobra USD $0.30/M tokens de entrada y $2.50/M de salida a fecha de este documento: ~USD $0.10–$0.20 en ese ejemplo, sin contar otras funciones Gemini (preguntas, audio) ni uso adicional. Un job diario de Cloud Scheduler entra en los primeros tres jobs gratuitos de la cuenta de facturación, pero **este servicio todavía no implementa recordatorios automáticos**. Revisa tarifas, cuota y estado de facturación antes del taller.

Fuentes: [Cloud Run pricing](https://cloud.google.com/run/pricing), [Gemini platform pricing](https://cloud.google.com/vertex-ai/generative-ai/pricing), [Cloud Scheduler pricing](https://cloud.google.com/scheduler/pricing).
