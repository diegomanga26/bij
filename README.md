# BIJ — Agenda de Multiservices BIJ

App web para iPhone: clientes, calendario (mes, semana, día), casas hechas y dificultad por colores.

- Abrir en Safari y **Compartir → Agregar a pantalla de inicio**.
- Datos en Supabase; solo entran las cuentas autorizadas (tabla `miembros`).
- `?demo` en la dirección abre el modo de prueba con clientes ficticios.
- Pruebas de la lógica: `node --test test/core.test.js`.
