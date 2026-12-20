// Comprueba que la búsqueda semántica ordena bien las recetas.
// Uso: npm run build && npm run probar-busqueda [-- "otra consulta"]

import fs from "node:fs/promises";
import { embedConsultas } from "./embeddings.mjs";

const consultas = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ["algo con cerveza", "cena rápida", "masa italiana", "carne a la brasa", "plato de cerdo dulce", "pizza casera", "vino tinto"];

const { trozos } = JSON.parse(await fs.readFile(new URL("../dist/embeddings.json", import.meta.url)));
const vectores = await embedConsultas(consultas);

for (const [i, q] of consultas.entries()) {
  const mejor = new Map();
  for (const t of trozos) {
    let s = 0;
    for (let k = 0; k < t.v.length; k++) s += t.v[k] * vectores[i][k];
    mejor.set(t.slug, Math.max(mejor.get(t.slug) ?? -1, s));
  }
  const orden = [...mejor].sort((a, b) => b[1] - a[1]);
  console.log(`\n«${q}»`);
  for (const [slug, s] of orden) console.log(`  ${s.toFixed(3)}  ${slug}`);
}
