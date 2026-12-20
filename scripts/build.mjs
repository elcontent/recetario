// Genera la web estática del recetario en dist/.
//
//   recetas/<categoria>/<slug>.md  ->  dist/recetas/<slug>/index.html
//
// Además crea el índice de búsqueda (dist/search-index.json) y, si hay
// conexión con Hugging Face, los embeddings para la búsqueda semántica
// (dist/embeddings.json). En CI se exige que los embeddings se generen
// (REQUIRE_EMBEDDINGS=1); en local, si no hay red, la web funciona igual
// con la búsqueda por palabras.

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import matter from "gray-matter";
import { marked } from "marked";
import { MODELO, embedPasajes } from "./embeddings.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RECETAS = path.join(ROOT, "recetas");
const SRC = path.join(ROOT, "src");
const PUBLIC = path.join(ROOT, "public");
const DIST = path.join(ROOT, "dist");

const SITIO = {
  titulo: "Recetas de Jordi y Yil",
  lema: "Lo que cocinamos en casa, para no olvidarlo nunca.",
  url: "https://recetario.elcontent.es",
};

// Icono por categoría. Una categoría nueva sin icono usa el genérico.
const ICONOS = {
  "Carnes": "🥩",
  "Pescados y mariscos": "🐟",
  "Masas y panes": "🍕",
  "Pasta y arroces": "🍝",
  "Verduras y ensaladas": "🥗",
  "Sopas y cremas": "🍲",
  "Postres": "🍰",
  "Salsas": "🫙",
  "Desayunos": "🥐",
  "Bebidas": "🍸",
};
const ICONO_POR_DEFECTO = "🍽️";

// Categorías para la barra de navegación (se rellena en main).
let categoriasNav = [];

const CAMPOS_OBLIGATORIOS = ["titulo", "descripcion", "categoria"];

// ---------------------------------------------------------------- utilidades

const escapar = (s = "") =>
  String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const slugify = (s) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const textoPlano = (md) =>
  md
    .replace(/^\|?\s*-{3,}.*$/gm, "") // separadores de tabla
    .replace(/[|*_>#`]/g, " ")
    .replace(/\[(.*?)\]\(.*?\)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();

async function* recorrer(dir) {
  for (const entrada of await fs.readdir(dir, { withFileTypes: true })) {
    const ruta = path.join(dir, entrada.name);
    if (entrada.isDirectory()) yield* recorrer(ruta);
    else if (entrada.name.endsWith(".md")) yield ruta;
  }
}

// Divide el cuerpo por secciones de nivel 2 para que la búsqueda
// semántica pueda encontrar una receta por cualquiera de sus partes.
function trozos(receta) {
  const cabecera = [
    receta.titulo,
    receta.descripcion,
    receta.categoria,
    receta.etiquetas.join(", "),
  ].join(". ");
  const secciones = receta.cuerpo.split(/^## /m).map((s, i) => {
    if (i === 0) return s;
    const [titulo, ...resto] = s.split("\n");
    return `${titulo}: ${resto.join("\n")}`;
  });
  const lista = [cabecera];
  for (const s of secciones) {
    const plano = textoPlano(s);
    if (plano.length < 20) continue;
    // Trozos de ~900 caracteres como máximo para no superar el límite del modelo.
    for (let i = 0; i < plano.length; i += 900) {
      lista.push(`${receta.titulo}. ${plano.slice(i, i + 900)}`);
    }
  }
  return lista;
}

// ------------------------------------------------------------------ recetas

async function leerRecetas() {
  const recetas = [];
  const slugs = new Set();
  for await (const archivo of recorrer(RECETAS)) {
    const { data, content } = matter(await fs.readFile(archivo, "utf8"));
    const relativo = path.relative(ROOT, archivo);
    for (const campo of CAMPOS_OBLIGATORIOS) {
      if (!data[campo]) throw new Error(`${relativo}: falta el campo "${campo}" en la cabecera`);
    }
    const slug = data.slug || path.basename(archivo, ".md");
    if (slugs.has(slug)) throw new Error(`${relativo}: el slug "${slug}" está repetido`);
    slugs.add(slug);
    if (data.imagen) {
      await fs.access(path.join(PUBLIC, "imagenes", data.imagen)).catch(() => {
        throw new Error(`${relativo}: no existe la imagen public/imagenes/${data.imagen}`);
      });
    }
    const fecha = data.fecha instanceof Date ? data.fecha.toISOString().slice(0, 10) : String(data.fecha || "");
    recetas.push({
      slug,
      archivo: relativo,
      titulo: data.titulo,
      descripcion: data.descripcion,
      categoria: data.categoria,
      categoriaSlug: slugify(data.categoria),
      icono: data.icono || ICONOS[data.categoria] || ICONO_POR_DEFECTO,
      imagen: data.imagen || "",
      etiquetas: data.etiquetas || [],
      raciones: data.raciones || "",
      tiempo: data.tiempo || "",
      dificultad: data.dificultad || "",
      fecha,
      cuerpo: content.trim(),
    });
  }
  recetas.sort((a, b) => b.fecha.localeCompare(a.fecha) || a.titulo.localeCompare(b.titulo, "es"));
  return recetas;
}

// ---------------------------------------------------------------- plantillas

function layout({ titulo, descripcion, raiz, cuerpo, scripts = "", claseBody = "", canonico, imagen }) {
  return `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapar(titulo)}</title>
<meta name="description" content="${escapar(descripcion)}">
<meta property="og:title" content="${escapar(titulo)}">
<meta property="og:description" content="${escapar(descripcion)}">
<meta property="og:type" content="website">
<meta property="og:url" content="${escapar(canonico)}">
<link rel="canonical" href="${escapar(canonico)}">
${imagen ? `<meta property="og:image" content="${escapar(`${SITIO.url}/imagenes/${imagen}`)}">\n` : ""}
<meta name="theme-color" content="#8f3416">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="${raiz}favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${raiz}assets/styles.css">
<!-- Vercel Web Analytics (sin cookies). Solo funciona desplegado en Vercel. -->
<script>window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };</script>
<script defer src="/_vercel/insights/script.js"></script>
</head>
<body class="${claseBody}">
<div class="fondo" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
<div class="difuminado-superior" aria-hidden="true"></div>
<header id="cabecera" class="cabecera">
  <div class="nav-shell">
    <a class="marca" href="${raiz}" aria-label="Recetas de Jordi y Yil, inicio"><span class="marca-logo" aria-hidden="true">J&amp;Y</span><span class="marca-texto">Recetas de <strong>Jordi y Yil</strong></span></a>
    <nav class="nav-central" aria-label="Categorías">
      ${categoriasNav.map((c) => `<a class="nav-link" href="${raiz}?cat=${c.slug}#recetas">${escapar(c.nombre)}</a>`).join("\n      ")}
    </nav>
    <a class="nav-cta" href="${raiz}#buscar">Buscar <svg aria-hidden="true" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg></a>
  </div>
</header>
${cuerpo}
<footer class="pie">
  <p>Hecho con cariño en nuestra cocina · <a href="${raiz}">${escapar(SITIO.titulo)}</a></p>
</footer>
<script src="${raiz}assets/cabecera.js" defer></script>
${scripts}
</body>
</html>
`;
}

function paginaInicio(recetas, categorias) {
  const chips = categorias
    .map(
      (c) =>
        `<button class="chip" type="button" data-categoria="${c.slug}">${c.icono} ${escapar(c.nombre)} <span class="chip-n">${c.total}</span></button>`
    )
    .join("\n        ");
  // Las tarjetas se renderizan en el servidor para que la página funcione
  // sin JavaScript; el script solo las filtra y reordena.
  const tarjetas = recetas.map(tarjeta).join("\n");
  return layout({
    titulo: SITIO.titulo,
    descripcion: SITIO.lema,
    raiz: "",
    canonico: `${SITIO.url}/`,
    claseBody: "inicio",
    cuerpo: `
<section class="hero" data-hero>
  <div class="hero-inner">
    <p class="hero-kicker">Recetario de casa</p>
    <h1>Recetas de <span class="nombre">Jordi</span> <span class="junto"><span class="y">y</span> <span class="nombre">Yil</span></span></h1>
    <p class="hero-lema">${escapar(SITIO.lema)}</p>
    <form class="buscador" id="buscar" role="search" onsubmit="return false">
      <label for="q" class="sr-only">Buscar recetas</label>
      <svg class="buscador-icono" aria-hidden="true" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input id="q" type="search" autocomplete="off" spellcheck="false"
        placeholder="Busca a tu manera: «algo con cerveza», «cena rápida»…">
      <kbd class="buscador-atajo" aria-hidden="true">/</kbd>
    </form>
    <p class="estado-busqueda" id="estado" aria-live="polite"></p>
  </div>
</section>
<main class="contenedor" id="recetas">
  <nav class="chips" aria-label="Categorías">
        <button class="chip activo" type="button" data-categoria="">Todas <span class="chip-n">${recetas.length}</span></button>
        ${chips}
  </nav>
  <section class="rejilla" id="rejilla" aria-live="polite">
${tarjetas}
  </section>
  <p class="vacio" id="vacio" hidden>No encontramos nada con eso. ¿Probamos con otras palabras?</p>
</main>`,
    scripts: `<script type="module" src="assets/app.js"></script>`,
  });
}

function tarjeta(r) {
  const meta = [r.tiempo && `⏱ ${escapar(r.tiempo)}`, r.raciones && `🍽 ${escapar(r.raciones)}`]
    .filter(Boolean)
    .map((m) => `<span>${m}</span>`)
    .join("");
  return `    <a class="tarjeta cat-${r.categoriaSlug}" href="recetas/${r.slug}/" data-slug="${r.slug}" data-categoria="${r.categoriaSlug}">
      <div class="tarjeta-portada${r.imagen ? " con-foto" : ""}">${r.imagen ? `<img src="imagenes/${escapar(r.imagen)}" alt="" loading="lazy" decoding="async">` : `<span class="tarjeta-icono" aria-hidden="true">${r.icono}</span>`}</div>
      <div class="tarjeta-cuerpo">
        <p class="tarjeta-cat">${escapar(r.categoria)}</p>
        <h2>${escapar(r.titulo)}</h2>
        <p class="tarjeta-desc">${escapar(r.descripcion)}</p>
        <p class="tarjeta-meta">${meta}</p>
      </div>
    </a>`;
}

function paginaReceta(r) {
  const raiz = "../../";
  const html = marked.parse(r.cuerpo, { gfm: true });
  const ficha = [
    ["Raciones", r.raciones],
    ["Tiempo", r.tiempo],
    ["Dificultad", r.dificultad],
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${escapar(v)}</dd></div>`)
    .join("");
  const etiquetas = r.etiquetas.map((e) => `<li>${escapar(e)}</li>`).join("");
  return layout({
    titulo: `${r.titulo} · ${SITIO.titulo}`,
    descripcion: r.descripcion,
    raiz,
    canonico: `${SITIO.url}/recetas/${r.slug}/`,
    imagen: r.imagen,
    claseBody: `receta-pagina cat-${r.categoriaSlug}`,
    cuerpo: `
<section class="hero hero-receta" data-hero>
  <div class="contenedor estrecho">
    <a class="volver" href="${raiz}">← Todas las recetas</a>
    <p class="receta-cat">${r.icono} ${escapar(r.categoria)}</p>
    <h1>${escapar(r.titulo)}</h1>
    <p class="receta-desc">${escapar(r.descripcion)}</p>
    ${ficha ? `<dl class="ficha">${ficha}</dl>` : ""}
    <div class="acciones">
      <button type="button" class="boton" id="modo-cocina" hidden>🔆 Modo cocina</button>
      <button type="button" class="boton secundario" onclick="window.print()">🖨 Imprimir</button>
    </div>
  </div>
</section>
<main class="contenedor estrecho">
  ${r.imagen ? `<figure class="receta-foto"><img src="${raiz}imagenes/${escapar(r.imagen)}" alt="${escapar(r.titulo)}"></figure>` : ""}
  <article class="receta receta-panel" data-slug="${r.slug}">
${html}
  </article>
  ${etiquetas ? `<ul class="etiquetas" aria-label="Etiquetas">${etiquetas}</ul>` : ""}
</main>`,
    scripts: `<script type="module" src="${raiz}assets/receta.js"></script>
<script type="application/ld+json">${JSON.stringify({
      "@context": "https://schema.org",
      "@type": "Recipe",
      name: r.titulo,
      description: r.descripcion,
      recipeCategory: r.categoria,
      image: r.imagen ? `${SITIO.url}/imagenes/${r.imagen}` : undefined,
      keywords: r.etiquetas.join(", "),
      recipeYield: r.raciones || undefined,
      author: { "@type": "Person", name: "Jordi" },
      datePublished: r.fecha || undefined,
    }).replace(/</g, "\\u003c")}</script>`,
  });
}

function pagina404() {
  return layout({
    titulo: `Página no encontrada · ${SITIO.titulo}`,
    descripcion: SITIO.lema,
    raiz: "/",
    canonico: `${SITIO.url}/`,
    claseBody: "receta-pagina",
    cuerpo: `
<main class="contenedor estrecho error404">
  <p class="receta-cat">🍳 Ups</p>
  <h1>Esta receta se nos ha quemado</h1>
  <p>La página que buscas no existe. <a href="/">Vuelve al recetario</a> y búscala desde allí.</p>
</main>`,
  });
}

// ---------------------------------------------------------------- principal

async function main() {
  const recetas = await leerRecetas();

  const porCategoria = new Map();
  for (const r of recetas) {
    const c = porCategoria.get(r.categoriaSlug) || { slug: r.categoriaSlug, nombre: r.categoria, icono: r.icono, total: 0 };
    c.total++;
    porCategoria.set(r.categoriaSlug, c);
  }
  const categorias = [...porCategoria.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
  categoriasNav = categorias;

  await fs.rm(DIST, { recursive: true, force: true });
  await fs.mkdir(path.join(DIST, "assets"), { recursive: true });
  await fs.cp(PUBLIC, DIST, { recursive: true });
  await fs.cp(SRC, path.join(DIST, "assets"), { recursive: true });

  await fs.writeFile(path.join(DIST, "index.html"), paginaInicio(recetas, categorias));
  await fs.writeFile(path.join(DIST, "404.html"), pagina404());
  for (const r of recetas) {
    const dir = path.join(DIST, "recetas", r.slug);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, "index.html"), paginaReceta(r));
  }

  // Índice para la búsqueda por palabras (en el navegador).
  const indice = {
    modelo: MODELO,
    recetas: recetas.map((r) => ({
      slug: r.slug,
      titulo: r.titulo,
      descripcion: r.descripcion,
      categoria: r.categoria,
      etiquetas: r.etiquetas,
      texto: textoPlano(r.cuerpo),
    })),
  };
  await fs.writeFile(path.join(DIST, "search-index.json"), JSON.stringify(indice));

  // Embeddings para la búsqueda semántica.
  const lista = recetas.flatMap((r) => trozos(r).map((texto) => ({ slug: r.slug, texto })));
  try {
    const vectores = await embedPasajes(lista.map((t) => t.texto));
    const embeddings = {
      modelo: MODELO,
      dimensiones: vectores[0]?.length || 0,
      trozos: lista.map((t, i) => ({ slug: t.slug, v: vectores[i].map((x) => Math.round(x * 1e4) / 1e4) })),
    };
    await fs.writeFile(path.join(DIST, "embeddings.json"), JSON.stringify(embeddings));
    console.log(`✓ Embeddings: ${lista.length} trozos con ${MODELO}`);
  } catch (err) {
    if (process.env.REQUIRE_EMBEDDINGS === "1") throw err;
    console.warn(`⚠ Sin embeddings (${err.message}). La web usará solo la búsqueda por palabras.`);
  }

  console.log(`✓ ${recetas.length} recetas en ${categorias.length} categorías → dist/`);
}

main().catch((err) => {
  console.error(`✗ ${err.message}`);
  process.exit(1);
});
