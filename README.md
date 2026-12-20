# Recetas de Jordi y Yil

Nuestro recetario de casa: las recetas que cocinamos y las que se nos vayan
ocurriendo. Se publica automáticamente en **https://recetario.elcontent.es**.

## Cómo está montado

- Cada receta es un archivo Markdown en `recetas/<categoria>/<slug>.md`.
- `npm run build` genera una web estática en `dist/`: portada con todas las
  recetas, filtros por categoría, buscador y una página por receta.
- El **buscador** es híbrido:
  - por palabras, instantáneo, sin importar tildes ni mayúsculas;
  - **semántico**: al empezar a escribir, el navegador descarga una vez un
    modelo pequeño (`Xenova/multilingual-e5-small`) y busca por significado,
    así «algo con cerveza» o «cena rápida» encuentran la receta adecuada.
    Los embeddings de las recetas se calculan en la build.
- En la página de cada receta se pueden ir tachando ingredientes y pasos, hay
  modo cocina (la pantalla no se apaga) y versión para imprimir.

## Añadir una receta

1. Crea `recetas/<categoria>/<nombre-de-la-receta>.md` (el nombre del archivo
   será la URL).
2. Empieza con esta cabecera y debajo la receta en Markdown, sin el título
   (sale de `titulo`). Usa `##` para las secciones (Ingredientes,
   Preparación…) y `###` para los pasos o subapartados.

```markdown
---
titulo: Nombre de la receta
descripcion: Una o dos frases que la resuman (sale en la tarjeta).
categoria: Carnes            # Carnes, Masas y panes, Postres, Pescados y mariscos…
icono: 🍖                     # opcional; si no, el de la categoría
etiquetas: [cerdo, horno, cena]
raciones: 2 personas
tiempo: 45 min
dificultad: Fácil            # Fácil, Media o Difícil
fecha: 2026-12-20
---

## Ingredientes

- …

## Preparación

1. …
```

## Ver la web en local

```bash
npm install
npm run dev        # construye y sirve en http://localhost:4321
```

Sin conexión con Hugging Face la build sigue funcionando: solo falta la
búsqueda semántica y se usa la de palabras.

## Flujo de trabajo (Git flow)

- `main`: lo que está publicado. Cada merge a `main` despliega la web.
- `develop`: integración. Aquí entran las recetas y cambios nuevos.
- Ramas de trabajo (`feature/...`) desde `develop`.
- Siempre **merge commit** (`--no-ff`), nunca squash ni rebase.
- Para publicar: PR de `develop` a `main`.

## Despliegue

GitHub Actions (`.github/workflows/deploy.yml`) construye la web y la publica
en GitHub Pages en cada push a `main`. `ci.yml` comprueba la build (y la
búsqueda semántica) en `develop` y en las PR.

Configuración, una sola vez:

1. **Settings → Pages → Source: GitHub Actions**.
2. **Settings → Pages → Custom domain**: `recetario.elcontent.es`, y marcar
   *Enforce HTTPS* cuando el certificado esté listo.
3. En el DNS de `elcontent.es`, un registro
   `CNAME recetario → elcontent.github.io`.
