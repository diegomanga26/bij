// BIJ — lógica central (sin interfaz). Fechas como 'AAAA-MM-DD', horas como 'HH:MM'.
// Todo el cálculo de fechas se hace en UTC con fechas "puras", así el cambio de
// horario de verano no mueve ninguna cita.

export const DIFICULTADES = {
  facil:   { nombre: 'Fácil',   color: 'verde',   puntos: 1 },
  mediana: { nombre: 'Mediana', color: 'naranja', puntos: 2 },
  dificil: { nombre: 'Difícil', color: 'rojo',    puntos: 3 },
};
export const ESTADOS = ['pendiente', 'confirmada', 'hecha', 'cancelada'];
export const IDIOMAS = { fr: 'Francés', en: 'Inglés', es: 'Español' };
export const CANALES = { sms: 'Mensajes (SMS / iMessage)', whatsapp: 'WhatsApp' };
export const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

// ---------- fechas ----------
const RE_FECHA = /^\d{4}-\d{2}-\d{2}$/;
const RE_HORA = /^([01]\d|2[0-3]):[0-5]\d$/;

export function esFecha(s) {
  if (typeof s !== 'string' || !RE_FECHA.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}
export const esHora = (s) => typeof s === 'string' && RE_HORA.test(s);

function aDia(s) { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; }
function deDia(n) { return new Date(n * 864e5).toISOString().slice(0, 10); }
export const sumarDias = (s, n) => deDia(aDia(s) + n);
export const diferenciaDias = (a, b) => aDia(b) - aDia(a);
export const diaSemana = (s) => new Date(aDia(s) * 864e5).getUTCDay(); // 0 domingo … 6 sábado
export function lunesDe(s) { const d = diaSemana(s); return sumarDias(s, d === 0 ? -6 : 1 - d); }
export function minutos(h) { const [a, b] = h.split(':').map(Number); return a * 60 + b; }

/** Hoy en Montreal, sin importar la zona del teléfono. */
export function hoyMontreal(ahora = new Date()) {
  const p = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(ahora);
  const v = (t) => p.find((x) => x.type === t).value;
  return `${v('year')}-${v('month')}-${v('day')}`;
}

/** Primera fecha >= desde que cae en el día de la semana pedido. */
export function primeraFechaDesde(desde, dia) {
  return sumarDias(desde, (dia - diaSemana(desde) + 7) % 7);
}

// ---------- ocurrencias de un horario ----------
/** Fechas de un horario dentro de [ini, fin]. cadaSemanas = 0 → una sola vez (fecha = desde). */
export function ocurrencias(h, ini, fin) {
  if (!h || !esFecha(h.desde)) return [];
  const tope = h.hasta && h.hasta < fin ? h.hasta : fin;
  if (!h.cadaSemanas) return h.desde >= ini && h.desde <= tope ? [h.desde] : [];
  const paso = 7 * h.cadaSemanas;
  let k = Math.max(0, Math.ceil(diferenciaDias(h.desde, ini) / paso));
  const out = [];
  for (let f = sumarDias(h.desde, k * paso); f <= tope; f = sumarDias(f, paso)) out.push(f);
  return out;
}
export function esOcurrencia(h, fecha) {
  return ocurrencias(h, fecha, fecha).length === 1;
}

const clave = (horarioId, fecha) => `${horarioId}|${fecha}`;

/**
 * Citas cuya fecha efectiva cae en [ini, fin], ordenadas por fecha y hora.
 * data = { clientes, horarios, estados, diasLibres }
 */
export function citasEnRango(data, ini, fin) {
  const clientes = new Map(data.clientes.map((c) => [c.id, c]));
  const horarios = new Map(data.horarios.map((h) => [h.id, h]));
  const estados = new Map(data.estados.map((e) => [clave(e.horarioId, e.fechaOriginal), e]));
  const out = [];
  const armar = (h, fechaOriginal, e) => {
    const c = clientes.get(h.clienteId);
    const movida = !!(e && e.nuevaFecha);
    const fecha = movida ? e.nuevaFecha : fechaOriginal;
    return {
      id: clave(h.id, fechaOriginal), horarioId: h.id, cliente: c, fechaOriginal,
      fecha, hora: movida && e.nuevaHora ? e.nuevaHora : h.hora,
      estado: (e && e.estado) || 'pendiente', movida, hechaEn: e?.hechaEn || null,
      enDiaLibre: enDiaLibre(data.diasLibres, fecha),
    };
  };
  for (const h of data.horarios) {
    const c = clientes.get(h.clienteId);
    if (!c || !c.activo) continue;
    for (const f of ocurrencias(h, ini, fin)) {
      const e = estados.get(clave(h.id, f));
      if (e && e.nuevaFecha) continue; // se movió: la agrega el bucle de abajo si cae en el rango
      out.push(armar(h, f, e));
    }
  }
  for (const e of data.estados) {
    if (!e.nuevaFecha || e.nuevaFecha < ini || e.nuevaFecha > fin) continue;
    const h = horarios.get(e.horarioId);
    const c = h && clientes.get(h.clienteId);
    if (!c || !c.activo || !esOcurrencia(h, e.fechaOriginal)) continue;
    out.push(armar(h, e.fechaOriginal, e));
  }
  return out.sort((a, b) => (a.fecha + a.hora).localeCompare(b.fecha + b.hora));
}

export function enDiaLibre(diasLibres = [], fecha) {
  return diasLibres.some((d) => fecha >= d.desde && fecha <= d.hasta);
}

/** Semana de lunes a sábado; el sábado solo aparece si tiene citas. */
export function semana(data, fechaCualquiera) {
  const lunes = lunesDe(fechaCualquiera);
  const sabado = sumarDias(lunes, 5);
  const citas = citasEnRango(data, lunes, sumarDias(lunes, 6));
  const dias = [];
  for (let i = 0; i < 6; i++) {
    const fecha = sumarDias(lunes, i);
    const delDia = citas.filter((c) => c.fecha === fecha);
    if (fecha === sabado && delDia.length === 0) continue;
    const activas = delDia.filter((c) => c.estado !== 'cancelada');
    dias.push({
      fecha, citas: delDia,
      total: activas.length,
      puntos: activas.reduce((s, c) => s + (DIFICULTADES[c.cliente.dificultad]?.puntos || 0), 0),
      libre: enDiaLibre(data.diasLibres, fecha),
    });
  }
  const activas = citas.filter((c) => c.estado !== 'cancelada');
  return {
    lunes, dias, citas,
    hechas: activas.filter((c) => c.estado === 'hecha').length,
    total: activas.length,
    completa: activas.length > 0 && activas.every((c) => c.estado === 'hecha'),
  };
}

/** Otras casas activas del mismo día a la misma hora de llegada. */
export function choques(citas, fecha, hora, ignorarId) {
  return citas.filter((c) => c.id !== ignorarId && c.fecha === fecha && c.hora === hora && c.estado !== 'cancelada');
}

// ---------- teléfono ----------
/** Devuelve el número con código de país (+1 por defecto) o null si no es válido. */
export function normalizarTelefono(t) {
  if (typeof t !== 'string') return null;
  const mas = t.trim().startsWith('+');
  const d = t.replace(/\D/g, '');
  if (mas) return d.length >= 8 && d.length <= 15 ? '+' + d : null;
  if (d.length === 10) return '+1' + d;
  if (d.length === 11 && d[0] === '1') return '+' + d;
  return null;
}

// ---------- validaciones ----------
// Cada validación devuelve { errores: [...], avisos: [...] }.
// Errores bloquean el guardado; avisos piden confirmación.
const res = () => ({ errores: [], avisos: [] });

export function validarCliente(c) {
  const r = res();
  if (!c.nombre?.trim()) r.errores.push('Falta el nombre.');
  if (!c.direccion?.trim()) r.errores.push('Falta la dirección.');
  if (!normalizarTelefono(c.telefono || '')) r.errores.push('El teléfono no es válido (10 dígitos, o con + y código de país).');
  if (!IDIOMAS[c.idioma]) r.errores.push('Elige el idioma del cliente.');
  if (!CANALES[c.canal]) r.errores.push('Elige el canal de mensajes.');
  if (c.dificultad && !DIFICULTADES[c.dificultad]) r.errores.push('Dificultad no válida.');
  if (c.precio !== '' && c.precio != null && !(Number(c.precio) > 0)) r.errores.push('El precio debe ser mayor que cero.');
  if (c.pisos !== '' && c.pisos != null && !(Number.isInteger(Number(c.pisos)) && Number(c.pisos) > 0)) r.errores.push('Los pisos deben ser un número entero.');
  return r;
}

/** h nuevo o editado; otros = horarios existentes; hoy = fecha de hoy. */
export function validarHorario(h, otros, hoy, esNuevo = true) {
  const r = res();
  if (!esHora(h.hora)) r.errores.push('La hora no es válida.');
  if (!esFecha(h.desde)) { r.errores.push('La fecha no es válida.'); return r; }
  if (esNuevo && h.desde < hoy) r.errores.push('No se puede agendar en una fecha pasada.');
  const dia = diaSemana(h.desde);
  if (h.cadaSemanas) {
    if (!(Number.isInteger(h.cadaSemanas) && h.cadaSemanas >= 1 && h.cadaSemanas <= 12)) r.errores.push('Cada cuántas semanas: un número entero de 1 a 12.');
    if (dia === 0 || dia === 6) r.errores.push('Los horarios fijos van de lunes a viernes.');
  } else {
    if (dia === 0) r.errores.push('El domingo no se trabaja.');
    if (dia === 6) r.avisos.push('Es sábado: confirma que es una excepción.');
  }
  if (h.hasta && esFecha(h.hasta) && h.hasta < h.desde) r.errores.push('La fecha final es anterior a la inicial.');
  const vigentes = otros.filter((o) => o.id !== h.id && o.clienteId === h.clienteId && (!o.hasta || o.hasta >= hoy));
  const duplicado = vigentes.find((o) => o.hora === h.hora && (h.cadaSemanas
    ? o.cadaSemanas === h.cadaSemanas && diaSemana(o.desde) === dia
    : !o.cadaSemanas && o.desde === h.desde));
  if (duplicado) r.errores.push('Este cliente ya tiene un horario igual (mismo día, hora y frecuencia).');
  else if (h.cadaSemanas && vigentes.some((o) => o.cadaSemanas)) r.avisos.push('Este cliente ya tiene otro horario fijo. ¿Agregar uno más?');
  return r;
}

/** Validar mover una cita a fecha/hora. citasCliente = otras citas del mismo cliente cerca de esa fecha. */
export function validarMover(cita, fecha, hora, hoy, citasCliente) {
  const r = res();
  if (!esFecha(fecha) || !esHora(hora)) { r.errores.push('Fecha u hora no válida.'); return r; }
  if (fecha < hoy) r.errores.push('No se puede mover a una fecha pasada.');
  const dia = diaSemana(fecha);
  if (dia === 0) r.errores.push('El domingo no se trabaja.');
  if (dia === 6) r.avisos.push('Es sábado: confirma que es una excepción.');
  if (citasCliente.some((c) => c.id !== cita.id && c.fecha === fecha && c.hora === hora && c.estado !== 'cancelada'))
    r.errores.push('El cliente ya tiene otra cita ese día a esa hora.');
  return r;
}

export function validarDiaLibre(d, hoy) {
  const r = res();
  if (!esFecha(d.desde) || !esFecha(d.hasta)) r.errores.push('Fechas no válidas.');
  else {
    if (d.hasta < d.desde) r.errores.push('La fecha final es anterior a la inicial.');
    if (d.hasta < hoy) r.errores.push('Ese rango ya pasó.');
  }
  return r;
}

/**
 * Cambiar el horario fijo a partir de una fecha: cierra el actual el día antes
 * y crea uno nuevo desde la primera fecha >= aPartir que cae en el nuevo día.
 */
export function cambiarHorario(actual, aPartir, nuevoDia, nuevaHora, nuevoId) {
  const desde = primeraFechaDesde(aPartir, nuevoDia);
  return {
    cerrado: { ...actual, hasta: sumarDias(aPartir, -1) },
    nuevo: { ...actual, id: nuevoId, desde, hora: nuevaHora, hasta: null },
  };
}

/** Otras casas activas del mismo cliente en la misma semana (lunes a domingo) que `fecha`. */
export function citasMismaSemana(citas, clienteId, fecha, ignorar = () => false) {
  const L = lunesDe(fecha), F = sumarDias(L, 6);
  return citas.filter((c) => c.cliente.id === clienteId && c.estado !== 'cancelada' && c.fecha >= L && c.fecha <= F && !ignorar(c));
}

/**
 * Plan para cambiar un horario: el anterior termina antes de la semana de la primera visita nueva,
 * para que la casa no quede dos veces esa semana. Si esa semana ya se hizo la casa con el horario
 * anterior, la conserva y corre el nuevo horario a la semana siguiente.
 */
export function planCambioHorario(actual, nuevo, estados) {
  const L = lunesDe(nuevo.desde);
  const enSemana = ocurrencias(actual, L, sumarDias(L, 6));
  const hecha = enSemana.some((f) => estados.some((e) => e.horarioId === actual.id && e.fechaOriginal === f && e.estado === 'hecha'));
  const max = (a, b) => (a > b ? a : b);
  if (hecha) {
    return { cerrado: { ...actual, hasta: max(sumarDias(L, 6), sumarDias(actual.desde, -1)) }, nuevo: { ...nuevo, desde: primeraFechaDesde(sumarDias(L, 7), diaSemana(nuevo.desde)) }, corrido: true };
  }
  return { cerrado: { ...actual, hasta: max(sumarDias(L, -1), sumarDias(actual.desde, -1)) }, nuevo, corrido: false };
}

// ---------- mensajes ----------
export const PLANTILLAS = {
  fr: "Bonjour {nombre}, c'est Bertha de Multiservices BIJ. Je vous confirme notre rendez-vous du {dia} à {hora}. Si vous avez besoin de changer quoi que ce soit, n'hésitez pas à m'écrire. Merci beaucoup!",
  en: "Hi {nombre}, this is Bertha from Multiservices BIJ. I'm confirming our appointment on {dia} at {hora}. If you need to change anything, just let me know. Thank you!",
  es: 'Hola {nombre}, le escribe Bertha de Multiservices BIJ. Le confirmo nuestra cita del {dia} a las {hora}. Si necesita cambiar algo, no dude en escribirme. ¡Muchas gracias!',
};
const NOMBRES_DIA = {
  fr: ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
  es: ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'],
};
const MESES = {
  fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  en: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
  es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
};
export function formatoDia(fecha, idioma) {
  const [, m, d] = fecha.split('-').map(Number);
  const nd = NOMBRES_DIA[idioma][diaSemana(fecha)], mes = MESES[idioma][m - 1];
  if (idioma === 'en') return `${nd}, ${mes} ${d}`;
  if (idioma === 'fr') return `${nd} ${d}${d === 1 ? 'er' : ''} ${mes}`;
  return `${nd} ${d} de ${mes}`;
}
export function formatoHora(hora, idioma) {
  const [h, m] = hora.split(':').map(Number);
  if (idioma === 'fr') return `${h} h ${String(m).padStart(2, '0')}`;
  const h12 = ((h + 11) % 12) + 1, am = h < 12;
  if (idioma === 'en') return `${h12}:${String(m).padStart(2, '0')} ${am ? 'a.m.' : 'p.m.'}`;
  return `${h12}:${String(m).padStart(2, '0')} ${am ? 'a. m.' : 'p. m.'}`;
}
export function mensajeConfirmacion(cliente, fecha, hora) {
  const idioma = PLANTILLAS[cliente.idioma] ? cliente.idioma : 'es';
  const nombre = cliente.nombre.trim().split(/\s+/)[0];
  return PLANTILLAS[idioma]
    .replace('{nombre}', nombre)
    .replace('{dia}', formatoDia(fecha, idioma))
    .replace('{hora}', formatoHora(hora, idioma))
    .replace(/\.\./g, '.'); // "9:00 a.m." seguido del punto de la frase
}
/** Enlace que abre Mensajes o WhatsApp con el texto escrito. */
export function enlaceMensaje(cliente, texto) {
  const tel = normalizarTelefono(cliente.telefono || '');
  if (!tel) return null;
  const t = encodeURIComponent(texto);
  return cliente.canal === 'whatsapp' ? `https://wa.me/${tel.slice(1)}?text=${t}` : `sms:${tel}&body=${t}`;
}

/* ---------- Mascotas ---------- */
/** Se guarda como texto JSON {perros, gatos, otras, otra} en la misma columna. Un texto viejo escrito a mano pasa a "otra". */
const cuenta = (n) => Math.min(30, Math.max(0, Math.floor(Number(n) || 0)));
export function leerMascotas(v) {
  const m = { perros: 0, gatos: 0, otras: 0, otra: '' };
  if (!v) return m;
  try {
    const o = typeof v === 'string' ? JSON.parse(v) : v;
    if (o && typeof o === 'object') {
      const otra = String(o.otra || '').trim();
      return { perros: cuenta(o.perros), gatos: cuenta(o.gatos), otras: o.otras === undefined ? (otra ? 1 : 0) : cuenta(o.otras), otra };
    }
  } catch { /* texto viejo */ }
  return { ...m, otras: 1, otra: String(v).trim() };
}
export function guardarMascotas(m) {
  const x = leerMascotas(m);
  if (!x.otras) x.otra = '';
  return x.perros || x.gatos || x.otras ? JSON.stringify(x) : '';
}
export function textoMascotas(v) {
  const m = leerMascotas(v);
  const p = [];
  if (m.perros) p.push(`${m.perros} ${m.perros === 1 ? 'perro' : 'perros'}`);
  if (m.gatos) p.push(`${m.gatos} ${m.gatos === 1 ? 'gato' : 'gatos'}`);
  if (m.otras) p.push(m.otra ? `${m.otra} (${m.otras})` : `${m.otras} ${m.otras === 1 ? 'otra mascota' : 'otras mascotas'}`);
  return p.join(' · ');
}
