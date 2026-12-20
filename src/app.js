// Portada: filtros por categoría y buscador híbrido.
//
// 1. Búsqueda por palabras: instantánea, ignora tildes y mayúsculas.
// 2. Búsqueda semántica: al empezar a buscar se carga en segundo plano un
//    modelo pequeño (se descarga una vez y queda en caché del navegador) que
//    entiende el significado: «algo con cerveza» encuentra las costillas.
//    Mientras carga, o si falla, se sigue usando la búsqueda por palabras.

const $ = (s) => document.querySelector(s);
const input = $("#q");
const estado = $("#estado");
const rejilla = $("#rejilla");
const vacio = $("#vacio");
const tarjetas = [...rejilla.querySelectorAll(".tarjeta")];
const ordenOriginal = tarjetas.map((t) => t.dataset.slug);
const chips = [...document.querySelectorAll(".chip")];

// Ajustes de relevancia de la búsqueda semántica (similitud coseno con e5).
const UMBRAL_SEMANTICO = 0.79; // por debajo, solo se muestra si coincide alguna palabra
const MARGEN_SOBRE_MEJOR = 0.02; // también se muestran las que estén muy cerca de la mejor

const VACIAS = new Set(
  "a al algo alguna algun con de del el en es la las lo los me mi para por que se sin su un una unas unos y o hacer receta recetas plato platos".split(" ")
);

const normalizar = (s) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const palabras = (s) => normalizar(s).split(/[^a-z0-9ñ]+/).filter(Boolean);

let indice = [];
let categoria = "";
let buscarSemantico = null; // función async (consulta) => Map(slug → similitud)
let cargandoSemantico = null;
let ultimaConsulta = 0;

// ------------------------------------------------------- búsqueda por palabras

function prepararIndice(recetas) {
  return recetas.map((r) => ({
    slug: r.slug,
    campos: [
      [palabras(r.titulo), 6],
      [palabras(r.etiquetas.join(" ")), 4],
      [palabras(r.categoria), 3],
      [palabras(r.descripcion), 2],
      [palabras(r.texto), 1],
    ],
  }));
}

function puntuarPalabras(consulta) {
  const terminos = palabras(consulta).filter((t) => !VACIAS.has(t) && t.length > 1);
  const puntos = new Map();
  if (!terminos.length) return puntos;
  for (const r of indice) {
    let total = 0;
    let encontrados = 0;
    for (const t of terminos) {
      let mejor = 0;
      for (const [lista, peso] of r.campos) {
        if (lista.some((p) => p === t || p.startsWith(t) || (t.length >= 4 && p.includes(t)))) {
          mejor = Math.max(mejor, peso);
        }
      }
      if (mejor) encontrados++;
      total += mejor;
    }
    // Premia que aparezcan todos los términos.
    if (total) puntos.set(r.slug, total * (encontrados / terminos.length));
  }
  return puntos;
}

// ------------------------------------------------------------ pintar resultados

function mostrar(ordenSlugs) {
  const visibles = new Set(ordenSlugs);
  const porSlug = new Map(tarjetas.map((t) => [t.dataset.slug, t]));
  let n = 0;
  for (const slug of [...ordenSlugs, ...ordenOriginal.filter((s) => !visibles.has(s))]) {
    const t = porSlug.get(slug);
    const ok = visibles.has(slug) && (!categoria || t.dataset.categoria === categoria);
    t.hidden = !ok;
    if (ok) n++;
    rejilla.appendChild(t);
  }
  vacio.hidden = n > 0;
}

async function buscar() {
  const consulta = input.value.trim();
  const id = ++ultimaConsulta;
  actualizarURL(consulta);

  if (!consulta) {
    mostrar(ordenOriginal);
    pintarEstado();
    return;
  }

  const kw = puntuarPalabras(consulta);
  const ordenKw = [...kw].sort((a, b) => b[1] - a[1]).map(([s]) => s);
  mostrar(ordenKw);
  pintarEstado();

  if (!buscarSemantico) return;
  try {
    const sem = await buscarSemantico(consulta);
    if (id !== ultimaConsulta) return; // ya hay otra búsqueda en marcha
    const mejor = Math.max(...sem.values());
    const corte = Math.max(UMBRAL_SEMANTICO, mejor - MARGEN_SOBRE_MEJOR);
    const ranking = [...sem]
      .map(([slug, s]) => [slug, s + 0.01 * Math.min(kw.get(slug) || 0, 6), s])
      .filter(([slug, , s]) => s >= corte || kw.has(slug))
      .sort((a, b) => b[1] - a[1])
      .map(([slug]) => slug);
    mostrar(ranking);
  } catch (err) {
    console.warn("Búsqueda semántica no disponible:", err);
  }
}

function pintarEstado(texto) {
  if (texto !== undefined) estado.textContent = texto;
  else if (buscarSemantico) estado.textContent = "✨ Búsqueda inteligente activada: escribe con tus palabras.";
  else if (!cargandoSemantico) estado.textContent = "";
}

// ---------------------------------------------------------- búsqueda semántica

function activarSemantico() {
  if (cargandoSemantico) return;
  pintarEstado("Preparando la búsqueda inteligente…");
  cargandoSemantico = import("./semantica.js")
    .then(({ crearBuscadorSemantico }) =>
      crearBuscadorSemantico({
        url: new URL("../embeddings.json", import.meta.url),
        alProgresar: (p) => pintarEstado(`Preparando la búsqueda inteligente… ${p} %`),
      })
    )
    .then((fn) => {
      buscarSemantico = fn;
      pintarEstado();
      if (input.value.trim()) buscar();
enfocarSiHaceFalta();
    })
    .catch((err) => {
      console.warn("No se pudo cargar la búsqueda semántica:", err);
      pintarEstado("");
    });
}

// -------------------------------------------------------------------- eventos

function actualizarURL(consulta) {
  const url = new URL(location.href);
  if (consulta) url.searchParams.set("q", consulta);
  else url.searchParams.delete("q");
  if (categoria) url.searchParams.set("cat", categoria);
  else url.searchParams.delete("cat");
  history.replaceState(null, "", url);
}

function elegirCategoria(slug) {
  categoria = slug;
  for (const c of chips) c.classList.toggle("activo", c.dataset.categoria === slug);
  buscar();
enfocarSiHaceFalta();
}

let espera;
input.addEventListener("input", () => {
  activarSemantico();
  clearTimeout(espera);
  espera = setTimeout(buscar, 120);
});
input.addEventListener("focus", activarSemantico, { once: true });
for (const c of chips) c.addEventListener("click", () => elegirCategoria(c.dataset.categoria));
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && document.activeElement !== input) {
    e.preventDefault();
    input.focus();
  } else if (e.key === "Escape" && document.activeElement === input) {
    input.value = "";
    buscar();
enfocarSiHaceFalta();
  }
});

// El botón «Buscar» de la barra lleva a #buscar: ahí enfocamos el buscador.
function enfocarSiHaceFalta() {
  if (location.hash === "#buscar") {
    window.scrollTo({ top: 0, behavior: "smooth" });
    input.focus({ preventScroll: true });
  }
}
addEventListener("hashchange", enfocarSiHaceFalta);
document.querySelector(".nav-cta")?.addEventListener("click", (e) => {
  e.preventDefault();
  history.replaceState(null, "", "#buscar");
  enfocarSiHaceFalta();
});

// --------------------------------------------------------------------- inicio

const res = await fetch(new URL("../search-index.json", import.meta.url));
indice = prepararIndice((await res.json()).recetas);

const params = new URLSearchParams(location.search);
if (params.get("cat")) categoria = params.get("cat");
for (const c of chips) c.classList.toggle("activo", c.dataset.categoria === categoria);
if (params.get("q")) {
  input.value = params.get("q");
  activarSemantico();
}
buscar();
enfocarSiHaceFalta();
