// Barra flotante: sobre la cabecera de color usa vidrio oscuro con texto
// blanco; en cuanto la cabecera queda por debajo de la barra, cambia a
// vidrio claro (atributo data-light), como en echarraices.es.

const barra = document.getElementById("cabecera");
const hero = document.querySelector("[data-hero]");

function actualizar() {
  const claro = !hero || hero.getBoundingClientRect().bottom <= barra.getBoundingClientRect().bottom;
  barra.toggleAttribute("data-light", claro);
}

addEventListener("scroll", actualizar, { passive: true });
addEventListener("resize", actualizar);
actualizar();
