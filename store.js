// Almacenamiento. Hoy: modo prueba (datos en este teléfono).
// Después: SupabaseStore con la misma interfaz (load, guardar…, borrar…).
import { lunesDe, sumarDias, hoyMontreal } from './core.js';

const KEY = 'bij-demo-v1';
export const nuevoId = () => (globalThis.crypto?.randomUUID?.() || `id-${Date.now()}-${Math.random().toString(36).slice(2)}`);

function leer() { try { const t = localStorage.getItem(KEY); return t ? JSON.parse(t) : null; } catch { return null; } }
function escribir(d) { try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* sin almacenamiento: queda en memoria */ } }

function semilla() {
  const L = lunesDe(hoyMontreal());
  const c = (nombre, extra) => ({ id: nuevoId(), nombre, telefono: '514 555 01' + String(10 + Math.floor(Math.random() * 89)), direccion: '', idioma: 'fr', canal: 'sms', dificultad: 'mediana', tamano: 'mediana', pisos: 2, precio: 120, acceso: '', mascotas: '', notas: '', activo: true, ...extra });
  const clientes = [
    c('Marie Tremblay', { direccion: '120 rue Principale, Brossard', dificultad: 'facil', pisos: 1, precio: 100, acceso: 'Código 4521', mascotas: 'Un gato' }),
    c('Jean Gagnon', { direccion: '45 boul. Taschereau, La Prairie', dificultad: 'dificil', tamano: 'grande', pisos: 3, precio: 180, canal: 'whatsapp' }),
    c('Sophie Roy', { direccion: '8 av. Panama, Brossard', idioma: 'en', acceso: 'Llave con el vecino' }),
    c('Luc Bouchard', { direccion: '300 rue Grande Allée, Saint-Lambert', dificultad: 'facil', pisos: 1, precio: 90 }),
    c('Ana Gómez', { direccion: '77 rue Riverside, Saint-Lambert', idioma: 'es', canal: 'whatsapp', dificultad: 'mediana' }),
    c('Claire Côté', { direccion: '15 rue Victoria, Longueuil', dificultad: 'dificil', tamano: 'grande', pisos: 2, precio: 160, mascotas: 'Dos perros' }),
  ];
  const [a, b, s, l, an, cl] = clientes;
  const h = (cl2, dia, hora, cada, flexible = false) => ({ id: nuevoId(), clienteId: cl2.id, desde: sumarDias(L, dia), hora, cadaSemanas: cada, hasta: null, flexible });
  const horarios = [
    h(a, 0, '09:00', 1), h(b, 0, '13:00', 2), h(s, 1, '09:00', 1, true), h(l, 2, '09:00', 1),
    h(an, 2, '13:00', 2, true), h(cl, 3, '09:00', 1), h(a, 4, '09:00', 2, true), h(s, 4, '13:00', 3, true),
  ];
  const hoy = hoyMontreal();
  const estados = horarios.filter((x) => x.desde < hoy).map((x) => ({ horarioId: x.id, fechaOriginal: x.desde, estado: 'hecha', hechaEn: x.desde + 'T15:00' }));
  return { clientes, horarios, estados, diasLibres: [] };
}

export class DemoStore {
  constructor() { this.modo = 'prueba'; this.d = leer() || semilla(); escribir(this.d); }
  async load() { return structuredClone(this.d); }
  _put(lista, obj, k = 'id') { const i = this.d[lista].findIndex((x) => x[k] === obj[k]); if (i >= 0) this.d[lista][i] = obj; else this.d[lista].push(obj); escribir(this.d); }
  async guardarCliente(c) { this._put('clientes', c); }
  async guardarHorario(h) { this._put('horarios', h); }
  async guardarDiaLibre(dl) { this._put('diasLibres', dl); }
  async borrarDiaLibre(id) { this.d.diasLibres = this.d.diasLibres.filter((x) => x.id !== id); escribir(this.d); }
  async guardarEstado(e) {
    const i = this.d.estados.findIndex((x) => x.horarioId === e.horarioId && x.fechaOriginal === e.fechaOriginal);
    if (i >= 0) this.d.estados[i] = e; else this.d.estados.push(e);
    escribir(this.d);
  }
  async borrarEstado(horarioId, fechaOriginal) { this.d.estados = this.d.estados.filter((x) => !(x.horarioId === horarioId && x.fechaOriginal === fechaOriginal)); escribir(this.d); }
  async reiniciar() { this.d = semilla(); escribir(this.d); }
}
