# Recetario: notas para Claude

- Web estática generada por `scripts/build.mjs` (sin framework). Recetas en
  `recetas/<categoria>/<slug>.md` con la cabecera descrita en el README.
- Al importar recetas que Jordi trae de ChatGPT (Markdown exportado con
  pandoc): quitar el `# título` (va a `titulo`), convertir `--` en `–`,
  quitar escapes `\>` y los `\` de final de línea, pasar tablas de pandoc a
  tablas GFM y añadir la cabecera completa con etiquetas útiles para buscar.
  No cambiar el contenido de la receta.
- Git flow: ramas desde `develop`, merge commit (`--no-ff`) a `develop`;
  a `main` solo mediante PR de `develop`. Merge a `main` = despliegue en
  Vercel (integración de Git, configuración en `vercel.json`); el resto de
  ramas y PR generan vistas previas.
- La búsqueda semántica usa el mismo modelo en la build
  (`scripts/embeddings.mjs`) y en el navegador (`src/semantica.js`): si se
  cambia, cambiarlo en los dos y revisar los umbrales de `src/app.js` con
  `npm run probar-busqueda`.
