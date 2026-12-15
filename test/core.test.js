import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as C from '../core.js';

const cli = (id, extra = {}) => ({ id, nombre: 'Marie Tremblay', telefono: '514 555 0101', direccion: '1 rue A', idioma: 'fr', canal: 'sms', dificultad: 'mediana', activo: true, ...extra });
const hor = (id, clienteId, desde, cadaSemanas = 1, extra = {}) => ({ id, clienteId, desde, cadaSemanas, hora: '09:00', hasta: null, flexible: false, ...extra });
const datos = (o = {}) => ({ clientes: [], horarios: [], estados: [], diasLibres: [], ...o });

test('fechas básicas y fines de mes / año / bisiesto', () => {
  assert.equal(C.sumarDias('2026-12-31', 1), '2027-01-01');
  assert.equal(C.sumarDias('2028-02-28', 1), '2028-02-29');
  assert.equal(C.sumarDias('2027-02-28', 1), '2027-03-01');
  assert.equal(C.diaSemana('2026-12-14'), 1); // lunes
  assert.equal(C.lunesDe('2026-12-20'), '2026-12-14'); // domingo → lunes anterior
  assert.equal(C.esFecha('2026-02-30'), false);
  assert.equal(C.primeraFechaDesde('2026-12-14', 4), '2026-12-17');
});

test('cada N semanas durante un año, cruzando cambios de horario (mar y nov 2027)', () => {
  for (const n of [1, 2, 3, 4]) {
    const h = hor('h', 'c', '2026-12-15', n); // martes
    const f = C.ocurrencias(h, '2026-12-15', '2027-12-31');
    assert.ok(f.every((x) => C.diaSemana(x) === 2), `todas en martes (n=${n})`);
    for (let i = 1; i < f.length; i++) assert.equal(C.diferenciaDias(f[i - 1], f[i]), 7 * n);
    assert.equal(f.length, Math.floor(C.diferenciaDias('2026-12-15', '2027-12-31') / (7 * n)) + 1);
  }
  assert.ok(C.ocurrencias(hor('h', 'c', '2027-03-02'), '2027-03-01', '2027-03-20').includes('2027-03-16')); // semana de cambio de hora
});

test('el rango empieza a mitad de ciclo y respeta hasta', () => {
  const h = hor('h', 'c', '2026-12-15', 2, { hasta: '2027-01-31' });
  assert.deepEqual(C.ocurrencias(h, '2027-01-01', '2027-03-01'), ['2027-01-12', '2027-01-26']);
  assert.deepEqual(C.ocurrencias(hor('u', 'c', '2026-12-18', 0), '2026-12-14', '2026-12-20'), ['2026-12-18']);
});

test('estados: hecha, cancelada y movida (fuera y dentro del rango)', () => {
  const d = datos({
    clientes: [cli('c1'), cli('c2', { dificultad: 'dificil' })],
    horarios: [hor('h1', 'c1', '2026-12-14'), hor('h2', 'c2', '2026-12-16')],
    estados: [
      { horarioId: 'h1', fechaOriginal: '2026-12-14', estado: 'hecha' },
      { horarioId: 'h2', fechaOriginal: '2026-12-16', estado: 'pendiente', nuevaFecha: '2026-12-22', nuevaHora: '13:00' },
      { horarioId: 'h1', fechaOriginal: '2026-12-21', estado: 'cancelada' },
    ],
  });
  const s1 = C.semana(d, '2026-12-14');
  assert.equal(s1.citas.length, 1, 'la del miércoles se movió a la semana siguiente');
  assert.equal(s1.citas[0].estado, 'hecha');
  assert.equal(s1.completa, true);
  const s2 = C.semana(d, '2026-12-21');
  const movida = s2.citas.find((c) => c.horarioId === 'h2' && c.movida);
  assert.equal(movida.fecha, '2026-12-22');
  assert.equal(movida.hora, '13:00');
  assert.equal(s2.citas.filter((c) => c.horarioId === 'h2').length, 2, 'la movida + la regular del 23');
  assert.equal(s2.citas.find((c) => c.fecha === '2026-12-21').estado, 'cancelada');
  assert.equal(s2.total, 2, 'las canceladas no cuentan');
  assert.equal(s2.dias.find((x) => x.fecha === '2026-12-22').puntos, 3);
});

test('cliente archivado desaparece de la agenda', () => {
  const d = datos({ clientes: [cli('c1', { activo: false })], horarios: [hor('h1', 'c1', '2026-12-14')] });
  assert.equal(C.semana(d, '2026-12-14').citas.length, 0);
});

test('el sábado solo aparece si tiene citas; el domingo nunca', () => {
  const d = datos({ clientes: [cli('c1')], horarios: [hor('h1', 'c1', '2026-12-14')] });
  assert.equal(C.semana(d, '2026-12-14').dias.length, 5);
  d.horarios.push(hor('u', 'c1', '2026-12-19', 0));
  const s = C.semana(d, '2026-12-14');
  assert.equal(s.dias.length, 6);
  assert.equal(s.dias.at(-1).fecha, '2026-12-19');
});

test('días libres marcan las citas sin cancelarlas', () => {
  const d = datos({ clientes: [cli('c1')], horarios: [hor('h1', 'c1', '2026-12-14')], diasLibres: [{ id: 'l', desde: '2026-12-21', hasta: '2026-12-25' }] });
  const c = C.semana(d, '2026-12-21').citas[0];
  assert.equal(c.enDiaLibre, true);
  assert.equal(c.estado, 'pendiente');
});

test('cambio de horario a partir de una fecha', () => {
  const h = hor('h1', 'c1', '2026-12-15'); // martes
  const { cerrado, nuevo } = C.cambiarHorario(h, '2027-01-04', 4, '10:00', 'h2');
  assert.equal(cerrado.hasta, '2027-01-03');
  assert.equal(nuevo.desde, '2027-01-07');
  const d = datos({ clientes: [cli('c1')], horarios: [cerrado, nuevo] });
  const fechas = C.citasEnRango(d, '2026-12-28', '2027-01-15').map((c) => c.fecha);
  assert.deepEqual(fechas, ['2026-12-29', '2027-01-07', '2027-01-14']);
});

test('choques: misma hora de llegada', () => {
  const dia = [{ id: 'a', fecha: '2026-12-14', hora: '09:00', estado: 'pendiente' }];
  assert.equal(C.choques(dia, '2026-12-14', '09:00').length, 1);
  assert.equal(C.choques(dia, '2026-12-14', '10:00').length, 0);
  assert.equal(C.choques(dia, '2026-12-14', '09:00', 'a').length, 0);
  dia[0].estado = 'cancelada';
  assert.equal(C.choques(dia, '2026-12-14', '09:00').length, 0);
});

test('teléfonos', () => {
  assert.equal(C.normalizarTelefono('(514) 555-0101'), '+15145550101');
  assert.equal(C.normalizarTelefono('1 514 555 0101'), '+15145550101');
  assert.equal(C.normalizarTelefono('+57 300 123 4567'), '+573001234567');
  assert.equal(C.normalizarTelefono('5550101'), null);
});

test('validar cliente', () => {
  assert.equal(C.validarCliente(cli('c')).errores.length, 0);
  const r = C.validarCliente({ nombre: '', telefono: 'x', direccion: '', idioma: 'de', canal: '', precio: '0' });
  assert.equal(r.errores.length, 6);
});

test('validar horario: fin de semana, pasado, duplicado, segundo horario', () => {
  const hoy = '2026-12-14';
  assert.ok(C.validarHorario(hor('n', 'c', '2026-12-19'), [], hoy).errores.length > 0, 'fijo en sábado');
  assert.deepEqual(C.validarHorario(hor('n', 'c', '2026-12-19', 0), [], hoy).avisos.length, 1, 'suelta en sábado avisa');
  assert.ok(C.validarHorario(hor('n', 'c', '2026-12-20', 0), [], hoy).errores.length > 0, 'domingo');
  assert.ok(C.validarHorario(hor('n', 'c', '2026-12-10'), [], hoy).errores.length > 0, 'pasado');
  const otro = hor('h1', 'c', '2026-12-15');
  assert.ok(C.validarHorario(hor('n', 'c', '2026-12-22'), [otro], hoy).errores.some((e) => e.includes('igual')), 'duplicado exacto');
  const r = C.validarHorario(hor('n', 'c', '2026-12-17'), [otro], hoy);
  assert.equal(r.errores.length, 0);
  assert.equal(r.avisos.length, 1, 'segundo horario pide confirmar');
  assert.equal(C.validarHorario(hor('n', 'c', '2026-12-16', 0), [hor('u', 'c', '2026-12-23', 0)], hoy).errores.length, 0, 'dos sueltas en fechas distintas');
  assert.ok(C.validarHorario(hor('n', 'c', '2026-12-15', 13), [], hoy).errores.length > 0, 'más de 12 semanas');
});

test('validar mover', () => {
  const hoy = '2026-12-14';
  const cita = { id: 'x', fecha: '2026-12-15', hora: '09:00', estado: 'pendiente' };
  const otras = [{ id: 'y', fecha: '2026-12-16', hora: '09:00', estado: 'pendiente' }];
  assert.ok(C.validarMover(cita, '2026-12-16', '09:00', hoy, otras).errores.length > 0);
  assert.equal(C.validarMover(cita, '2026-12-16', '13:00', hoy, otras).errores.length, 0);
  assert.ok(C.validarMover(cita, '2026-12-13', '09:00', hoy, []).errores.length > 0);
  assert.ok(C.validarMover(cita, '2026-12-20', '09:00', hoy, []).errores.length > 0);
  assert.equal(C.validarMover(cita, '2026-12-19', '09:00', hoy, []).avisos.length, 1);
});

test('mensajes en tres idiomas y enlaces', () => {
  const fr = C.mensajeConfirmacion(cli('c'), '2026-12-15', '09:00');
  assert.ok(fr.includes('Bonjour Marie') && fr.includes('mardi 15 décembre') && fr.includes('9 h 00'));
  const en = C.mensajeConfirmacion(cli('c', { idioma: 'en' }), '2027-01-01', '13:30');
  assert.ok(en.includes('Friday, January 1') && en.includes('1:30 p.m.'));
  const es = C.mensajeConfirmacion(cli('c', { idioma: 'es' }), '2026-12-16', '12:00');
  assert.ok(es.includes('miércoles 16 de diciembre') && es.includes('12:00 p. m.'));
  assert.ok(C.formatoDia('2027-01-01', 'fr').includes('1er'));
  assert.ok(C.enlaceMensaje(cli('c'), 'hola').startsWith('sms:+15145550101&body='));
  assert.ok(C.enlaceMensaje(cli('c', { canal: 'whatsapp' }), 'hola').startsWith('https://wa.me/15145550101?text='));
});

test('hoy en Montreal', () => {
  assert.equal(C.hoyMontreal(new Date('2026-12-15T03:30:00Z')), '2026-12-14'); // 22:30 en Montreal
  assert.equal(C.hoyMontreal(new Date('2026-07-01T03:30:00Z')), '2026-06-30'); // horario de verano
});

test('cambiar de martes semanal a miércoles cada 2: no quedan dos casas la misma semana', () => {
  const viejo = hor('h1', 'c1', '2026-12-15'); // martes, cada semana
  const nuevo = hor('h2', 'c1', '2026-12-16', 2); // miércoles de la MISMA semana, cada 2
  const { cerrado, nuevo: n, corrido } = C.planCambioHorario(viejo, nuevo, []);
  assert.equal(corrido, false);
  const d = datos({ clientes: [cli('c1')], horarios: [cerrado, n] });
  const semana = C.citasEnRango(d, '2026-12-14', '2026-12-20');
  assert.deepEqual(semana.map((c) => c.fecha), ['2026-12-16'], 'solo el miércoles nuevo');
  assert.ok(cerrado.hasta >= C.sumarDias(viejo.desde, -1), 'respeta la regla hasta >= desde - 1');
});

test('si la casa ya se hizo esa semana, el horario nuevo empieza la siguiente', () => {
  const viejo = hor('h1', 'c1', '2026-12-08'); // martes cada semana desde el 8
  const estados = [{ horarioId: 'h1', fechaOriginal: '2026-12-15', estado: 'hecha', hechaEn: 'x' }];
  const { cerrado, nuevo, corrido } = C.planCambioHorario(viejo, hor('h2', 'c1', '2026-12-17', 2), estados);
  assert.equal(corrido, true);
  assert.equal(nuevo.desde, '2026-12-24');
  const d = datos({ clientes: [cli('c1')], horarios: [cerrado, nuevo], estados });
  const fechas = C.citasEnRango(d, '2026-12-14', '2027-01-10').map((c) => c.fecha);
  assert.deepEqual(fechas, ['2026-12-15', '2026-12-24', '2027-01-07'], 'se conserva la hecha y sigue cada 2 semanas');
});

test('detecta otra casa del mismo cliente en la misma semana', () => {
  const d = datos({ clientes: [cli('c1')], horarios: [hor('h1', 'c1', '2026-12-15')] });
  const citas = C.citasEnRango(d, '2026-12-14', '2026-12-20');
  assert.equal(C.citasMismaSemana(citas, 'c1', '2026-12-18').length, 1);
  assert.equal(C.citasMismaSemana(citas, 'c1', '2026-12-22').length, 0);
  assert.equal(C.citasMismaSemana(citas, 'c1', '2026-12-18', (c) => c.horarioId === 'h1').length, 0);
});

test('mascotas: contadores, texto viejo y vacío', () => {
  assert.equal(C.textoMascotas(C.guardarMascotas({ perros: 4, gatos: 5 })), '4 perros · 5 gatos');
  assert.equal(C.textoMascotas(C.guardarMascotas({ perros: 1, gatos: 0, otras: 2, otra: 'conejos' })), '1 perro · conejos (2)');
  assert.equal(C.textoMascotas(C.guardarMascotas({ otras: 0, otra: 'conejo' })), '');
  assert.equal(C.guardarMascotas({ perros: 0, gatos: 0, otras: 0, otra: '' }), '');
  assert.equal(C.textoMascotas('Dos perros'), 'Dos perros (1)');
  assert.equal(C.leerMascotas('{"perros":-3,"gatos":99}').gatos, 30);
});

test('mensaje: sin doble punto después de a.m./p.m.', () => {
  for (const idioma of ['es', 'en', 'fr']) {
    const t = C.mensajeConfirmacion({ nombre: 'Sophie Roy', idioma }, '2026-12-15', '09:00');
    assert.ok(!/\.\./.test(t), t);
  }
});
