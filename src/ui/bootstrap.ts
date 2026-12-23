// Bootstrap 5.3 (JS) do npm, no lugar do bootstrap.bundle.min.js copiado. Fica também em
// window.bootstrap, como no Farol: o núcleo (showToast) e as telas usam por ali.
import * as bootstrap from "bootstrap";

(window as unknown as { bootstrap: typeof bootstrap }).bootstrap = bootstrap;

export { bootstrap };
