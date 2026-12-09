# Agente de continuidad · Cloud Run

Servicio opcional para preparar un seguimiento con una persona que ya publicó su perfil y abrió el perfil de otra. **Código listo; el servicio no está desplegado en el proyecto DevFest.** La app muestra el botón solo cuando se configura `VITE_AGENT_API_URL` y se vuelve a compilar/desplegar Hosting.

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

Para arrancar el servidor hace falta `npm install`, credenciales de aplicación con permiso de lectura a Firestore y `GEMINI_API_KEY`; no publiques esa clave ni la pongas en Vite.

## Despliegue entre dos proyectos (pendiente de credenciales)

- **Web, Google Auth, App Check y Firestore:** `devfest-nfc-jeaneth-2026-1207`.
- **Cloud Run y sus recursos de ejecución:** `gdp-event-vx6lce`, sujeto a comprobar acceso, facturación y condiciones de sus créditos. No cambies el proyecto de Firebase de la web.
- La cuenta que despliegue debe tener acceso a ambos proyectos. Crea `agent-runtime@gdp-event-vx6lce.iam.gserviceaccount.com` en el proyecto Cloud Run. Dale `roles/datastore.user` **en el proyecto Firebase** para leer los perfiles; el Admin SDK usa `FIREBASE_PROJECT_ID=devfest-nfc-jeaneth-2026-1207` para validar tokens y consultar ese Firestore. Verifica las políticas IAM de ambas organizaciones.
- El código actual llama a la **Gemini Developer API con una clave** guardada en Secret Manager. Esa llamada se factura conforme al proyecto propietario de la clave y las condiciones de la API, no automáticamente al proyecto donde corre Cloud Run. Para aplicar créditos a Gemini hay que verificar el tipo de promoción y, si corresponde, migrar a Gemini en Google Cloud con identidad de servicio. No supongas que esos créditos cubren el modelo.

Una vez autenticada la cuenta autorizada y verificado el proyecto, prepara una cuenta de servicio con permisos mínimos, el secreto `devfest-gemini-key` en Secret Manager de `gdp-event-vx6lce` y acceso `roles/secretmanager.secretAccessor` a ese secreto. Despliega en la región comprobada:

```bash
gcloud run deploy devfest-connection-agent \
  --project gdp-event-vx6lce \
  --source agent-service \
  --region us-central1 \
  --service-account agent-runtime@gdp-event-vx6lce.iam.gserviceaccount.com \
  --allow-unauthenticated \
  --min-instances 0 --max-instances 2 --cpu 1 --memory 512Mi \
  --set-env-vars ALLOWED_ORIGIN=https://devfest-nfc-jeaneth-2026-1207.web.app,FIREBASE_PROJECT_ID=devfest-nfc-jeaneth-2026-1207,REQUIRE_APPCHECK=true \
  --set-secrets GEMINI_API_KEY=devfest-gemini-key:latest
```

En el `.env` **de la web**, define `VITE_AGENT_API_URL` con la URL base de Cloud Run (sin `/api/agent/plan`). Compila y despliega Hosting. Prueba con dos perfiles de cuentas distintas y una nota inventada. Verifica rechazo de otra cuenta, rechazo sin App Check y fallback sin Gemini. No actives el botón antes de esta prueba.

Para un evento de 40–80 conversaciones y dos llamadas de ~1,500 tokens de entrada + 300 de salida por conversación, Cloud Run con escala a cero probablemente estará dentro de su nivel gratuito. Gemini 3.5 Flash-Lite en tier de pago cobra USD $0.30/M tokens de entrada y $2.50/M de salida a fecha de este documento: ~USD $0.10–$0.20 en ese ejemplo, sin contar otras funciones Gemini (preguntas, audio) ni uso adicional. Un job diario de Cloud Scheduler entra en los primeros tres jobs gratuitos de la cuenta de facturación, pero **este servicio todavía no implementa recordatorios automáticos**. Revisa tarifas, cuota y estado de facturación antes del taller.

Fuentes: [Cloud Run pricing](https://cloud.google.com/run/pricing), [Firebase AI Logic pricing](https://firebase.google.com/docs/ai-logic/pricing), [Gemini pricing](https://ai.google.dev/gemini-api/docs/pricing), [Cloud Scheduler pricing](https://cloud.google.com/scheduler/pricing).
