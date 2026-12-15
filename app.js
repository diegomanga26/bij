import * as C from './core.js?v=13';
import { DemoStore, nuevoId } from './store.js?v=13';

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
/** Burbujas del logo que suben desde un punto (al marcar hecha). */
function burbujas(r, n = 7) {
  if (!r || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < n; i++) {
    const b = document.createElement('span'), t = 8 + Math.random() * 14;
    b.className = 'burbuja-fx';
    Object.assign(b.style, { width: `${t}px`, height: `${t}px`, left: `${r.left + r.width * (0.15 + Math.random() * 0.7) - t / 2}px`, top: `${r.top + r.height * (0.3 + Math.random() * 0.4) - t / 2}px`, animationDelay: `${Math.random() * 0.25}s` });
    b.style.setProperty('--dx', `${Math.random() * 40 - 20}px`); b.style.setProperty('--dy', `${-(50 + Math.random() * 90)}px`);
    document.body.append(b); setTimeout(() => b.remove(), 1400);
  }
}
/** Jalar hacia abajo para recargar: el encabezado se estira y la casa se dibuja; al soltar suben las burbujas. */
(() => {
  const t = document.getElementById('tirar'); if (!t) return;
  const UMBRAL = 70; let y0 = null, h = 0, ocupado = false;
  const poner = (v) => { h = v; t.style.height = `${v}px`; t.style.setProperty('--p', Math.min(1, v / UMBRAL)); t.toggleAttribute('data-listo', v >= UMBRAL); };
  document.addEventListener('touchstart', (e) => { if (ocupado || !store || hoja.open || window.scrollY > 0 || e.touches.length > 1) return; y0 = e.touches[0].clientY; t.classList.remove('suelta'); }, { passive: true });
  document.addEventListener('touchmove', (e) => {
    if (y0 === null) return;
    const dy = e.touches[0].clientY - y0;
    if (dy <= 0 || window.scrollY > 0) { if (h) poner(0); return; }
    e.preventDefault(); poner(Math.min(110, dy * 0.5));
  }, { passive: false });
  document.addEventListener('touchend', async () => {
    if (y0 === null) return; y0 = null; t.classList.add('suelta');
    if (h < UMBRAL) { poner(0); return; }
    ocupado = true; poner(UMBRAL); t.classList.add('cargando');
    const ini = Date.now();
    try { await recargar(); } finally {
      await new Promise((r) => setTimeout(r, Math.max(0, 800 - (Date.now() - ini))));
      t.classList.remove('cargando'); poner(0); ocupado = false;
    }
  });
})();
window.addEventListener('unhandledrejection', (e) => { aviso(!navigator.onLine || st.sinRed ? 'Sin conexión: el cambio no se guardó. Inténtalo cuando vuelva la señal.' : `No se pudo guardar: ${e.reason?.message || 'error de conexión'}. Intenta de nuevo.`); });
window.addEventListener('online', () => { if (store) recargar(); });
document.addEventListener('visibilitychange', () => { if (store && document.visibilityState === 'visible' && !hoja.open) recargar(); });

function aviso(msg) {
  let t = $('#toast');
  if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); Object.assign(t.style, { position: 'fixed', left: '50%', top: 'calc(76px + env(safe-area-inset-top))', transform: 'translateX(-50%)', background: '#22313F', color: '#fff', padding: '10px 16px', borderRadius: '12px', zIndex: 50, maxWidth: '90vw', textAlign: 'center' }); document.body.append(t); }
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
/* Tiempo real: si otra persona cambia algo, la agenda se actualiza sola. Si hay un formulario abierto, espera a que se cierre. */
let pendienteVivo = false, tVivo = null, dejarVivo = null;
function enVivo() {
  if (DEMO || dejarVivo) return;
  dejarVivo = S.escucharCambios(() => {
    clearTimeout(tVivo);
    tVivo = setTimeout(() => { if (hoja.open) pendienteVivo = true; else recargar(); }, 600);
  });
}
hoja.addEventListener('close', () => { if (pendienteVivo) { pendienteVivo = false; recargar(); } });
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
const hechasDe = (h, t) => `${h} de ${t} ${t === 1 ? 'hecha' : 'hechas'}`;
const nPuntos = (n) => `${n} ${n === 1 ? 'punto' : 'puntos'}`;
const faltan = (n) => (n === 1 ? 'Falta 1' : `Faltan ${n}`);
const textoEstado = (r) => r.estado === 'completo' ? 'Completado' : r.estado === 'atrasado' ? `${faltan(r.total - r.hechas)} por marcar` : r.total ? hechasDe(r.hechas, r.total) : 'Sin casas';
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
    <p class="muted" style="text-align:center;margin-top:6px">${pluralCasas(delMes.length)} este mes · ${((n) => `${n} ${n === 1 ? 'hecha' : 'hechas'}`)(delMes.filter((c) => c.estado === 'hecha').length)}</p>`,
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
    <div class="card ${S.completa ? 'okcard' : ''}"><div class="row"><strong>${S.completa ? 'Semana completada' : `${S.hechas} de ${pluralCasas(S.total)} ${S.total === 1 ? 'hecha' : 'hechas'}`}</strong><span class="sp"></span>${S.completa ? icono('check', 'grande') : ''}</div>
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
    ${r.total ? `<div class="card"><div class="row"><strong>Carga del día</strong><span class="sp"></span><span class="muted">${pluralCasas(r.total)} · ${nPuntos(puntosCarga(r.act))}</span></div>${barraCarga(r.act)}<p class="muted" style="margin:6px 0 0">Fácil 1 · Mediana 2 · Difícil 3 puntos</p></div>` : ''}
    ${r.estado === 'completo' ? `<div class="card okcard"><div class="row">${icono('check', 'grande')}<span class="sp"><strong style="font-size:18px">Día completado</strong><br><span>${r.total === 1 ? '1 casa hecha' : `${r.total} casas hechas`}</span></span></div></div>`
      : r.total ? `<div class="card"><div class="row"><strong>${r.estado === 'atrasado' ? `${faltan(r.total - r.hechas)} por marcar` : `${faltan(r.total - r.hechas)} de ${r.total}`}</strong><span class="sp"></span><span class="muted">${r.hechas} ${r.hechas === 1 ? 'hecha' : 'hechas'}</span></div><span class="barra"><i style="width:${Math.round((r.hechas / r.total) * 100)}%"></i></span></div>` : ''}
    ${orden.map(tarjetaCasa).join('') || `<p class="vacio">${dom ? 'Domingo: no se trabaja.' : 'Sin casas este día.'}</p>`}
    ${dom ? '' : '<button class="btn sec full" id="extra">+ Casa extra este día</button>'}`,
    enlazar: () => {
      enlazarNav((d) => { let n = C.sumarDias(f, d); if (C.diaSemana(n) === 0) n = C.sumarDias(n, d); return n; });
      $('#extra') && ($('#extra').onclick = () => formExtra(f));
      $$('.casa').forEach((card) => $$('[data-a]', card).forEach((b) => (b.onclick = () => accion(b.dataset.a, citaPorId(card.dataset.id, card.dataset.f), b))));
    },
  };
}

async function accion(a, c, boton) {
  if (!c) return;
  if (a === 'hecha') {
    const r = boton?.getBoundingClientRect();
    await cambiarEstado(c, { estado: 'hecha', hechaEn: ahoraLocal() }); render();
    burbujas(r);
    const delDia = C.citasEnRango(D, c.fecha, c.fecha).filter((x) => x.estado !== 'cancelada');
    if (delDia.length && delDia.every((x) => x.estado === 'hecha')) setTimeout(() => burbujas({ left: innerWidth * 0.15, top: innerHeight * 0.35, width: innerWidth * 0.7, height: innerHeight * 0.3 }, 18), 250);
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
  if (c.estado === 'confirmada') op.push(['desconfirmar', 'Quitar confirmación']);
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
      desconfirmar: async () => { await cambiarEstado(c, { estado: 'pendiente' }); cerrar(); render(); aviso('Ya no figura como confirmada.'); },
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
    <form novalidate>${activos.length ? `<label for="x-c">Cliente</label><select id="x-c" name="cliente"><option value="" selected disabled>Elige un cliente</option>${activos.map((c) => `<option value="${esc(c.id)}">${esc(c.nombre)}</option>`).join('')}</select>` : '<p class="errores">Primero agrega un cliente en la pestaña Clientes.</p>'}
    <label for="x-h">Hora de llegada</label><input id="x-h" name="hora" type="time" value="09:00" step="900">
    <div class="errores" hidden></div><button class="btn full" style="margin-top:16px" ${activos.length ? '' : 'disabled'}>Agregar</button></form>`, (h) => {
    $('form', h).onsubmit = async (ev) => {
      ev.preventDefault();
      const hn = { id: nuevoId(), clienteId: campo(ev.target, 'cliente'), desde: fecha, hora: campo(ev.target, 'hora'), cadaSemanas: 0, hasta: null, flexible: false };
      const r = hn.clienteId ? C.validarHorario(hn, D.horarios, hoy(), true) : { errores: ['Elige un cliente.'], avisos: [] };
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
  const plano = (x) => String(x || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(); // busca sin importar tildes
  const q = plano(st.buscar).trim();
  const lista = D.clientes.filter((c) => c.activo !== st.archivados && plano(`${c.nombre} ${c.direccion} ${c.telefono}`).includes(q)).sort((a, b) => a.nombre.localeCompare(b.nombre));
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
  // Solo horarios que todavía tienen casas por delante (uno cambiado o terminado ya no se muestra).
  const hs = D.horarios.filter((h) => h.clienteId === c.id && h.cadaSemanas && C.ocurrencias(h, hoy(), C.sumarDias(hoy(), 400)).length);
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
/** Logo vertical; toma los colores del tema (claro u oscuro). */
const LOGO_V = `<svg viewBox="0 0 360.0 249.1" role="img" aria-label="Multiservices BIJ" width="190" style="display:block;margin:8px auto 20px;height:auto"><g transform="translate(132.00 21.00) scale(1.2000)"><path d="M31.6 72H10V36L40 8L70 36V72H48.4" fill="none" style="stroke:var(--azul)" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="83" cy="25" r="7.5" fill="none" style="stroke:var(--azul)" stroke-width="4.5"/><circle cx="97" cy="9" r="4.5" fill="none" style="stroke:var(--azul)" stroke-width="4"/></g><path d="M134.73 196.02Q131.58 196.02 129.88 194.32Q128.19 192.63 128.19 189.48V145.62Q128.19 142.47 129.88 140.78Q131.58 139.08 134.73 139.08H154.28Q160.33 139.08 164.61 140.86Q168.89 142.63 171.12 145.95Q173.34 149.26 173.34 153.86Q173.34 158.95 170.43 162.50Q168.25 165.17 164.78 166.54Q169.06 167.75 171.64 170.58Q174.87 174.21 174.87 179.95Q174.87 187.54 169.62 191.78Q164.37 196.02 155.16 196.02ZM140.14 186.73H153.47Q158.31 186.73 160.58 184.83Q162.84 182.94 162.84 179.22Q162.84 175.51 160.58 173.65Q158.31 171.79 153.47 171.79H140.14ZM140.14 162.50H152.10Q156.78 162.50 159.04 160.73Q161.30 158.95 161.30 155.39Q161.30 151.92 159.04 150.14Q156.78 148.37 152.10 148.37H140.14Z M193.04 196.75Q189.97 196.75 188.36 195.05Q186.74 193.35 186.74 190.29V144.81Q186.74 141.75 188.36 140.05Q189.97 138.35 193.04 138.35Q196.03 138.35 197.65 140.05Q199.26 141.75 199.26 144.81V190.29Q199.26 193.35 197.69 195.05Q196.11 196.75 193.04 196.75Z M212.02 196.67Q209.28 196.75 207.74 195.21Q206.21 193.68 206.21 191.25Q206.21 189.40 207.30 187.98Q208.39 186.57 210.49 186.49L212.83 186.33Q216.06 186.09 217.68 184.47Q219.29 182.86 219.29 179.54V144.73Q219.29 141.66 220.91 140.01Q222.52 138.35 225.51 138.35Q228.58 138.35 230.20 140.01Q231.81 141.66 231.81 144.73V179.38Q231.81 184.71 229.91 188.39Q228.02 192.06 224.22 194.08Q220.42 196.10 214.85 196.50Z" style="fill:var(--ink)"/><path d="M106.81 225.22Q106.45 225.22 106.25 225.01Q106.06 224.80 106.06 224.44V216.62Q106.06 216.25 106.26 216.05Q106.47 215.84 106.84 215.84Q107.16 215.84 107.35 215.97Q107.54 216.09 107.69 216.39L110.70 221.94L113.70 216.39Q113.86 216.09 114.04 215.97Q114.22 215.84 114.55 215.84Q114.91 215.84 115.10 216.05Q115.30 216.25 115.30 216.62V224.44Q115.30 224.80 115.11 225.01Q114.92 225.22 114.55 225.22Q114.18 225.22 113.99 225.01Q113.79 224.80 113.79 224.44V218.94L111.35 223.40Q111.22 223.62 111.07 223.72Q110.93 223.83 110.68 223.83Q110.44 223.83 110.28 223.72Q110.12 223.61 110.01 223.40L107.56 218.96V224.44Q107.56 224.80 107.38 225.01Q107.19 225.22 106.81 225.22Z M125.02 225.24Q124.07 225.24 123.35 225.00Q122.63 224.75 122.14 224.26Q121.64 223.77 121.40 223.05Q121.15 222.32 121.15 221.36V216.69Q121.15 216.26 121.36 216.05Q121.58 215.84 121.98 215.84Q122.38 215.84 122.60 216.05Q122.81 216.26 122.81 216.69V221.34Q122.81 222.58 123.38 223.20Q123.94 223.81 125.02 223.81Q126.10 223.81 126.66 223.20Q127.22 222.58 127.22 221.34V216.69Q127.22 216.26 127.43 216.05Q127.65 215.84 128.05 215.84Q128.44 215.84 128.66 216.05Q128.87 216.26 128.87 216.69V221.36Q128.87 222.63 128.44 223.50Q128.00 224.37 127.14 224.81Q126.28 225.24 125.02 225.24Z M135.55 225.11Q135.15 225.11 134.93 224.89Q134.71 224.66 134.71 224.26V216.75Q134.71 216.34 134.92 216.12Q135.14 215.91 135.54 215.91Q135.94 215.91 136.16 216.12Q136.37 216.34 136.37 216.75V223.70H140.14Q140.49 223.70 140.68 223.88Q140.87 224.06 140.87 224.40Q140.87 224.74 140.68 224.93Q140.49 225.11 140.14 225.11Z M148.96 225.22Q148.55 225.22 148.34 224.99Q148.12 224.76 148.12 224.36V217.34H145.59Q145.25 217.34 145.06 217.15Q144.87 216.96 144.87 216.64Q144.87 216.30 145.06 216.12Q145.25 215.95 145.59 215.95H152.32Q152.66 215.95 152.85 216.12Q153.04 216.30 153.04 216.64Q153.04 216.96 152.85 217.15Q152.66 217.34 152.32 217.34H149.79V224.36Q149.79 224.76 149.58 224.99Q149.37 225.22 148.96 225.22Z M158.72 225.22Q158.32 225.22 158.10 224.99Q157.89 224.76 157.89 224.36V216.70Q157.89 216.29 158.10 216.07Q158.32 215.84 158.72 215.84Q159.12 215.84 159.34 216.07Q159.55 216.29 159.55 216.70V224.36Q159.55 224.76 159.34 224.99Q159.13 225.22 158.72 225.22Z M168.61 225.24Q168.04 225.24 167.47 225.16Q166.90 225.07 166.39 224.90Q165.88 224.72 165.48 224.46Q165.25 224.31 165.15 224.09Q165.06 223.87 165.10 223.65Q165.13 223.44 165.26 223.27Q165.40 223.11 165.61 223.07Q165.82 223.03 166.06 223.19Q166.64 223.53 167.27 223.68Q167.91 223.84 168.61 223.84Q169.64 223.84 170.11 223.50Q170.57 223.15 170.57 222.60Q170.57 222.15 170.24 221.89Q169.91 221.63 169.11 221.46L167.68 221.16Q166.44 220.90 165.84 220.28Q165.23 219.67 165.23 218.65Q165.23 218.02 165.49 217.50Q165.75 216.98 166.23 216.60Q166.70 216.22 167.36 216.02Q168.01 215.82 168.81 215.82Q169.59 215.82 170.29 216.01Q170.99 216.21 171.55 216.59Q171.76 216.73 171.83 216.94Q171.90 217.14 171.86 217.35Q171.82 217.55 171.68 217.69Q171.54 217.83 171.32 217.86Q171.11 217.89 170.84 217.73Q170.35 217.46 169.86 217.34Q169.37 217.22 168.79 217.22Q168.20 217.22 167.77 217.39Q167.34 217.56 167.11 217.87Q166.88 218.17 166.88 218.59Q166.88 219.06 167.19 219.34Q167.51 219.61 168.26 219.77L169.68 220.07Q170.97 220.34 171.60 220.93Q172.23 221.51 172.23 222.49Q172.23 223.11 171.97 223.62Q171.72 224.13 171.24 224.49Q170.77 224.85 170.11 225.05Q169.44 225.24 168.61 225.24Z M178.44 225.11Q178.01 225.11 177.78 224.89Q177.56 224.66 177.56 224.23V216.83Q177.56 216.40 177.78 216.18Q178.01 215.95 178.44 215.95H183.08Q183.41 215.95 183.58 216.12Q183.76 216.29 183.76 216.60Q183.76 216.92 183.58 217.10Q183.41 217.27 183.08 217.27H179.16V219.80H182.80Q183.13 219.80 183.30 219.97Q183.47 220.13 183.47 220.46Q183.47 220.78 183.30 220.95Q183.13 221.12 182.80 221.12H179.16V223.79H183.08Q183.41 223.79 183.58 223.96Q183.76 224.13 183.76 224.45Q183.76 224.78 183.58 224.94Q183.41 225.11 183.08 225.11Z M190.05 225.22Q189.65 225.22 189.43 224.99Q189.22 224.76 189.22 224.36V216.79Q189.22 216.38 189.44 216.16Q189.66 215.95 190.06 215.95H193.20Q194.70 215.95 195.52 216.67Q196.34 217.39 196.34 218.69Q196.34 219.54 195.97 220.15Q195.60 220.76 194.90 221.08Q194.61 221.21 194.29 221.29Q194.50 221.36 194.68 221.47Q195.07 221.73 195.37 222.29L196.34 224.10Q196.50 224.37 196.48 224.63Q196.47 224.89 196.29 225.06Q196.11 225.22 195.76 225.22Q195.41 225.22 195.18 225.07Q194.96 224.92 194.79 224.61L193.48 222.19Q193.25 221.75 192.93 221.60Q192.61 221.45 192.12 221.45H190.88V224.36Q190.88 224.76 190.67 224.99Q190.47 225.22 190.05 225.22ZM190.88 220.21H192.91Q193.81 220.21 194.27 219.84Q194.73 219.47 194.73 218.73Q194.73 218.00 194.27 217.63Q193.81 217.26 192.91 217.26H190.88Z M205.68 225.22Q205.32 225.22 205.10 225.06Q204.87 224.89 204.73 224.57L201.33 216.95Q201.19 216.62 201.26 216.38Q201.32 216.13 201.53 215.99Q201.74 215.84 202.02 215.84Q202.40 215.84 202.59 216.01Q202.78 216.17 202.91 216.49L205.70 222.98L208.50 216.48Q208.64 216.17 208.83 216.01Q209.03 215.84 209.38 215.84Q209.67 215.84 209.85 215.99Q210.04 216.13 210.10 216.38Q210.15 216.62 210.00 216.95L206.61 224.57Q206.47 224.89 206.25 225.06Q206.04 225.22 205.68 225.22Z M216.04 225.22Q215.63 225.22 215.42 224.99Q215.20 224.76 215.20 224.36V216.70Q215.20 216.29 215.42 216.07Q215.63 215.84 216.04 215.84Q216.44 215.84 216.65 216.07Q216.87 216.29 216.87 216.70V224.36Q216.87 224.76 216.66 224.99Q216.45 225.22 216.04 225.22Z M227.03 225.24Q225.60 225.24 224.58 224.67Q223.56 224.09 223.02 223.03Q222.47 221.97 222.47 220.52Q222.47 219.45 222.78 218.58Q223.10 217.72 223.68 217.10Q224.27 216.48 225.12 216.15Q225.97 215.82 227.03 215.82Q227.75 215.82 228.44 216.00Q229.13 216.18 229.65 216.52Q229.92 216.69 230.01 216.93Q230.10 217.17 230.05 217.40Q230.00 217.63 229.84 217.78Q229.67 217.94 229.43 217.96Q229.19 217.98 228.91 217.79Q228.50 217.53 228.04 217.42Q227.57 217.30 227.09 217.30Q226.16 217.30 225.53 217.68Q224.89 218.05 224.56 218.77Q224.24 219.48 224.24 220.52Q224.24 221.55 224.56 222.28Q224.89 223.01 225.53 223.38Q226.16 223.76 227.09 223.76Q227.58 223.76 228.06 223.64Q228.54 223.51 228.97 223.25Q229.26 223.09 229.48 223.11Q229.71 223.12 229.87 223.27Q230.02 223.41 230.08 223.63Q230.13 223.84 230.05 224.07Q229.97 224.29 229.74 224.46Q229.22 224.84 228.50 225.04Q227.78 225.24 227.03 225.24Z M236.39 225.11Q235.97 225.11 235.74 224.89Q235.51 224.66 235.51 224.23V216.83Q235.51 216.40 235.74 216.18Q235.97 215.95 236.39 215.95H241.04Q241.36 215.95 241.54 216.12Q241.71 216.29 241.71 216.60Q241.71 216.92 241.54 217.10Q241.36 217.27 241.04 217.27H237.11V219.80H240.75Q241.09 219.80 241.26 219.97Q241.43 220.13 241.43 220.46Q241.43 220.78 241.26 220.95Q241.09 221.12 240.75 221.12H237.11V223.79H241.04Q241.36 223.79 241.54 223.96Q241.71 224.13 241.71 224.45Q241.71 224.78 241.54 224.94Q241.36 225.11 241.04 225.11Z M250.33 225.24Q249.76 225.24 249.19 225.16Q248.61 225.07 248.11 224.90Q247.60 224.72 247.20 224.46Q246.96 224.31 246.87 224.09Q246.78 223.87 246.81 223.65Q246.85 223.44 246.98 223.27Q247.12 223.11 247.33 223.07Q247.54 223.03 247.78 223.19Q248.35 223.53 248.99 223.68Q249.63 223.84 250.33 223.84Q251.36 223.84 251.83 223.50Q252.29 223.15 252.29 222.60Q252.29 222.15 251.96 221.89Q251.63 221.63 250.82 221.46L249.39 221.16Q248.16 220.90 247.55 220.28Q246.95 219.67 246.95 218.65Q246.95 218.02 247.21 217.50Q247.47 216.98 247.94 216.60Q248.42 216.22 249.08 216.02Q249.73 215.82 250.53 215.82Q251.31 215.82 252.01 216.01Q252.71 216.21 253.27 216.59Q253.48 216.73 253.55 216.94Q253.62 217.14 253.58 217.35Q253.54 217.55 253.40 217.69Q253.26 217.83 253.04 217.86Q252.83 217.89 252.55 217.73Q252.07 217.46 251.58 217.34Q251.08 217.22 250.51 217.22Q249.91 217.22 249.49 217.39Q249.06 217.56 248.83 217.87Q248.60 218.17 248.60 218.59Q248.60 219.06 248.91 219.34Q249.23 219.61 249.98 219.77L251.40 220.07Q252.68 220.34 253.31 220.93Q253.94 221.51 253.94 222.49Q253.94 223.11 253.69 223.62Q253.44 224.13 252.96 224.49Q252.49 224.85 251.83 225.05Q251.16 225.24 250.33 225.24Z" style="fill:var(--ink)"/></svg>`;
const ICONO_CARA = `<svg class="cara" viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
  <path d="M6 15V10a4 4 0 0 1 4-4h5M33 6h5a4 4 0 0 1 4 4v5M42 33v5a4 4 0 0 1-4 4h-5M15 42h-5a4 4 0 0 1-4-4v-5"/>
  <path d="M17 18v4M31 18v4M25 18v8h-2M18 31c3.5 3 8.5 3 12 0"/></svg>`;
function vAcceso(modo = 'entrar', msg = '') {
  $('nav.tabs').hidden = true; $('#seccion').textContent = '';
  const t = { entrar: 'Entrar', crear: 'Crear cuenta', recuperar: 'Recuperar contraseña', nueva: 'Nueva contraseña' }[modo];
  const conCara = modo === 'entrar' && S.passkeyDisponible?.();
  const ocultarForm = conCara && S.usaPasskey?.() && !msg;
  vista.innerHTML = `<div class="card" style="margin-top:24px">${modo === 'entrar' ? LOGO_V : ''}<h2 style="font-size:26px;margin-bottom:4px">${t}</h2>
    ${modo !== 'entrar' ? `<p class="muted">${modo === 'crear' ? 'Usa el correo autorizado. Te llegará un correo para verificarlo.' : modo === 'recuperar' ? 'Te enviaremos un enlace para crear una contraseña nueva.' : 'Escribe tu contraseña nueva.'}</p>` : ''}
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
  enVivo();
}
async function iniciar() {
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !/claude|usercontent/.test(location.hostname)) navigator.serviceWorker.register('./sw.js').catch(() => {});
  if (DEMO) { store = new DemoStore(); return recargar(); }
  $('#modo').hidden = true;
  try { S = await import('./supa.js?v=13'); }
  catch { vista.innerHTML = '<div class="card"><h3>Sin conexión</h3><p class="muted">No se pudo cargar la app. Revisa internet y vuelve a abrirla.</p></div>'; return; }
  let recuperando = location.hash.includes('type=recovery');
  S.alCambiarSesion((ev) => { if (ev === 'PASSWORD_RECOVERY') { recuperando = true; vAcceso('nueva'); } });
  await new Promise((r) => setTimeout(r, 50));
  if (recuperando) return vAcceso('nueva');
  if (await S.sesionActual()) await entrarApp(); else vAcceso();
}
iniciar();
