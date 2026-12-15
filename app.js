import * as C from './core.js?v=7';
import { DemoStore, nuevoId } from './store.js?v=7';

const DEMO = /claude|localhost|127\.0\.0\.1|usercontent/.test(location.hostname) || new URLSearchParams(location.search).has('demo');
let store = null, S = null;
let D = { clientes: [], horarios: [], estados: [], diasLibres: [] };
const st = { tab: 'agenda', vista: 'mes', ref: C.hoyMontreal(), buscar: '', archivados: false };
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const vista = $('#vista'), hoja = $('#hoja');

// ---------- utilidades ----------
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const hoy = () => C.hoyMontreal();
const fDia = (f) => cap(C.formatoDia(f, 'es'));
const fHora = (h) => C.formatoHora(h, 'es');
const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const MESES = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
const fCorta = (f) => `${Number(f.slice(8))} ${MES[Number(f.slice(5, 7)) - 1]}`;
const ESTADO_TXT = { pendiente: 'Pendiente', confirmada: 'Confirmada', hecha: 'Hecha', cancelada: 'Cancelada' };
const DIAS_LV = [[1, 'L', 'Lunes'], [2, 'M', 'Martes'], [3, 'M', 'Miércoles'], [4, 'J', 'Jueves'], [5, 'V', 'Viernes']];
const CADA = [[1, 'Cada semana'], [2, 'Cada 2'], [3, 'Cada 3'], [4, 'Cada 4']];
const ahoraLocal = () => new Date().toLocaleString('sv-SE', { timeZone: 'America/Toronto' }).replace(' ', 'T').slice(0, 16);
const cliente = (id) => D.clientes.find((c) => c.id === id);
const fTel = (t) => (/^\+1\d{10}$/.test(t) ? `+1 ${t.slice(2, 5)} ${t.slice(5, 8)} ${t.slice(8)}` : t);
const pluralCasas = (n) => `${n} ${n === 1 ? 'casa' : 'casas'}`;
const claveCopia = () => `bij-copia-${st.email || ''}`;
function guardarCopia() { try { localStorage.setItem(claveCopia(), JSON.stringify({ t: ahoraLocal(), D })); } catch { /* sin espacio: se ignora */ } }
function leerCopia() { try { return JSON.parse(localStorage.getItem(claveCopia()) || 'null'); } catch { return null; } }
function borrarCopias() { try { Object.keys(localStorage).filter((k) => k.startsWith('bij-copia-')).forEach((k) => localStorage.removeItem(k)); } catch { /* nada */ } }
function marcarModo() {
  const m = $('#modo');
  if (DEMO) { m.hidden = false; m.textContent = 'Datos de prueba'; }
  else if (st.sinRed) { m.hidden = false; m.textContent = `Sin conexión · copia de las ${st.sinRed.slice(11, 16)}`; }
  else m.hidden = true;
}
async function recargar() {
  try { D = await store.load(); st.sinRed = null; if (!DEMO) guardarCopia(); render(); marcarModo(); }
  catch (e) {
    const c = !DEMO && leerCopia();
    if (c) { D = c.D; st.sinRed = c.t; render(); marcarModo(); return; }
    vista.innerHTML = `<div class="card"><h3>No se pudieron cargar los datos</h3><p class="muted">${esc(e.message)}. Revisa la conexión a internet.</p><button class="btn full" id="reint">Reintentar</button></div>`; $('#reint').onclick = recargar; }
}
window.addEventListener('unhandledrejection', (e) => { aviso(!navigator.onLine || st.sinRed ? 'Sin conexión: el cambio no se guardó. Inténtalo cuando vuelva la señal.' : `No se pudo guardar: ${e.reason?.message || 'error de conexión'}. Intenta de nuevo.`); });
window.addEventListener('online', () => { if (store) recargar(); });
document.addEventListener('visibilitychange', () => { if (store && document.visibilityState === 'visible' && !hoja.open) recargar(); });

function aviso(msg) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); Object.assign(t.style, { position: 'fixed', left: '50%', bottom: '96px', transform: 'translateX(-50%)', background: '#16191c', color: '#fff', padding: '10px 16px', borderRadius: '12px', zIndex: 50, maxWidth: '90vw', textAlign: 'center' }); document.body.append(t); }
  t.textContent = msg; t.hidden = false; clearTimeout(t._t); t._t = setTimeout(() => (t.hidden = true), 3200);
}

function abrir(html, enlazar) {
  hoja.innerHTML = `<button class="cerrar" aria-label="Cerrar">×</button>${html}`;
  $('.cerrar', hoja).onclick = cerrar;
  enlazar?.(hoja);
  if (!hoja.open) hoja.showModal();
  hoja.scrollTop = 0;
}
function cerrar() { if (hoja.open) hoja.close(); }
hoja.addEventListener('click', (e) => { if (e.target === hoja) cerrar(); });

function preguntar(msg, si = 'Sí, continuar', no = 'Volver') {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.style.cssText = 'border-radius:18px;margin:auto;max-width:420px';
    d.innerHTML = `<p style="font-size:17px;margin:4px 0 16px">${esc(msg)}</p><div class="btns"><button class="btn sec" data-r="0">${esc(no)}</button><button class="btn" data-r="1">${esc(si)}</button></div>`;
    document.body.append(d);
    const fin = (v) => { d.close(); d.remove(); resolve(v); };
    $$('button', d).forEach((b) => (b.onclick = () => fin(b.dataset.r === '1')));
    d.addEventListener('cancel', (e) => { e.preventDefault(); fin(false); });
    d.showModal();
  });
}

async function revisar(r, cont) {
  const box = $('.errores', cont);
  if (r.errores.length) { box.hidden = false; box.innerHTML = r.errores.map(esc).join('<br>'); box.scrollIntoView({ block: 'nearest' }); return false; }
  box.hidden = true;
  for (const a of r.avisos) if (!(await preguntar(a))) return false;
  return true;
}
const campo = (form, n) => form.elements[n]?.value.trim() ?? '';

/** Grupo de botones de opción (uno elegido). Guarda el valor en un input oculto. */
function opciones(name, lista, valor) {
  return `<div class="opc" role="radiogroup" data-opc="${name}">${lista.map(([v, corto, largo]) => `<button type="button" role="radio" data-v="${v}" aria-pressed="${String(v) === String(valor)}" aria-label="${esc(largo || corto)}">${esc(corto)}</button>`).join('')}</div><input type="hidden" name="${name}" value="${esc(valor ?? '')}">`;
}
function enlazarOpciones(raiz, alCambiar) {
  $$('[data-opc]', raiz).forEach((g) => $$('button', g).forEach((b) => (b.onclick = () => {
    $$('button', g).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    const inp = raiz.querySelector(`input[name="${g.dataset.opc}"]`); inp.value = b.dataset.v;
    alCambiar?.(g.dataset.opc, b.dataset.v);
  })));
}
const select = (name, obj, sel) => `<select id="f-${name}" name="${name}">${Object.entries(obj).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(typeof v === 'string' ? v : `${v.nombre} (${v.color})`)}</option>`).join('')}</select>`;

// ---------- estados ----------
async function cambiarEstado(cita, cambios) {
  const prev = D.estados.find((e) => e.horarioId === cita.horarioId && e.fechaOriginal === cita.fechaOriginal) || {};
  const e = { horarioId: cita.horarioId, fechaOriginal: cita.fechaOriginal, estado: 'pendiente', nuevaFecha: null, nuevaHora: null, hechaEn: null, ...prev, ...cambios, leido: prev.actualizado ?? null, actualizado: ahoraLocal() };
  if (e.estado !== 'hecha') e.hechaEn = null;
  const guardar = (forzar) => (e.estado === 'pendiente' && !e.nuevaFecha
    ? store.borrarEstado(e.horarioId, e.fechaOriginal, { forzar, leido: e.leido })
    : store.guardarEstado(e, { forzar }));
  await conConflicto(() => guardar(false), () => guardar(true), `${cita.cliente.nombre} (${C.formatoDia(cita.fecha, 'es')})`);
  D = await store.load();
}
/** Guarda; si otra persona cambió lo mismo, pregunta si sobrescribir. Devuelve false si no se guardó. */
async function conConflicto(guardar, forzar, que) {
  try { await guardar(); return true; }
  catch (err) {
    if (!err.conflicto) throw err;
    if (await preguntar(`Otra persona acaba de cambiar ${que}. ¿Guardar tu cambio encima del suyo?`, 'Guardar mi cambio', 'Ver lo nuevo')) { await forzar(); return true; }
    aviso('No se guardó tu cambio. Esto es lo más reciente.');
    return false;
  }
}
const citaPorId = (id, f) => C.citasEnRango(D, C.sumarDias(f, -70), C.sumarDias(f, 70)).find((c) => c.id === id);

// ---------- navegación ----------
function render() {
  $$('nav.tabs button').forEach((b) => b.setAttribute('aria-current', b.dataset.tab === (st.tab === 'ficha' ? 'clientes' : st.tab) ? 'page' : 'false'));
  $('#seccion').textContent = { agenda: 'Calendario', clientes: 'Clientes', ficha: 'Clientes', ajustes: 'Ajustes' }[st.tab];
  ({ agenda: vCalendario, clientes: vClientes, ficha: vFicha, ajustes: vAjustes })[st.tab]();
}
$$('nav.tabs button').forEach((b) => (b.onclick = () => { st.tab = b.dataset.tab; render(); scrollTo(0, 0); }));
const irA = (vistaNueva, fecha) => { st.vista = vistaNueva; if (fecha) st.ref = fecha; render(); scrollTo(0, 0); };

// ---------- calendario ----------
function vCalendario() {
  const seg = `<div class="seg" role="group" aria-label="Vista">${[['mes', 'Mes'], ['semana', 'Semana'], ['dia', 'Día']].map(([v, t]) => `<button data-v="${v}" aria-pressed="${st.vista === v}">${t}</button>`).join('')}</div>`;
  const cuerpo = { mes: vMes, semana: vSemana, dia: vDia }[st.vista]();
  vista.innerHTML = seg + cuerpo.html;
  $$('.seg button').forEach((b) => (b.onclick = () => irA(b.dataset.v)));
  cuerpo.enlazar();
}

const ICONOS = {
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  izq: '<path d="M15 5l-7 7 7 7"/>',
  der: '<path d="M9 5l7 7-7 7"/>',
};
const icono = (n, cls = '') => `<svg class="ico ${cls}" viewBox="0 0 24 24" aria-hidden="true">${ICONOS[n]}</svg>`;
const navegador = (titulo, hayHoy) => `<div class="semana"><button class="icono" id="ant" aria-label="Anterior">${icono('izq')}</button><h2>${esc(titulo)}</h2><button class="icono" id="sig" aria-label="Siguiente">${icono('der')}</button></div>
  ${hayHoy ? '' : '<button class="btn sec full" id="hoy" style="margin-bottom:10px">Volver a hoy</button>'}`;
function enlazarNav(paso) {
  $('#ant').onclick = () => { st.ref = paso(-1); render(); };
  $('#sig').onclick = () => { st.ref = paso(1); render(); };
  $('#hoy') && ($('#hoy').onclick = () => { st.ref = hoy(); render(); });
}

/** Resumen de un día: total de casas activas, hechas y su estado visual. */
function resumenDia(citas, fecha) {
  const act = citas.filter((c) => c.fecha === fecha && c.estado !== 'cancelada');
  const hechas = act.filter((c) => c.estado === 'hecha').length;
  const estado = !act.length ? 'sin' : hechas === act.length ? 'completo' : fecha < hoy() ? 'atrasado' : hechas ? 'parcial' : 'pendiente';
  return { act, total: act.length, hechas, estado };
}
const textoEstado = (r) => r.estado === 'completo' ? 'Completado' : r.estado === 'atrasado' ? `${r.total - r.hechas === 1 ? 'Falta 1' : `Faltan ${r.total - r.hechas}`} por marcar` : r.total ? `${r.hechas} de ${r.total} hechas` : 'Sin casas';
const puntosCarga = (act) => act.reduce((t, c) => t + (C.DIFICULTADES[c.cliente.dificultad]?.puntos || 0), 0);
const barraCarga = (act) => act.length ? `<span class="cargabar" role="img" aria-label="Carga del día: ${puntosCarga(act)} puntos">${act.map((c) => `<i class="${esc(c.cliente.dificultad)} ${c.estado === 'hecha' ? 'hecha' : ''}" style="flex-grow:${C.DIFICULTADES[c.cliente.dificultad]?.puntos || 1}"></i>`).join('')}</span>` : '';
const puntos = (act) => `<span class="puntos" aria-hidden="true">${act.map((c) => `<i class="${esc(c.cliente.dificultad)}"></i>`).join('')}</span>`;
const leyenda = '<div class="leyenda" aria-hidden="true"><span><i class="facil"></i>Fácil</span><span><i class="mediana"></i>Mediana</span><span><i class="dificil"></i>Difícil</span><span><b class="ok-mini">' + '</b>Día completado</span><span><b class="falta-mini"></b>Faltó marcar</span></div>';

function tarjetaHoy() {
  const f = hoy();
  if (C.diaSemana(f) === 0) return '';
  const r = resumenDia(C.citasEnRango(D, f, f), f);
  return `<button class="hoycard ${r.estado}" id="verhoy"><span class="sp"><span class="muted">Hoy · ${esc(fDia(f))}</span><strong>${r.total ? textoEstado(r) : 'Sin casas hoy'}</strong>
    ${r.total ? `<span class="barra"><i style="width:${Math.round((r.hechas / r.total) * 100)}%"></i></span>` : ''}</span>${r.estado === 'completo' ? icono('check', 'grande') : icono('der')}</button>`;
}

function vMes() {
  const [y, m] = st.ref.split('-').map(Number);
  const primero = `${y}-${String(m).padStart(2, '0')}-01`;
  const ultimo = C.sumarDias(`${m === 12 ? y + 1 : y}-${String(m === 12 ? 1 : m + 1).padStart(2, '0')}-01`, -1);
  const ini = C.lunesDe(primero), fin = C.sumarDias(C.lunesDe(ultimo), 5);
  const citas = C.citasEnRango(D, ini, fin);
  const celdas = [];
  for (let s = ini; s <= fin; s = C.sumarDias(s, 7)) for (let i = 0; i < 6; i++) celdas.push(C.sumarDias(s, i));
  const delMes = citas.filter((c) => c.fecha >= primero && c.fecha <= ultimo && c.estado !== 'cancelada');
  return {
    html: `${tarjetaHoy()}${navegador(`${MESES[m - 1]} ${y}`, st.ref.slice(0, 7) === hoy().slice(0, 7))}
    <div class="mes">${['L', 'M', 'M', 'J', 'V', 'S'].map((d) => `<span class="cab">${d}</span>`).join('')}
    ${celdas.map((f) => { const r = resumenDia(citas, f);
      return `<button data-dia="${f}" class="${r.estado} ${f.slice(0, 7) !== primero.slice(0, 7) ? 'fuera' : ''} ${f === hoy() ? 'hoy' : ''} ${C.enDiaLibre(D.diasLibres, f) ? 'libre' : ''}" aria-label="${esc(fDia(f))}: ${esc(textoEstado(r))}">
        <span class="n">${Number(f.slice(8))}</span>${r.estado === 'completo' ? icono('check', 'marca') : puntos(r.act)}
        ${r.total && r.estado !== 'completo' ? `<span class="mini"><i style="width:${Math.round((r.hechas / r.total) * 100)}%"></i></span>` : ''}</button>`; }).join('')}</div>
    ${leyenda}
    <p class="muted" style="text-align:center;margin-top:6px">${pluralCasas(delMes.length)} este mes · ${delMes.filter((c) => c.estado === 'hecha').length} hechas</p>`,
    enlazar: () => {
      enlazarNav((d) => { const mm = m + d; const yy = y + Math.floor((mm - 1) / 12); const m2 = ((mm - 1) % 12 + 12) % 12 + 1; return `${yy}-${String(m2).padStart(2, '0')}-01`; });
      $$('[data-dia]').forEach((b) => (b.onclick = () => irA('dia', b.dataset.dia)));
      $('#verhoy') && ($('#verhoy').onclick = () => irA('dia', hoy()));
    },
  };
}

function vSemana() {
  const S = C.semana(D, st.ref);
  return {
    html: `${navegador(`${fCorta(S.lunes)} – ${fCorta(C.sumarDias(S.lunes, 5))}`, S.lunes === C.lunesDe(hoy()))}
    <div class="card ${S.completa ? 'okcard' : ''}"><div class="row"><strong>${S.completa ? 'Semana completada' : `${S.hechas} de ${pluralCasas(S.total)} hechas`}</strong><span class="sp"></span>${S.completa ? icono('check', 'grande') : ''}</div>
      ${S.completa ? '' : `<span class="barra"><i style="width:${S.total ? Math.round((S.hechas / S.total) * 100) : 0}%"></i></span>`}</div>
    ${S.dias.map((d) => { const r = resumenDia(d.citas, d.fecha); return `<button class="diacard ${r.estado} ${d.fecha === hoy() ? 'hoy' : ''}" data-dia="${d.fecha}">
      <span class="estado-ico">${r.estado === 'completo' ? icono('check') : r.total ? `${r.hechas}/${r.total}` : '–'}</span>
      <span class="sp"><span class="row"><strong>${esc(fDia(d.fecha))}</strong>${d.fecha === hoy() ? '<span class="tag">Hoy</span>' : ''}${d.libre ? '<span class="tag alerta">Día libre</span>' : ''}</span>
        <span class="row muted"><span>${esc(textoEstado(r))}</span><span class="sp"></span>${r.total ? `<span>Carga ${puntosCarga(r.act)}</span>` : ''}</span>
        ${barraCarga(r.act)}
        <span class="lineas">${d.citas.map((c) => `<span class="linea ${c.estado}"><i class="punto ${esc(c.cliente.dificultad)}"></i><span class="h">${esc(fHora(c.hora))}</span><span class="nm">${esc(c.cliente.nombre)}</span>${c.estado === 'hecha' ? icono('check', 'peq') : ''}</span>`).join('')}</span></span></button>`; }).join('')}
    ${leyenda}`,
    enlazar: () => {
      enlazarNav((d) => C.sumarDias(S.lunes, 7 * d));
      $$('[data-dia]').forEach((b) => (b.onclick = () => irA('dia', b.dataset.dia)));
    },
  };
}

function tarjetaCasa(c) {
  const cl = c.cliente;
  if (c.estado === 'hecha') {
    return `<div class="casa hecha" data-id="${esc(c.id)}" data-f="${c.fecha}"><span class="franja ${esc(cl.dificultad)}"></span>
      <div class="sp row"><span class="okmarca">${icono('check')}</span><span class="sp"><strong>${esc(cl.nombre)}</strong><br><span class="muted">${esc(fHora(c.hora))} · hecha</span></span>
      <button class="btn sec chico" data-a="mas">Más</button></div></div>`;
  }
  const tags = [];
  if (c.estado === 'confirmada') tags.push('<span class="tag confirmada">Confirmada por el cliente</span>');
  if (c.estado === 'cancelada') tags.push('<span class="tag cancelada">Cancelada</span>');
  if (c.movida) tags.push(`<span class="tag">Movida del ${esc(fCorta(c.fechaOriginal))}</span>`);
  if (c.enDiaLibre && c.estado !== 'cancelada') tags.push('<span class="tag alerta">Día libre: hablar con el cliente</span>');
  const principal = c.estado === 'cancelada' ? '<button class="btn sec" data-a="reactivar">Reactivar</button>' : `<button class="btn ok" data-a="hecha">${icono('check')} Marcar hecha</button>`;
  return `<div class="casa ${c.estado}" data-id="${esc(c.id)}" data-f="${c.fecha}"><span class="franja ${esc(cl.dificultad)}"></span>
    <div class="sp"><div class="row"><span class="hora">${esc(fHora(c.hora))}</span><span class="sp"></span><span class="chip ${esc(cl.dificultad)}">${esc(C.DIFICULTADES[cl.dificultad]?.nombre || '')}</span></div>
      <div style="font-size:18px;font-weight:600">${esc(cl.nombre)}</div>
      <div class="muted">${esc(cl.direccion)}</div>${tags.join('')}
      <div class="acciones">${principal}<button class="btn sec" data-a="mas">Más</button></div></div></div>`;
}

function vDia() {
  const f = st.ref;
  const citas = C.citasEnRango(D, f, f);
  const r = resumenDia(citas, f);
  const dom = C.diaSemana(f) === 0;
  const orden = [...citas].sort((a, b) => (a.estado === 'hecha') - (b.estado === 'hecha') || a.hora.localeCompare(b.hora));
  return {
    html: `${navegador(fDia(f), f === hoy())}
    ${C.enDiaLibre(D.diasLibres, f) ? '<p><span class="tag alerta">Día libre de Bertha</span></p>' : ''}
    ${r.total ? `<div class="card"><div class="row"><strong>Carga del día</strong><span class="sp"></span><span class="muted">${pluralCasas(r.total)} · ${puntosCarga(r.act)} puntos</span></div>${barraCarga(r.act)}<p class="muted" style="margin:6px 0 0">Fácil 1 · Mediana 2 · Difícil 3 puntos</p></div>` : ''}
    ${r.estado === 'completo' ? `<div class="card okcard"><div class="row">${icono('check', 'grande')}<span class="sp"><strong style="font-size:18px">Día completado</strong><br><span>${r.total === 1 ? '1 casa hecha' : `${r.total} casas hechas`}</span></span></div></div>`
      : r.total ? `<div class="card"><div class="row"><strong>${r.estado === 'atrasado' ? `${r.total - r.hechas === 1 ? 'Falta 1' : `Faltan ${r.total - r.hechas}`} por marcar` : `Faltan ${r.total - r.hechas} de ${r.total}`}</strong><span class="sp"></span><span class="muted">${r.hechas} hechas</span></div><span class="barra"><i style="width:${Math.round((r.hechas / r.total) * 100)}%"></i></span></div>` : ''}
    ${orden.map(tarjetaCasa).join('') || `<p class="vacio">${dom ? 'Domingo: no se trabaja.' : 'Sin casas este día.'}</p>`}
    ${dom ? '' : '<button class="btn sec full" id="extra">+ Casa extra este día</button>'}`,
    enlazar: () => {
      enlazarNav((d) => { let n = C.sumarDias(f, d); if (C.diaSemana(n) === 0) n = C.sumarDias(n, d); return n; });
      $('#extra') && ($('#extra').onclick = () => formExtra(f));
      $$('.casa').forEach((card) => $$('[data-a]', card).forEach((b) => (b.onclick = () => accion(b.dataset.a, citaPorId(card.dataset.id, card.dataset.f)))));
    },
  };
}

async function accion(a, c) {
  if (!c) return;
  if (a === 'hecha') {
    await cambiarEstado(c, { estado: 'hecha', hechaEn: ahoraLocal() }); render();
    const S = C.semana(D, c.fecha);
    aviso(S.completa ? '¡Semana completa! Todas las casas están hechas.' : `Hecha. Van ${S.hechas} de ${S.total} esta semana.`);
  } else if (a === 'deshacer') {
    if (await preguntar(`¿Desmarcar la casa de ${c.cliente.nombre} como hecha?`, 'Desmarcar')) { await cambiarEstado(c, { estado: 'pendiente' }); render(); }
  } else if (a === 'reactivar') { await cambiarEstado(c, { estado: 'pendiente' }); render(); }
  else if (a === 'mas') menuCita(c);
}

function menuCita(c) {
  const cl = c.cliente;
  const tel = C.normalizarTelefono(cl.telefono || '');
  const op = [];
  if (['pendiente', 'confirmada'].includes(c.estado)) op.push(['mensaje', 'Enviar confirmación por mensaje']);
  if (c.estado === 'pendiente') op.push(['confirmada', 'Marcar como confirmada']);
  if (!['hecha', 'cancelada'].includes(c.estado)) op.push(['mover', 'Mover a otro día u hora']);
  if (c.movida && c.estado !== 'hecha') op.push(['original', 'Volver a la fecha original']);
  if (c.estado === 'hecha') op.push(['deshacer', 'Desmarcar como hecha']);
  op.push(['ficha', 'Ver ficha del cliente']);
  if (!['hecha', 'cancelada'].includes(c.estado)) op.push(['cancelar', 'Cancelar esta fecha', 'rojo']);
  abrir(`<h2>${esc(cl.nombre)}</h2><p class="muted" style="margin:0 0 8px">${esc(fDia(c.fecha))}, ${esc(fHora(c.hora))}</p>
    <dl><dt>Dirección</dt><dd>${cl.direccion ? `<a href="https://maps.apple.com/?q=${encodeURIComponent(cl.direccion)}" target="_blank" rel="noopener">${esc(cl.direccion)}</a>` : '—'}</dd>
    ${cl.acceso ? `<dt>Acceso</dt><dd>${esc(cl.acceso)}</dd>` : ''}${C.textoMascotas(cl.mascotas) ? `<dt>Mascotas</dt><dd>${esc(C.textoMascotas(cl.mascotas))}</dd>` : ''}${cl.notas ? `<dt>Notas</dt><dd>${esc(cl.notas)}</dd>` : ''}
    <dt>Teléfono</dt><dd>${tel ? `<a href="tel:${tel}">${esc(fTel(tel))}</a>` : '—'}</dd></dl>
    <div class="menu">${op.map(([k, t, cls]) => `<button data-a="${k}" class="${cls || ''}">${esc(t)}</button>`).join('')}</div>`, (h) => {
    const acc = {
      mensaje: () => hojaMensaje(c),
      deshacer: async () => { cerrar(); await accion('deshacer', c); },
      confirmada: async () => { await cambiarEstado(c, { estado: 'confirmada' }); cerrar(); render(); aviso('Marcada como confirmada.'); },
      mover: () => formMover(c),
      original: async () => { await cambiarEstado(c, { nuevaFecha: null, nuevaHora: null, estado: 'pendiente' }); cerrar(); render(); aviso('Volvió a su fecha original.'); },
      ficha: () => { cerrar(); st.tab = 'ficha'; st.clienteId = cl.id; render(); scrollTo(0, 0); },
      cancelar: async () => {
        if (!(await preguntar(`¿Cancelar la casa de ${cl.nombre} del ${C.formatoDia(c.fecha, 'es')}? Las demás fechas siguen igual.`, 'Cancelar esta fecha'))) return;
        await cambiarEstado(c, { estado: 'cancelada' }); cerrar(); render(); aviso('Cancelada.');
      },
    };
    $$('[data-a]', h).forEach((b) => (b.onclick = acc[b.dataset.a]));
  });
}

function hojaMensaje(c) {
  const texto = C.mensajeConfirmacion(c.cliente, c.fecha, c.hora);
  const url = C.enlaceMensaje(c.cliente, texto);
  abrir(`<h2>Confirmación</h2><p class="muted">En ${esc((C.IDIOMAS[c.cliente.idioma] || 'español').toLowerCase())}, por ${c.cliente.canal === 'whatsapp' ? 'WhatsApp' : 'Mensajes'}. Revísalo y envíalo tú.</p>
    <div class="card" style="box-shadow:inset 0 0 0 1.5px var(--line)">${esc(texto)}</div>
    <div class="btns">${url ? `<a class="btn" style="display:grid;place-items:center;text-decoration:none" href="${esc(url)}" target="_blank" rel="noopener">Abrir ${c.cliente.canal === 'whatsapp' ? 'WhatsApp' : 'Mensajes'}</a>` : '<p class="errores">El teléfono no es válido.</p>'}
    <button class="btn sec" id="copiar">Copiar</button></div>`, (h) => {
    $('#copiar', h).onclick = async () => { try { await navigator.clipboard.writeText(texto); aviso('Mensaje copiado.'); } catch { aviso('No se pudo copiar; selecciona el texto.'); } };
  });
}

function formMover(c) {
  abrir(`<h2>Mover</h2><p class="muted">${esc(c.cliente.nombre)}. Solo cambia esta fecha; su horario sigue igual.</p>
    <form novalidate><label for="mf">Día</label><input id="mf" name="fecha" type="date" value="${c.fecha}" min="${hoy()}">
    <label for="mh">Hora de llegada</label><input id="mh" name="hora" type="time" value="${c.hora}" step="900">
    <div class="errores" hidden></div><button class="btn full" style="margin-top:16px">Mover</button></form>`, (h) => {
    $('form', h).onsubmit = async (ev) => {
      ev.preventDefault();
      const fecha = campo(ev.target, 'fecha'), hora = campo(ev.target, 'hora');
      const cerca = C.esFecha(fecha) ? C.citasEnRango(D, fecha, fecha) : [];
      const r = C.validarMover(c, fecha, hora, hoy(), cerca.filter((x) => x.cliente.id === c.cliente.id));
      if (!r.errores.length) {
        const ch = C.choques(cerca, fecha, hora, c.id);
        if (ch.length) r.avisos.push(`A esa hora ya está ${ch.map((x) => x.cliente.nombre).join(', ')}. ¿Mover de todas formas?`);
        if (C.enDiaLibre(D.diasLibres, fecha)) r.avisos.push('Ese día es libre para Bertha. ¿Mover de todas formas?');
        if (C.lunesDe(fecha) !== C.lunesDe(c.fecha)) avisoSemana(r, c.cliente.id, fecha, (x) => x.id === c.id);
      }
      if (!(await revisar(r, h))) return;
      const vuelve = fecha === c.fechaOriginal && hora === D.horarios.find((x) => x.id === c.horarioId)?.hora;
      await cambiarEstado(c, vuelve ? { nuevaFecha: null, nuevaHora: null, estado: 'pendiente' } : { nuevaFecha: fecha, nuevaHora: hora, estado: 'pendiente' });
      cerrar(); irA('dia', fecha); aviso(vuelve ? 'Volvió a su fecha original.' : 'Movida. Queda pendiente hasta que el cliente confirme.');
    };
  });
}

function formExtra(fecha) {
  const activos = D.clientes.filter((c) => c.activo).sort((a, b) => a.nombre.localeCompare(b.nombre));
  abrir(`<h2>Casa extra</h2><p class="muted">${esc(fDia(fecha))}. Solo este día; no cambia su horario.</p>
    <form novalidate>${activos.length ? `<label for="x-c">Cliente</label><select id="x-c" name="cliente">${activos.map((c) => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join('')}</select>` : '<p class="errores">Primero agrega un cliente en la pestaña Clientes.</p>'}
    <label for="x-h">Hora de llegada</label><input id="x-h" name="hora" type="time" value="09:00" step="900">
    <div class="errores" hidden></div><button class="btn full" style="margin-top:16px" ${activos.length ? '' : 'disabled'}>Agregar</button></form>`, (h) => {
    $('form', h).onsubmit = async (ev) => {
      ev.preventDefault();
      const hn = { id: nuevoId(), clienteId: campo(ev.target, 'cliente'), desde: fecha, hora: campo(ev.target, 'hora'), cadaSemanas: 0, hasta: null, flexible: false };
      const r = C.validarHorario(hn, D.horarios, hoy(), true);
      if (!r.errores.length) {
        const ch = C.choques(C.citasEnRango(D, fecha, fecha), fecha, hn.hora);
        if (ch.length) r.avisos.push(`A esa hora ya está ${ch.map((x) => x.cliente.nombre).join(', ')}. ¿Agregar de todas formas?`);
        if (C.enDiaLibre(D.diasLibres, fecha)) r.avisos.push('Ese día es libre para Bertha. ¿Agregar de todas formas?');
        avisoSemana(r, hn.clienteId, fecha);
      }
      if (!(await revisar(r, h))) return;
      await store.guardarHorario(hn); cerrar(); await recargar(); aviso('Casa agregada.');
    };
  });
}

// ---------- clientes ----------
const proximas = (id, n = 1) => C.citasEnRango(D, hoy(), C.sumarDias(hoy(), 120)).filter((c) => c.cliente.id === id && !['cancelada', 'hecha'].includes(c.estado)).slice(0, n);

function vClientes() {
  const q = st.buscar.toLowerCase();
  const lista = D.clientes.filter((c) => c.activo !== st.archivados && `${c.nombre} ${c.direccion}`.toLowerCase().includes(q)).sort((a, b) => a.nombre.localeCompare(b.nombre));
  vista.innerHTML = `<button class="btn full" id="nuevo" style="margin-bottom:12px">+ Nuevo cliente</button>
    <input id="q" type="search" aria-label="Buscar cliente" value="${esc(st.buscar)}" placeholder="Buscar por nombre o dirección" style="margin-bottom:12px">
    <div class="lista">${lista.map((c) => { const p = proximas(c.id)[0]; return `<button class="item" data-id="${esc(c.id)}"><span class="franja ${esc(c.dificultad)}"></span>
      <span class="sp"><strong>${esc(c.nombre)}</strong><br><span class="muted">${p ? `Próxima: ${esc(fCorta(p.fecha))}, ${esc(fHora(p.hora))}` : 'Sin próximas casas'}</span></span></button>`; }).join('') || '<p class="vacio">No hay clientes que coincidan.</p>'}</div>
    <button class="btn sec full" id="arch">${st.archivados ? 'Ver clientes activos' : 'Ver archivados'}</button>`;
  const q$ = $('#q');
  q$.oninput = () => { st.buscar = q$.value; const pos = q$.selectionStart; vClientes(); const n = $('#q'); n.focus(); n.setSelectionRange(pos, pos); };
  $('#nuevo').onclick = () => formCliente(null);
  $('#arch').onclick = () => { st.archivados = !st.archivados; render(); };
  $$('[data-id]').forEach((b) => (b.onclick = () => { st.tab = 'ficha'; st.clienteId = b.dataset.id; render(); scrollTo(0, 0); }));
}

function descHorario(h) {
  if (!h.cadaSemanas) return `Casa extra: ${C.formatoDia(h.desde, 'es')}, ${fHora(h.hora)}`;
  const dia = C.DIAS[C.diaSemana(h.desde)].toLowerCase();
  const cada = h.cadaSemanas === 1 ? 'Cada semana' : `Cada ${h.cadaSemanas} semanas`;
  return `${cada}, los ${dia}${dia.endsWith('s') ? '' : 's'} a las ${fHora(h.hora)}${h.flexible ? ' · flexible' : ' · día fijo'}${h.hasta ? ` · hasta el ${fCorta(h.hasta)}` : ''}`;
}

function vFicha() {
  const c = cliente(st.clienteId);
  if (!c) { st.tab = 'clientes'; return render(); }
  const tel = C.normalizarTelefono(c.telefono || '');
  const hs = D.horarios.filter((h) => h.clienteId === c.id && h.cadaSemanas && (!h.hasta || h.hasta >= hoy()));
  const prox = proximas(c.id, 4);
  vista.innerHTML = `<button class="btn sec" id="atras" style="margin-bottom:10px">‹ Clientes</button>
  <div class="card"><div class="row"><h2 style="font-size:26px">${esc(c.nombre)}</h2><span class="sp"></span><span class="chip ${esc(c.dificultad)}">${esc(C.DIFICULTADES[c.dificultad]?.nombre || '')}</span></div>
    ${c.activo ? '' : '<span class="tag cancelada">Archivado</span>'}
    <dl><dt>Teléfono</dt><dd>${tel ? `<a href="tel:${tel}">${esc(fTel(tel))}</a>` : esc(c.telefono || '—')}</dd>
    <dt>Dirección</dt><dd>${c.direccion ? `<a href="https://maps.apple.com/?q=${encodeURIComponent(c.direccion)}" target="_blank" rel="noopener">${esc(c.direccion)}</a>` : '—'}</dd>
    ${c.acceso ? `<dt>Acceso</dt><dd>${esc(c.acceso)}</dd>` : ''}${C.textoMascotas(c.mascotas) ? `<dt>Mascotas</dt><dd>${esc(C.textoMascotas(c.mascotas))}</dd>` : ''}
    ${c.pisos ? `<dt>Pisos</dt><dd>${esc(c.pisos)}</dd>` : ''}
    ${c.precio ? `<dt>Precio</dt><dd>${esc(c.precio)} $</dd>` : ''}
    <dt>Mensajes</dt><dd>${esc(C.IDIOMAS[c.idioma] || '—')}, por ${c.canal === 'whatsapp' ? 'WhatsApp' : 'Mensajes'}</dd>
    ${c.notas ? `<dt>Notas</dt><dd>${esc(c.notas)}</dd>` : ''}</dl>
    <button class="btn sec full" id="editar">Editar datos</button></div>
  <div class="card"><h3 style="font-size:18px;margin-bottom:6px">Cuándo va</h3>
    ${hs.map((h) => `<div style="border-top:1px solid var(--line);padding:10px 0"><div style="font-weight:600">${esc(descHorario(h))}</div>
      <div class="btns" style="margin-top:8px"><button class="btn sec" data-cambiar="${esc(h.id)}">Cambiar</button><button class="btn sec" data-terminar="${esc(h.id)}">Ya no va</button></div></div>`).join('') || '<p class="muted">Sin horario fijo.</p>'}
    ${c.activo ? '<button class="btn sec full" id="addh" style="margin-top:8px">+ Otro día</button>' : ''}</div>
  <div class="card"><h3 style="font-size:18px">Próximas casas</h3>
    ${prox.map((p) => `<button class="cita" data-dia="${p.fecha}"><span class="sp">${esc(fDia(p.fecha))}, ${esc(fHora(p.hora))}${p.estado === 'confirmada' ? ' <span class="tag confirmada">Confirmada</span>' : ''}${p.movida ? ' <span class="tag">Movida</span>' : ''}</span></button>`).join('') || '<p class="muted">Ninguna.</p>'}</div>
  <button class="btn ${c.activo ? 'peligro' : 'sec'} full" id="archivar">${c.activo ? 'Archivar cliente' : 'Reactivar cliente'}</button>`;
  $('#atras').onclick = () => { st.tab = 'clientes'; render(); };
  $('#editar').onclick = () => formCliente(c);
  $('#archivar').onclick = async () => {
    if (c.activo && !(await preguntar(`¿Archivar a ${c.nombre}? Sus próximas casas salen del calendario. Su historial se guarda y se puede reactivar.`, 'Archivar'))) return;
    const nc = { ...c, activo: !c.activo };
    const ok = await conConflicto(() => store.guardarCliente(nc), () => store.guardarCliente(nc, { forzar: true }), `los datos de ${c.nombre}`);
    await recargar(); if (ok) aviso(c.activo ? 'Cliente archivado.' : 'Cliente reactivado.');
  };
  $('#addh') && ($('#addh').onclick = () => formHorario(c));
  $$('[data-cambiar]').forEach((b) => (b.onclick = () => formHorario(c, D.horarios.find((h) => h.id === b.dataset.cambiar))));
  $$('[data-terminar]').forEach((b) => (b.onclick = () => formTerminar(D.horarios.find((h) => h.id === b.dataset.terminar))));
  $$('[data-dia]').forEach((b) => (b.onclick = () => { st.tab = 'agenda'; irA('dia', b.dataset.dia); }));
}

/** Campos del horario: día (L–V), hora, cada cuánto, fijo/flexible y primera visita. */
function camposHorario(h = {}) {
  const dia = h.desde ? C.diaSemana(h.desde) : '';
  return `<fieldset><legend>Día</legend>${opciones('dia', DIAS_LV, dia)}</fieldset>
    <label for="h-h">Hora de llegada</label><input id="h-h" name="hora" type="time" value="${esc(h.hora || '09:00')}" step="900">
    <fieldset><legend>¿Cada cuánto?</legend>${opciones('cada', CADA.map(([v, t]) => [v, t, t === 'Cada semana' ? t : `Cada ${v} semanas`]), h.cadaSemanas || 1)}</fieldset>
    <fieldset><legend>¿Se puede cambiar de día?</legend>${opciones('flexible', [['no', 'Día fijo'], ['si', 'Flexible']], h.flexible ? 'si' : 'no')}</fieldset>
    <label for="h-f">Primera visita</label><input id="h-f" name="desde" type="date" value="${esc(h.desde || '')}" min="${hoy()}">
    <p class="muted" style="margin:4px 0 0" id="h-nota">Elige el día y te propongo la fecha.</p>`;
}
function enlazarHorario(raiz) {
  const nota = $('#h-nota', raiz), f = $('#h-f', raiz);
  const sugerir = () => {
    const d = Number(raiz.querySelector('input[name=dia]').value);
    if (!d) return;
    if (!f.value || C.diaSemana(f.value) !== d) f.value = C.primeraFechaDesde(C.sumarDias(hoy(), 1), d);
    const cada = Number(raiz.querySelector('input[name=cada]').value);
    nota.textContent = cada > 1 ? `Desde esa fecha se cuentan las ${cada} semanas.` : '';
  };
  enlazarOpciones(raiz, sugerir); f.onchange = sugerir; sugerir();
}
function leerHorario(form, base) {
  return { ...base, desde: campo(form, 'desde'), hora: campo(form, 'hora'), cadaSemanas: Number(campo(form, 'cada')), flexible: campo(form, 'flexible') === 'si', hasta: null };
}
/** Aviso si el cliente ya tiene otra casa esa semana. */
function avisoSemana(r, clienteId, fecha, ignorar) {
  const ya = C.citasMismaSemana(C.citasEnRango(D, C.lunesDe(fecha), C.sumarDias(C.lunesDe(fecha), 6)), clienteId, fecha, ignorar);
  if (ya.length) r.avisos.push(`Este cliente ya tiene casa esa semana (${ya.map((x) => `${C.formatoDia(x.fecha, 'es')}`).join(', ')}). Una casa normalmente no se hace dos veces la misma semana. ¿Agregar de todas formas?`);
}
async function validarYGuardarHorario(hn, raiz, otros, ignorar) {
  const r = { errores: [], avisos: [] };
  if (!hn.desde) r.errores.push('Elige el día.');
  else Object.assign(r, C.validarHorario(hn, otros, hoy(), true));
  if (!r.errores.length) {
    const ch = C.choques(C.citasEnRango(D, hn.desde, hn.desde), hn.desde, hn.hora);
    if (ch.length) r.avisos.push(`El ${C.formatoDia(hn.desde, 'es')} a esa hora ya está ${ch.map((x) => x.cliente.nombre).join(', ')}. ¿Guardar de todas formas?`);
    avisoSemana(r, hn.clienteId, hn.desde, ignorar);
  }
  return revisar(r, raiz);
}

/** Mascotas: un contador por tipo, sin límite práctico, y un resumen arriba. */
function camposMascotas(v) {
  const m = C.leerMascotas(v);
  const fila = (k, lab) => `<div class="cont"><span>${lab}</span><button type="button" data-c="${k}" data-d="-1" aria-label="Quitar ${lab.toLowerCase()}">−</button><output data-o="${k}">${m[k]}</output><button type="button" data-c="${k}" data-d="1" aria-label="Agregar ${lab.toLowerCase()}">+</button><input type="hidden" name="m_${k}" value="${m[k]}"></div>`;
  return `<fieldset class="mascotas"><legend>Mascotas en la casa</legend><p class="resumen" data-res></p>
    ${fila('perros', 'Perros')}${fila('gatos', 'Gatos')}${fila('otras', 'Otras')}
    <div data-otra ${m.otras ? '' : 'hidden'}><label for="f-m_otra">¿Qué animal?</label><input id="f-m_otra" name="m_otra" type="text" value="${esc(m.otra)}" placeholder="Ej.: conejo, pájaro, peces" autocomplete="off"></div></fieldset>`;
}
function enlazarMascotas(raiz) {
  const res = $('[data-res]', raiz); if (!res) return;
  const leer = () => ({ perros: $('[name=m_perros]', raiz).value, gatos: $('[name=m_gatos]', raiz).value, otras: $('[name=m_otras]', raiz).value, otra: $('[name=m_otra]', raiz).value });
  const pintar = () => {
    const m = leer();
    $('[data-otra]', raiz).hidden = !Number(m.otras);
    $$('[data-c][data-d="-1"]', raiz).forEach((b) => (b.disabled = !Number($(`[name=m_${b.dataset.c}]`, raiz).value)));
    res.textContent = C.textoMascotas(C.guardarMascotas(m)) || 'Sin mascotas';
  };
  $$('[data-c]', raiz).forEach((b) => (b.onclick = () => {
    const k = b.dataset.c, inp = $(`[name=m_${k}]`, raiz);
    const v = Math.min(30, Math.max(0, Number(inp.value) + Number(b.dataset.d)));
    inp.value = v; $(`[data-o=${k}]`, raiz).textContent = v; pintar();
    if (k === 'otras' && v === 1 && Number(b.dataset.d) > 0) $('#f-m_otra', raiz).focus();
  }));
  $('#f-m_otra', raiz).oninput = pintar;
  pintar();
}

function formCliente(c) {
  const n = !c; c = c || { idioma: 'fr', canal: 'sms', dificultad: 'mediana', activo: true };
  const t = (name, lab, type = 'text', extra = '') => `<label for="f-${name}">${lab}</label><input id="f-${name}" name="${name}" type="${type}" value="${esc(c[name] ?? '')}" ${extra}>`;
  abrir(`<h2>${n ? 'Nuevo cliente' : 'Editar datos'}</h2><form novalidate>
    ${t('nombre', 'Nombre', 'text', 'autocomplete="off"')}${t('telefono', 'Teléfono', 'tel', 'inputmode="tel"')}${t('direccion', 'Dirección')}
    <fieldset><legend>Dificultad</legend>${opciones('dificultad', [['facil', 'Fácil'], ['mediana', 'Mediana'], ['dificil', 'Difícil']], c.dificultad)}</fieldset>
    ${n ? `<h3 style="font-size:18px;margin-top:20px">Cuándo va</h3>${camposHorario()}<h3 style="font-size:18px;margin-top:20px">Más datos</h3>` : ''}
    <fieldset><legend>Idioma de los mensajes</legend>${opciones('idioma', [['fr', 'Francés'], ['en', 'Inglés'], ['es', 'Español']], c.idioma)}</fieldset>
    <fieldset><legend>Le escribe por</legend>${opciones('canal', [['sms', 'Mensajes'], ['whatsapp', 'WhatsApp']], c.canal)}</fieldset>
    ${t('pisos', 'Pisos', 'number', 'min="1" step="1" inputmode="numeric"')}${t('precio', 'Precio por casa ($)', 'number', 'min="0" step="1" inputmode="decimal"')}
    ${t('acceso', 'Código o llave')}
    ${camposMascotas(c.mascotas)}
    <label for="f-notas">Notas</label><textarea id="f-notas" name="notas" rows="3">${esc(c.notas || '')}</textarea>
    <div class="errores" hidden></div><button class="btn full" style="margin-top:16px">Guardar</button></form>`, (h) => {
    if (n) enlazarHorario(h); else enlazarOpciones(h);
    enlazarMascotas(h);
    $('form', h).onsubmit = async (ev) => {
      ev.preventDefault();
      const f = ev.target;
      const nuevo = { ...c, id: c.id || nuevoId() };
      for (const k of ['nombre', 'telefono', 'direccion', 'idioma', 'canal', 'dificultad', 'pisos', 'precio', 'acceso', 'notas']) nuevo[k] = campo(f, k);
      nuevo.mascotas = C.guardarMascotas({ perros: campo(f, 'm_perros'), gatos: campo(f, 'm_gatos'), otras: campo(f, 'm_otras'), otra: campo(f, 'm_otra') });
      if (!(await revisar(C.validarCliente(nuevo), h))) return;
      let hn = null;
      if (n) {
        hn = leerHorario(f, { id: nuevoId(), clienteId: nuevo.id });
        if (!(await validarYGuardarHorario(hn, h, D.horarios))) return;
      }
      nuevo.telefono = C.normalizarTelefono(nuevo.telefono);
      nuevo.pisos = nuevo.pisos ? Number(nuevo.pisos) : '';
      nuevo.precio = nuevo.precio ? Number(nuevo.precio) : '';
      const ok = await conConflicto(() => store.guardarCliente(nuevo), () => store.guardarCliente(nuevo, { forzar: true }), `los datos de ${nuevo.nombre}`);
      if (ok && hn) await store.guardarHorario(hn);
      cerrar(); st.tab = 'ficha'; st.clienteId = nuevo.id; await recargar(); if (ok) aviso('Cliente guardado.');
    };
  });
}

/** Agregar otro día (actual = null) o cambiar un horario a partir de la primera visita nueva. */
function formHorario(cl, actual = null) {
  abrir(`<h2>${actual ? 'Cambiar' : 'Otro día'}</h2><p class="muted">${esc(cl.nombre)}${actual ? ` · ahora: ${esc(descHorario(actual))}` : ''}</p>
    <form novalidate>${camposHorario(actual ? { ...actual, desde: '' } : {})}
    ${actual ? '<p class="muted">Las casas antes de la primera visita nueva siguen como estaban.</p>' : ''}
    <div class="errores" hidden></div><button class="btn full" style="margin-top:16px">Guardar</button></form>`, (h) => {
    enlazarHorario(h);
    $('form', h).onsubmit = async (ev) => {
      ev.preventDefault();
      let hn = leerHorario(ev.target, { id: nuevoId(), clienteId: cl.id });
      const otros = D.horarios.filter((x) => !actual || x.id !== actual.id);
      let plan = null;
      if (actual && C.esFecha(hn.desde)) {
        plan = C.planCambioHorario(actual, hn, D.estados);
        hn = plan.nuevo;
        if (plan.corrido && !(await preguntar(`Esta semana ya se hizo la casa con el horario anterior. El nuevo empieza el ${C.formatoDia(hn.desde, 'es')}. ¿Continuar?`, 'Continuar'))) return;
      }
      // al cambiar, las casas del horario anterior no cuentan como "otra casa en la semana"
      if (!(await validarYGuardarHorario(hn, h, otros, (c) => !!actual && c.horarioId === actual.id))) return;
      if (plan) await store.guardarHorario(plan.cerrado);
      await store.guardarHorario(hn); cerrar(); await recargar(); aviso(actual ? `Cambiado desde el ${C.formatoDia(hn.desde, 'es')}.` : 'Día agregado.');
    };
  });
}

function formTerminar(hr) {
  const c = cliente(hr.clienteId);
  abrir(`<h2>Ya no va</h2><p class="muted">${esc(c.nombre)} · ${esc(descHorario(hr))}</p><form novalidate>
    <label for="t-f">Última casa</label><input id="t-f" name="hasta" type="date" value="${hoy()}" min="${C.sumarDias(hr.desde, -1)}">
    <p class="muted">Después de esa fecha no aparecen más casas de este horario. Si el cliente ya no viene nunca, mejor archívalo.</p>
    <div class="errores" hidden></div><button class="btn peligro full" style="margin-top:12px">Confirmar</button></form>`, (h) => {
    $('form', h).onsubmit = async (ev) => {
      ev.preventDefault();
      const hasta = campo(ev.target, 'hasta');
      if (!C.esFecha(hasta)) { await revisar({ errores: ['Fecha no válida.'], avisos: [] }, h); return; }
      await store.guardarHorario({ ...hr, hasta }); cerrar(); await recargar(); aviso('Listo.');
    };
  });
}

// ---------- ajustes ----------
function vAjustes() {
  const libres = [...D.diasLibres].sort((a, b) => a.desde.localeCompare(b.desde)).filter((d) => d.hasta >= hoy());
  vista.innerHTML = `<div class="card"><h3 style="font-size:18px">Días libres de Bertha</h3>
    <p class="muted">Las casas de esos días no se cancelan solas: quedan marcadas para que Bertha hable con cada cliente.</p>
    ${libres.map((d) => { const n = C.citasEnRango(D, d.desde, d.hasta).filter((x) => x.estado !== 'cancelada').length;
      return `<div class="row" style="border-top:1px solid var(--line);padding:10px 0"><span class="sp"><strong>${esc(fCorta(d.desde))}${d.hasta !== d.desde ? ' – ' + esc(fCorta(d.hasta)) : ''}</strong>${d.motivo ? ' · ' + esc(d.motivo) : ''}<br><span class="muted">${n ? `${pluralCasas(n)} por revisar` : 'Sin casas'}</span></span>
        ${n ? `<button class="btn sec" data-ver="${d.desde}">Ver</button>` : ''}<button class="btn sec" data-borrar="${esc(d.id)}">Quitar</button></div>`; }).join('') || '<p class="muted">Ninguno.</p>'}
    <button class="btn full" id="addl" style="margin-top:8px">+ Días libres</button></div>
  <div class="card"><h3 style="font-size:18px">Recordatorios</h3><p class="muted">Llegan en la fase 2: avisos a las 8 a. m. y 8 p. m., y el resumen al terminar la semana.</p></div>
  ${DEMO ? `<div class="card"><h3 style="font-size:18px">Datos</h3><p class="muted">Modo de prueba: los clientes son ficticios y se guardan solo en este teléfono.</p>
    <button class="btn peligro full" id="reset">Volver a los datos de prueba</button></div>` : `<div class="card"><h3 style="font-size:18px">Cuenta</h3><p class="muted">Sesión iniciada como ${esc(st.email || '')}.</p>

    <button class="btn sec full" id="salir">Cerrar sesión</button>
    <button class="btn peligro full" id="salirtodo" style="margin-top:8px">Cerrar sesión en todos los dispositivos</button>
    <p class="muted" style="margin-bottom:0">Útil si se pierde un teléfono: cierra tu sesión en todos lados. Para quitarle el acceso a otra persona, Diego la saca de la lista de miembros en Supabase.</p></div>
  ${S?.passkeyDisponible() ? '<div class="card"><h3 style="font-size:18px">Face ID</h3><div id="pk"><p class="muted">Revisando…</p></div></div>' : ''}
  <div class="card"><h3 style="font-size:18px">Respaldo</h3><p class="muted">Descarga una copia de todos los datos a este teléfono.</p>
    <div class="btns"><button class="btn sec" id="resjson">Copia completa</button><button class="btn sec" id="rescsv">Clientes (Excel)</button></div></div>`}`;
  $('#addl').onclick = formDiaLibre;
  $$('[data-ver]').forEach((b) => (b.onclick = () => { st.tab = 'agenda'; irA('dia', b.dataset.ver); }));
  $$('[data-borrar]').forEach((b) => (b.onclick = async () => { if (await preguntar('¿Quitar estos días libres?', 'Quitar')) { await store.borrarDiaLibre(b.dataset.borrar); await recargar(); } }));
  if ($('#pk')) seccionFaceID();
  $('#salir') && ($('#salir').onclick = async () => { if (await preguntar('¿Cerrar sesión en este teléfono?', 'Cerrar sesión')) { borrarCopias(); await S.salir(); location.reload(); } });
  $('#salirtodo') && ($('#salirtodo').onclick = async () => { if (await preguntar('Se cerrará tu sesión en todos los teléfonos y navegadores, incluido este.', 'Cerrar en todos')) { borrarCopias(); await S.salir(true); location.reload(); } });
  $('#resjson') && ($('#resjson').onclick = () => descargar(`bij-respaldo-${hoy()}.json`, JSON.stringify(D, null, 2), 'application/json'));
  $('#rescsv') && ($('#rescsv').onclick = () => {
    const cols = ['nombre', 'telefono', 'direccion', 'acceso', 'mascotas', 'precio', 'idioma', 'canal', 'dificultad', 'pisos', 'activo', 'notas'];
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    descargar(`bij-clientes-${hoy()}.csv`, '\ufeff' + [cols.join(','), ...D.clientes.map((c) => cols.map((k) => q(k === 'mascotas' ? C.textoMascotas(c[k]) : c[k])).join(','))].join('\n'), 'text/csv');
  });
  $('#reset') && ($('#reset').onclick = async () => { if (await preguntar('Se borran todos los cambios y vuelven los clientes de prueba.', 'Borrar y reiniciar')) { await store.reiniciar(); st.ref = hoy(); await recargar(); aviso('Datos de prueba restablecidos.'); } });
}

const fCortaIso = (iso) => (iso ? `${fCorta(iso.slice(0, 10))} ${iso.slice(0, 4)}` : '—');
/** Estado del Face ID: si este teléfono ya lo usa no ofrece activarlo otra vez; lista y permite quitar los registrados. */
async function seccionFaceID() {
  const caja = $('#pk'); if (!caja) return;
  let lista = [];
  try { lista = await S.listarPasskeys(); } catch { caja.innerHTML = '<p class="muted">No se pudo revisar ahora (sin conexión).</p>'; return; }
  if (!lista.length) S.olvidarPasskeyLocal();
  const aqui = S.usaPasskey?.();
  caja.innerHTML = `${aqui ? '<p style="margin:4px 0 10px"><strong>✓ Activo en este teléfono.</strong> Entra con el botón de Face ID.</p>'
      : lista.length ? '<p class="muted">Tienes Face ID en otro dispositivo. Si en este teléfono ya entras con Face ID, no hace falta activarlo otra vez.</p><button class="btn sec full" id="regfaceid">Activar también en este teléfono</button>'
        : '<button class="btn full" id="regfaceid">Activar Face ID en este teléfono</button><p class="muted" style="margin-bottom:0">La contraseña sigue funcionando como respaldo.</p>'}
    ${lista.length ? `<p class="muted" style="margin:12px 0 4px">Registrados (${lista.length}):</p>${lista.map((k) => `<div class="row" style="border-top:1px solid var(--line);padding:8px 0"><span class="sp">${esc(k.friendly_name || 'Passkey')}<br><span class="muted">Creado ${esc(fCortaIso(k.created_at))} · último uso ${esc(fCortaIso(k.last_used_at))}</span></span><button class="btn sec chico" data-pk="${esc(k.id)}">Quitar</button></div>`).join('')}` : ''}`;
  $('#regfaceid') && ($('#regfaceid').onclick = async () => {
    try { await S.registrarPasskey(); aviso('Face ID activado.'); seccionFaceID(); }
    catch (e) { aviso(/excluded|already|registered|InvalidState/i.test(e.message) ? 'Este teléfono ya tiene Face ID activado.' : /abort|cancel|not allowed/i.test(e.message) ? 'Se canceló la activación.' : `No se pudo activar: ${e.message}`); seccionFaceID(); }
  });
  $$('[data-pk]', caja).forEach((b) => (b.onclick = async () => {
    if (!(await preguntar('¿Quitar este Face ID? Quien lo use tendrá que entrar con correo y contraseña.', 'Quitar'))) return;
    await S.borrarPasskey(b.dataset.pk); aviso('Face ID quitado.'); seccionFaceID();
  }));
}

function descargar(nombre, texto, tipo) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([texto], { type: tipo })); a.download = nombre;
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  aviso('Respaldo descargado.');
}

function formDiaLibre() {
  abrir(`<h2>Días libres</h2><form novalidate>
    <label for="l-d">Desde</label><input id="l-d" name="desde" type="date" value="${hoy()}" min="${hoy()}">
    <label for="l-h">Hasta</label><input id="l-h" name="hasta" type="date" value="${hoy()}" min="${hoy()}">
    <label for="l-m">Motivo (opcional)</label><input id="l-m" name="motivo" placeholder="Vacaciones, cita médica…">
    <div class="errores" hidden></div><button class="btn full" style="margin-top:16px">Guardar</button></form>`, (h) => {
    $('#l-d', h).onchange = (e) => { const hh = $('#l-h', h); if (hh.value < e.target.value) hh.value = e.target.value; };
    $('form', h).onsubmit = async (ev) => {
      ev.preventDefault();
      const dl = { id: nuevoId(), desde: campo(ev.target, 'desde'), hasta: campo(ev.target, 'hasta'), motivo: campo(ev.target, 'motivo') };
      if (!(await revisar(C.validarDiaLibre(dl, hoy()), h))) return;
      await store.guardarDiaLibre(dl); cerrar(); await recargar();
      const n = C.citasEnRango(D, dl.desde, dl.hasta).filter((x) => x.estado !== 'cancelada').length;
      aviso(n ? `Hay ${pluralCasas(n)} en esos días: habla con cada cliente.` : 'Días libres guardados.');
    };
  });
}

// ---------- inicio y sesión ----------
const ICONO_CARA = `<svg class="cara" viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
  <path d="M6 15V10a4 4 0 0 1 4-4h5M33 6h5a4 4 0 0 1 4 4v5M42 33v5a4 4 0 0 1-4 4h-5M15 42h-5a4 4 0 0 1-4-4v-5"/>
  <path d="M17 18v4M31 18v4M25 18v8h-2M18 31c3.5 3 8.5 3 12 0"/></svg>`;
function vAcceso(modo = 'entrar', msg = '') {
  $('nav.tabs').hidden = true; $('#seccion').textContent = '';
  const t = { entrar: 'Entrar', crear: 'Crear cuenta', recuperar: 'Recuperar contraseña', nueva: 'Nueva contraseña' }[modo];
  const conCara = modo === 'entrar' && S.passkeyDisponible?.();
  const ocultarForm = conCara && S.usaPasskey?.() && !msg;
  vista.innerHTML = `<div class="card" style="margin-top:24px"><h2 style="font-size:26px;margin-bottom:4px">${t}</h2>
    <p class="muted">${modo === 'crear' ? 'Usa el correo autorizado. Te llegará un correo para verificarlo.' : modo === 'recuperar' ? 'Te enviamos un enlace para crear una contraseña nueva.' : modo === 'nueva' ? 'Escribe tu contraseña nueva.' : 'Agenda de Multiservices BIJ.'}</p>
    ${msg ? `<p class="card" style="background:var(--bg)">${esc(msg)}</p>` : ''}
    ${conCara ? `<button class="btn full faceid" id="faceid">${ICONO_CARA}<span>Entrar con Face ID</span></button>
      ${ocultarForm ? '<button class="btn sec full" id="verform" style="margin-top:10px">Usar correo y contraseña</button>' : '<p class="muted" style="text-align:center;margin:12px 0 0">o con tu correo y contraseña</p>'}` : ''}
    <form novalidate ${ocultarForm ? 'hidden' : ''}>${modo !== 'nueva' ? `<label for="a-e">Correo</label><input id="a-e" name="email" type="email" autocomplete="email" inputmode="email" required>` : ''}
    ${modo !== 'recuperar' ? `<label for="a-p">Contraseña</label><input id="a-p" name="password" type="password" autocomplete="${modo === 'entrar' ? 'current-password' : 'new-password'}" minlength="8" required>` : ''}
    <div class="errores" hidden></div><button class="btn ${conCara ? 'sec' : ''} full" style="margin-top:16px">${modo === 'recuperar' ? 'Enviar enlace' : t}</button></form>
    ${modo === 'entrar' ? `<div class="btns" style="margin-top:10px" ${ocultarForm ? 'hidden' : ''} id="extras"><button class="btn sec" data-m="crear">Crear cuenta</button><button class="btn sec" data-m="recuperar">Olvidé mi contraseña</button></div>` : modo !== 'nueva' ? '<button class="btn sec full" style="margin-top:10px" data-m="entrar">Volver</button>' : ''}</div>`;
  $$('[data-m]').forEach((b) => (b.onclick = () => vAcceso(b.dataset.m)));
  $('#verform') && ($('#verform').onclick = () => { $('form').hidden = false; $('#extras').hidden = false; $('#verform').hidden = true; $('#a-e').focus(); });
  $('#faceid') && ($('#faceid').onclick = async () => {
    const b = $('#faceid'); if (b.disabled) return; // evita dos solicitudes seguidas
    b.disabled = true; const txt = b.querySelector('span').textContent; b.querySelector('span').textContent = 'Esperando Face ID…';
    try { await S.entrarConPasskey(); await entrarApp(); }
    catch (e) {
      b.disabled = false; b.querySelector('span').textContent = txt;
      if ($('form').hidden) { $('form').hidden = false; $('#extras').hidden = false; $('#verform') && ($('#verform').hidden = true); }
      await revisar({ errores: [/abort|cancel|not allowed/i.test(e.message) ? 'Se canceló Face ID. Puedes intentarlo de nuevo o entrar con tu correo y contraseña.' : `No se pudo entrar con Face ID: ${e.message}. Usa tu correo y contraseña.`], avisos: [] }, vista);
    }
  });
  $('form').onsubmit = async (ev) => {
    ev.preventDefault();
    const email = campo(ev.target, 'email'), pass = ev.target.elements.password?.value || '';
    const errores = [];
    if (modo !== 'nueva' && !/^\S+@\S+\.\S+$/.test(email)) errores.push('Escribe un correo válido.');
    if (modo !== 'recuperar' && pass.length < 8) errores.push('La contraseña debe tener al menos 8 caracteres.');
    if (!(await revisar({ errores, avisos: [] }, vista))) return;
    const btn = $('form button', vista); btn.disabled = true;
    try {
      if (modo === 'entrar') { await S.entrar(email, pass); await entrarApp(); }
      else if (modo === 'crear') { await S.crearCuenta(email, pass); vAcceso('entrar', 'Listo. Revisa tu correo y toca el enlace de verificación; después entra aquí.'); }
      else if (modo === 'recuperar') { await S.recuperar(email); vAcceso('entrar', 'Si el correo existe, te llegó un enlace para crear una contraseña nueva.'); }
      else { await S.nuevaClave(pass); history.replaceState(null, '', location.pathname); await entrarApp(); aviso('Contraseña actualizada.'); }
    } catch (e) {
      btn.disabled = false;
      const m = /invalid login/i.test(e.message) ? 'Correo o contraseña incorrectos.' : /not confirmed/i.test(e.message) ? 'Primero verifica tu correo con el enlace que te llegó.' : e.message;
      await revisar({ errores: [m], avisos: [] }, vista);
    }
  };
}
async function entrarApp() {
  const s = await S.sesionActual();
  if (!s) return vAcceso();
  st.email = s.user.email;
  let miembro;
  try { miembro = await S.esMiembro(); }
  catch { if (leerCopia()) miembro = true; else { vista.innerHTML = '<div class="card" style="margin-top:24px"><h3>Sin conexión</h3><p class="muted">Conéctate a internet para entrar la primera vez.</p><button class="btn full" id="reint2">Reintentar</button></div>'; $('#reint2').onclick = entrarApp; return; } }
  if (!miembro) {
    vista.innerHTML = `<div class="card" style="margin-top:24px"><h2>Sin acceso</h2><p class="muted">La cuenta ${esc(st.email)} no está autorizada para ver la agenda. Pídele a Diego que la agregue.</p><button class="btn sec full" id="salir2">Cerrar sesión</button></div>`;
    $('#salir2').onclick = async () => { borrarCopias(); await S.salir(); location.reload(); };
    return;
  }
  store = new S.SupabaseStore();
  $('nav.tabs').hidden = false;
  await recargar();
}
async function iniciar() {
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claude|usercontent/.test(location.hostname)) navigator.serviceWorker.register('./sw.js').catch(() => {});
  if (DEMO) { store = new DemoStore(); return recargar(); }
  $('#modo').hidden = true;
  try { S = await import('./supa.js?v=7'); }
  catch { vista.innerHTML = '<div class="card"><h3>Sin conexión</h3><p class="muted">No se pudo cargar la app. Revisa internet y vuelve a abrirla.</p></div>'; return; }
  let recuperando = location.hash.includes('type=recovery');
  S.alCambiarSesion((ev) => { if (ev === 'PASSWORD_RECOVERY') { recuperando = true; vAcceso('nueva'); } });
  await new Promise((r) => setTimeout(r, 50));
  if (recuperando) return vAcceso('nueva');
  if (await S.sesionActual()) await entrarApp(); else vAcceso();
}
iniciar();
