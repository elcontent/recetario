// Búsqueda semántica en el navegador con Transformers.js.
// Usa el mismo modelo con el que la build calculó embeddings.json.

const TRANSFORMERS = "https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/+esm";

export async function crearBuscadorSemantico({ url, alProgresar = () => {} }) {
  const [embeddings, { pipeline }] = await Promise.all([
    fetch(url).then((r) => {
      if (!r.ok) throw new Error("Esta versión de la web no tiene embeddings");
      return r.json();
    }),
    import(TRANSFORMERS),
  ]);

  const extractor = await pipeline("feature-extraction", embeddings.modelo, {
    dtype: "q8",
    progress_callback: (e) => {
      if (e.status === "progress_total") alProgresar(Math.round(e.progress));
    },
  });

  const trozos = embeddings.trozos.map((t) => ({ slug: t.slug, v: Float32Array.from(t.v) }));

  return async (consulta) => {
    const salida = await extractor(`query: ${consulta}`, { pooling: "mean", normalize: true });
    const q = salida.data;
    const mejor = new Map();
    for (const t of trozos) {
      let s = 0;
      for (let i = 0; i < q.length; i++) s += q[i] * t.v[i];
      if (s > (mejor.get(t.slug) ?? -1)) mejor.set(t.slug, s);
    }
    return mejor;
  };
}
