// Almacenamiento real en Supabase, con la misma interfaz que DemoStore.
import { createClient } from './vendor/supabase.js'; // @supabase/supabase-js 2.120.0, empaquetado
import { SUPABASE_URL, SUPABASE_KEY, APP_URL } from './config.js?v=4';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, experimental: { passkey: true } } });

const vacioANull = (v) => (v === '' || v === undefined ? null : v);
const hora5 = (h) => (h ? String(h).slice(0, 5) : h);
function ok({ data, error }) { if (error) throw new Error(error.message); return data; }

const deCliente = (r) => ({ ...r, pisos: r.pisos ?? '', precio: r.precio ?? '', acceso: r.acceso || '', mascotas: r.mascotas || '', notas: r.notas || '' });
const aCliente = (c) => ({
  id: c.id, nombre: c.nombre, telefono: c.telefono, direccion: c.direccion, acceso: c.acceso || '', mascotas: c.mascotas || '', notas: c.notas || '',
  idioma: c.idioma, canal: c.canal, dificultad: c.dificultad, tamano: vacioANull(c.tamano), pisos: vacioANull(c.pisos), precio: vacioANull(c.precio),
  activo: c.activo !== false, actualizado: new Date().toISOString(),
});
const deHorario = (r) => ({ id: r.id, clienteId: r.cliente_id, cadaSemanas: r.cada_semanas, desde: r.desde, hasta: r.hasta, hora: hora5(r.hora), flexible: r.flexible });
const aHorario = (h) => ({ id: h.id, cliente_id: h.clienteId, cada_semanas: h.cadaSemanas || 0, desde: h.desde, hasta: h.hasta || null, hora: h.hora, flexible: !!h.flexible });
const deEstado = (r) => ({ horarioId: r.horario_id, fechaOriginal: r.fecha_original, estado: r.estado, nuevaFecha: r.nueva_fecha, nuevaHora: hora5(r.nueva_hora), hechaEn: r.hecha_en, actualizado: r.actualizado });
const aEstado = (e) => ({
  horario_id: e.horarioId, fecha_original: e.fechaOriginal, estado: e.estado, nueva_fecha: e.nuevaFecha || null, nueva_hora: e.nuevaHora || null,
  hecha_en: e.estado === 'hecha' ? new Date(e.hechaEn || Date.now()).toISOString() : null, actualizado: new Date().toISOString(),
});

export class SupabaseStore {
  constructor() { this.modo = 'real'; }
  async load() {
    const [c, h, e, l] = await Promise.all([
      sb.from('clientes').select('*'), sb.from('horarios').select('*'),
      sb.from('citas_estado').select('*'), sb.from('dias_libres').select('*'),
    ]);
    return { clientes: ok(c).map(deCliente), horarios: ok(h).map(deHorario), estados: ok(e).map(deEstado), diasLibres: ok(l).map((r) => ({ ...r, motivo: r.motivo || '' })) };
  }
  /** Lanza un error con .conflicto si otra persona cambió la fila desde que se leyó. */
  async _revisar(consulta, leido) {
    const { data, error } = await consulta.maybeSingle();
    if (error) throw new Error(error.message);
    const ahora = data?.actualizado ? Date.parse(data.actualizado) : null;
    const antes = leido ? Date.parse(leido) : null;
    if (ahora !== antes) throw Object.assign(new Error('Otra persona cambió esto hace un momento'), { conflicto: true });
  }
  async guardarCliente(c, { forzar = false } = {}) {
    if (!forzar && c.creado) await this._revisar(sb.from('clientes').select('actualizado').eq('id', c.id), c.actualizado);
    ok(await sb.from('clientes').upsert(aCliente(c)));
  }
  async guardarHorario(h) { ok(await sb.from('horarios').upsert(aHorario(h))); }
  async guardarEstado(e, { forzar = false } = {}) {
    if (!forzar) await this._revisar(sb.from('citas_estado').select('actualizado').eq('horario_id', e.horarioId).eq('fecha_original', e.fechaOriginal), e.leido);
    ok(await sb.from('citas_estado').upsert(aEstado(e)));
  }
  async borrarEstado(horarioId, fechaOriginal, { forzar = false, leido = null } = {}) {
    if (!forzar) await this._revisar(sb.from('citas_estado').select('actualizado').eq('horario_id', horarioId).eq('fecha_original', fechaOriginal), leido);
    ok(await sb.from('citas_estado').delete().eq('horario_id', horarioId).eq('fecha_original', fechaOriginal));
  }
  async guardarDiaLibre(d) { ok(await sb.from('dias_libres').upsert({ id: d.id, desde: d.desde, hasta: d.hasta, motivo: d.motivo || '' })); }
  async borrarDiaLibre(id) { ok(await sb.from('dias_libres').delete().eq('id', id)); }
}

// ---------- sesión ----------
export async function sesionActual() { return ok(await sb.auth.getSession()).session; }
/** true / false; lanza error si no hay conexión. */
export async function esMiembro() {
  const { data, error } = await sb.from('miembros').select('email').limit(1);
  if (error) throw new Error(error.message);
  return data.length > 0;
}
export async function entrar(email, password) { ok(await sb.auth.signInWithPassword({ email, password })); }
export async function crearCuenta(email, password) { ok(await sb.auth.signUp({ email, password, options: { emailRedirectTo: APP_URL } })); }
export async function recuperar(email) { ok(await sb.auth.resetPasswordForEmail(email, { redirectTo: APP_URL })); }
export async function nuevaClave(password) { ok(await sb.auth.updateUser({ password })); }
export const passkeyDisponible = () => typeof window !== 'undefined' && !!window.PublicKeyCredential;
export async function entrarConPasskey() { ok(await sb.auth.signInWithPasskey()); marcarPasskey(); }
/** Autorrelleno: el iPhone ofrece el passkey al tocar el campo de correo. Se resuelve solo si la persona lo elige. */
export async function passkeyAutorrelleno() {
  if (!window.PublicKeyCredential?.isConditionalMediationAvailable || !(await PublicKeyCredential.isConditionalMediationAvailable())) return false;
  const { error } = await sb.auth.signInWithPasskey({ options: { mediation: 'conditional' } });
  if (error) return false;
  marcarPasskey(); return true;
}
export async function listarPasskeys() { return ok(await sb.auth.passkey.list()) || []; }
export async function borrarPasskey(id) { ok(await sb.auth.passkey.delete({ passkeyId: id })); }
export function olvidarPasskeyLocal() { try { localStorage.removeItem('bij-passkey'); } catch { /* nada */ } }
export const usaPasskey = () => { try { return localStorage.getItem('bij-passkey') === '1'; } catch { return false; } };
function marcarPasskey() { try { localStorage.setItem('bij-passkey', '1'); } catch { /* nada */ } }
export async function registrarPasskey() { ok(await sb.auth.registerPasskey()); marcarPasskey(); }
export async function salir(todos = false) { await sb.auth.signOut({ scope: todos ? 'global' : 'local' }); }
export const alCambiarSesion = (fn) => sb.auth.onAuthStateChange((ev, s) => fn(ev, s));
