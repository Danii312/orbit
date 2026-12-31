// ---- Novedades: qué cambia en cada versión, de la más nueva a la más antigua. ----
// En cada actualización se añade una entrada arriba. nuevo: funciones; mejor: mejoras; fix: errores corregidos.
const NEWS=[
  {v:'2.21',d:'2026-12-31',
   mejor:['La conexión con el banco queda marcada «En pruebas»: con algunos bancos todavía falla al enlazar. Orbitra funciona igual sin ella.','Al volver de tu banco, Orbitra comprueba sola si ya está enlazado y pasa al último paso.'],
   fix:['El botón «Ya está enlazado» podía parecer que no hacía nada. Ahora la respuesta sale justo debajo y te dice qué falta.']},
  {v:'2.20',d:'2026-12-31',
   nuevo:['Conectar el banco ya no pide rellenar el formulario de Enable Banking ni elegir un archivo: pegas el enlace que te llega al correo y Orbitra hace el resto.'],
   mejor:['Si lo prefieres, puedes seguir haciéndolo a mano, con la guía paso a paso.']},
  {v:'2.19',d:'2026-12-31',
   mejor:['Registrarte en Enable Banking va ahora paso a paso: una sola acción en cada pantalla, con un dibujo de lo que hay que pulsar.','En el ordenador se hace igual que en el móvil. Sustituye al botón «Rellenar con Orbitra», que fallaba.'],
   fix:['Al elegir el archivo .pem, el resultado sale justo debajo del botón. Antes podía quedar fuera de la vista.','Ya puedes volver a elegir el mismo archivo si algo falla.']},
  {v:'2.18',d:'2026-12-31',
   nuevo:['En el ordenador, un botón rellena por ti el formulario de Enable Banking al conectar tu banco.'],
   mejor:['En el móvil, registrarte en Enable Banking pide copiar un solo enlace, y se copia al abrir su web.','Si usas Google Drive, Orbitra te dice con qué correo registrarte.']},
  {v:'2.17',d:'2026-12-31',
   nuevo:['Conectar el banco ya no pide copiar ningún código: eliges tu banco, te registras en Enable Banking, eliges un archivo y das permiso.'],
   mejor:['Al terminar en tu banco vuelves directamente a Orbitra.','Si algo falla al conectar, Orbitra te dice qué falta y dónde.']},
  {v:'2.16',d:'2026-12-31',
   nuevo:['Campanita con todos tus avisos y las novedades de cada versión.','Conexión con tu banco, solo para leer: ves el saldo y dices de dónde sale cada movimiento nuevo.','Lista de bancos para elegir el tuyo.','Si usas Google Drive, tus otros dispositivos se conectan al banco sin hacer nada.','Avisos automáticos en Google Calendar dos días antes de cada pago con fecha.','Pantalla de bienvenida para conectar Drive, Calendar y el banco si quieres.'],
   mejor:['Tema claro más suave para la vista, sin blanco puro.','Inicio más limpio: todos los avisos están en la campanita, siempre a la vista en el móvil.','Ajustes ordenado en tres grupos.','Al borrar datos eliges qué, con confirmación y opción de deshacer.','Tutorial más corto, con 5 pantallas.'],
   fix:['Un archivo de copia manipulado ya no puede colar contenido en la app.','Ninguna otra web puede mostrar Orbitra dentro de la suya.']},
  {v:'2.15',d:'2026-12-31',
   nuevo:['Si un mes te falta dinero, puedes descontarlo de los extras del mes siguiente en vez de tus ahorros.'],
   mejor:['Cada apartado tiene su título con icono, para distinguirlos mejor.','Cada tipo de dinero tiene su color: amarillo para el día a día, violeta para extras y verde para ahorros.']},
  {v:'2.13',d:'2026-12-29',
   nuevo:['Puedes usar «Lo que me queda» del mes anterior hasta que empiece el nuevo.']}
];
