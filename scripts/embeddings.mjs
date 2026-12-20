// Modelo de embeddings compartido por la build y el navegador.
// multilingual-e5-small entiende bien el español y pesa poco (cuantizado).
// Este modelo espera los prefijos "passage: " (documentos) y "query: " (búsquedas).

export const MODELO = "Xenova/multilingual-e5-small";

let extractor;

async function cargar() {
  if (!extractor) {
    const { pipeline, env } = await import("@huggingface/transformers");
    env.cacheDir = new URL("../.cache/modelos/", import.meta.url).pathname;
    extractor = await pipeline("feature-extraction", MODELO, { dtype: "q8" });
  }
  return extractor;
}

async function embed(textos) {
  const ext = await cargar();
  const salida = [];
  for (let i = 0; i < textos.length; i += 16) {
    const lote = await ext(textos.slice(i, i + 16), { pooling: "mean", normalize: true });
    salida.push(...lote.tolist());
  }
  return salida;
}

export const embedPasajes = (textos) => embed(textos.map((t) => `passage: ${t}`));
export const embedConsultas = (textos) => embed(textos.map((t) => `query: ${t}`));
