// Barra flotante: sobre la cabecera de color usa vidrio oscuro con texto
// blanco; en cuanto la cabecera queda por debajo de la barra, cambia a
// vidrio claro (atributo data-light), como en echarraices.es. Además, al
// bajar se difumina la franja superior de la página, detrás de la barra.

const barra = document.getElementById("cabecera");
const hero = document.querySelector("[data-hero]");

function actualizar() {
  const claro = !hero || hero.getBoundingClientRect().bottom <= barra.getBoundingClientRect().bottom;
  barra.toggleAttribute("data-light", claro);
  // Al bajar, el contenido que pasa por detrás de la barra se difumina.
  document.documentElement.classList.toggle("con-scroll", scrollY > 4);
}

addEventListener("scroll", actualizar, { passive: true });
addEventListener("resize", actualizar);
actualizar();
