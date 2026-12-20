// Página de receta: ingredientes y pasos marcables, y modo cocina
// (mantiene la pantalla encendida mientras cocinas).

const articulo = document.querySelector(".receta");
const clave = `recetario:${articulo.dataset.slug}`;
const marcados = new Set(JSON.parse(localStorage.getItem(clave) || "[]"));

// Hace marcables los elementos de lista de las secciones de ingredientes y
// preparación, y las filas de las tablas de ingredientes.
const elementos = [...articulo.querySelectorAll("li, tbody tr")];
elementos.forEach((el, i) => {
  el.classList.add("marcable");
  el.tabIndex = 0;
  el.setAttribute("role", "checkbox");
  const id = String(i);
  const pintar = () => {
    el.classList.toggle("hecho", marcados.has(id));
    el.setAttribute("aria-checked", marcados.has(id));
  };
  const alternar = (e) => {
    if (e.target.closest("a")) return;
    marcados.has(id) ? marcados.delete(id) : marcados.add(id);
    localStorage.setItem(clave, JSON.stringify([...marcados]));
    pintar();
  };
  el.addEventListener("click", alternar);
  el.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      alternar(e);
    }
  });
  pintar();
});

// Modo cocina con la Screen Wake Lock API.
const boton = document.querySelector("#modo-cocina");
if ("wakeLock" in navigator) {
  let bloqueo = null;
  boton.hidden = false;
  const pintar = () => {
    boton.textContent = bloqueo ? "🔆 Modo cocina activado" : "🔆 Modo cocina";
    boton.classList.toggle("activo", !!bloqueo);
  };
  boton.addEventListener("click", async () => {
    if (bloqueo) {
      await bloqueo.release();
      bloqueo = null;
    } else {
      try {
        bloqueo = await navigator.wakeLock.request("screen");
        bloqueo.addEventListener("release", () => {
          bloqueo = null;
          pintar();
        });
      } catch (err) {
        console.warn("No se pudo mantener la pantalla encendida:", err);
      }
    }
    pintar();
  });
}
