import { addDays, format, getISODay, isValid, parseISO } from 'date-fns';

export const CYCLE_DAYS = 30;

// Las fechas del backend pueden venir como 'YYYY-MM-DD' o ISO completo.
export const toDateKey = (value) => String(value).slice(0, 10);

// Fecha calendario sin hora: evita que un ISO con 'Z' retroceda un día en UTC-5.
export const parseDateOnly = (value) => parseISO(toDateKey(value));

export const esFechaValida = (value) => !!value && isValid(parseDateOnly(value));

// Fin real del ciclo: la fecha de su última clase programada (no se suman días a ciegas).
// `registros` son registros de asistencia ({ fecha, comentario }); `desde` acota al ciclo actual.
// Las recuperaciones se excluyen (igual que en "Mi Plan de Entrenamiento"). Devuelve 'YYYY-MM-DD' o null.
export const ultimaClaseProgramada = (registros, desde) => {
  const desdeKey = esFechaValida(desde) ? toDateKey(desde) : null;
  return registros.reduce((max, r) => {
    if (!esFechaValida(r.fecha) || r.comentario?.includes('[RECUPERACION]')) return max;
    const key = toDateKey(r.fecha);
    if (desdeKey && key < desdeKey) return max;
    return !max || key > max ? key : max;
  }, null);
};

/**
 * Previsualización REFERENCIAL del ciclo: cada fecha dentro de los 30 días
 * desde `fechaInicio` cuyo día de semana esté entre `diasSemana` (1=lunes …
 * 7=domingo, igual que `horario.dia_semana`). Las fechas que caen en feriado
 * se devuelven marcadas y esa clase se repone al final (semanas siguientes).
 *
 * El backend sigue siendo autoritativo (enganche de paquetes, reposiciones).
 */
export const buildCyclePreview = ({ fechaInicio, diasSemana, feriados = [], duracionDias = CYCLE_DAYS }) => {
  if (!fechaInicio || diasSemana.length === 0) return [];
  const diasSet = new Set(diasSemana.map(Number));
  const feriadosSet = new Set(feriados.map(toDateKey));
  const inicio = parseISO(fechaInicio);
  const fechas = [];
  // Igual que el backend (calcularFechasPorConteo): por cada día de la semana, tantas
  // clases como ocurrencias haya en los 30 días; un feriado se salta sin consumir cupo
  // y esa clase pasa a la semana siguiente.
  for (const diaSemana of diasSet) {
    let primera = null;
    let cantidad = 0;
    for (let i = 0; i < duracionDias; i++) {
      const dia = addDays(inicio, i);
      if (getISODay(dia) !== diaSemana) continue;
      if (!primera) primera = dia;
      cantidad += 1;
    }
    if (!primera) continue;
    let candidata = primera;
    let conClase = 0;
    for (let semana = 0; semana < 104 && conClase < cantidad; semana++) {
      const key = format(candidata, 'yyyy-MM-dd');
      const feriado = feriadosSet.has(key);
      fechas.push({ fecha: key, diaSemana, feriado });
      if (!feriado) conClase += 1;
      candidata = addDays(candidata, 7);
    }
  }
  return fechas.sort((a, b) => a.fecha.localeCompare(b.fecha));
};
