import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { Link } from 'react-router-dom';
import {
  BarChart3, MessageSquare, Clock, Users, CheckCircle2, Wallet, Link2,
  RefreshCw, ArrowUpRight, AlertCircle, Hourglass, UserCheck, EyeOff, Search, Flame,
} from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from 'recharts';
import toast from 'react-hot-toast';
import agenteService from '../../services/agente.service';

const TZ = 'America/Lima';

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const ESTADOS_META = {
  PAGADO_ACTIVO: {
    label: 'Pagado / Activo',
    badge: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
    icon: CheckCircle2,
  },
  POR_VALIDAR: {
    label: 'Por validar',
    badge: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
    icon: Hourglass,
  },
  PENDIENTE_PAGO: {
    label: 'Pendiente de pago',
    badge: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300',
    icon: AlertCircle,
  },
  SIN_INSCRIPCION: {
    label: 'Sin inscripción',
    badge: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
    icon: UserCheck,
  },
};

const formatMoneda = (monto) =>
  `S/ ${Number(monto || 0).toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const formatSeg = (seg) => {
  if (seg == null) return '—';
  const s = Number(seg);
  if (s < 60) return `${s.toFixed(1)}s`;
  return `${Math.floor(s / 60)}m ${Math.round(s % 60)}s`;
};

const hoyLimaISO = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });
const haceDiasISO = (dias) => {
  const d = new Date();
  d.setDate(d.getDate() - dias);
  return d.toLocaleDateString('en-CA', { timeZone: TZ });
};

const rangoDeMes = (anio, mes) => {
  const m = String(mes).padStart(2, '0');
  const ultimoDia = new Date(anio, mes, 0).getDate();
  return {
    desde: `${anio}-${m}-01`,
    hasta: `${anio}-${m}-${String(ultimoDia).padStart(2, '0')}`,
  };
};

const KpiCard = ({ icon: Icon, label, value, sub, tone = 'emerald' }) => {
  const tones = {
    emerald: 'from-emerald-500 to-teal-600',
    blue: 'from-blue-500 to-indigo-600',
    violet: 'from-violet-500 to-purple-600',
    amber: 'from-amber-500 to-orange-600',
    sky: 'from-sky-500 to-cyan-600',
    rose: 'from-rose-500 to-pink-600',
  };
  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex items-start gap-3">
      <div className={`w-10 h-10 rounded-xl bg-gradient-to-br ${tones[tone]} text-white flex items-center justify-center shrink-0 shadow-sm`}>
        <Icon size={18} />
      </div>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</p>
        <p className="text-xl font-black text-slate-900 dark:text-white mt-0.5 truncate">{value}</p>
        {sub && <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">{sub}</p>}
      </div>
    </div>
  );
};

const AdminAgentDashboard = () => {
  const hoy = useMemo(() => hoyLimaISO(), []);
  const [anioActual, mesActual] = useMemo(() => hoy.split('-').map(Number), [hoy]);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  // Modos mutuamente excluyentes: 'todo' | 'dia' | 'mes' | 'rango'
  const [filtroModo, setFiltroModo] = useState('todo');
  const [diaFiltro, setDiaFiltro] = useState(hoy);
  const [mesFiltro, setMesFiltro] = useState(mesActual);
  const [anioFiltro, setAnioFiltro] = useState(anioActual);
  const [rangoDesde, setRangoDesde] = useState(haceDiasISO(30));
  const [rangoHasta, setRangoHasta] = useState(hoy);

  const [hitoActivo, setHitoActivo] = useState('total');
  const [vistaGrafico, setVistaGrafico] = useState('hora'); // 'hora' | 'dia'
  const [estadoFiltro, setEstadoFiltro] = useState('todos');
  const [busquedaLead, setBusquedaLead] = useState('');
  const abortRef = useRef(null);

  const { fechaDesde, fechaHasta } = useMemo(() => {
    if (filtroModo === 'dia') return { fechaDesde: diaFiltro, fechaHasta: diaFiltro };
    if (filtroModo === 'mes') {
      const r = rangoDeMes(anioFiltro, mesFiltro);
      return { fechaDesde: r.desde, fechaHasta: r.hasta };
    }
    if (filtroModo === 'rango') return { fechaDesde: rangoDesde, fechaHasta: rangoHasta };
    return { fechaDesde: '', fechaHasta: '' };
  }, [filtroModo, diaFiltro, mesFiltro, anioFiltro, rangoDesde, rangoHasta]);

  const cargarDashboard = useCallback(async (forceRefresh = false) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    setLoading(true);
    try {
      const res = await agenteService.obtenerDashboard({
        fechaDesde,
        fechaHasta,
        refresh: forceRefresh,
        signal: ctrl.signal,
      });
      setData(res);
    } catch (err) {
      if (err.name !== 'AbortError') {
        toast.error(err.message || 'Error al cargar rendimiento del agente');
      }
    } finally {
      setLoading(false);
    }
  }, [fechaDesde, fechaHasta]);

  useEffect(() => {
    cargarDashboard(false);
    return () => abortRef.current?.abort();
  }, [cargarDashboard]);

  const aniosDisponibles = useMemo(() => {
    const arr = [];
    for (let y = 2024; y <= Math.max(2026, anioActual + 1); y += 1) arr.push(y);
    return arr;
  }, [anioActual]);

  const funnelPasos = useMemo(() => {
    const f = data?.funnel;
    if (!f) return [];
    const total = f.total_conversaciones || 0;
    const base = total || 1;
    const definiciones = [
      {
        key: 'total',
        label: 'Conversaciones iniciadas',
        desc: 'Total de hilos únicos registrados en WhatsApp durante el periodo seleccionado.',
        bg: 'from-slate-700 to-slate-800',
        count: f.total_conversaciones ?? 0,
      },
      {
        key: 'resp',
        label: 'Interacción real',
        desc: 'Chats donde el cliente respondió al menos dos veces o sostuvo un intercambio de 3+ mensajes.',
        bg: 'from-blue-600 to-blue-700',
        count: f.con_respuesta_cliente ?? 0,
      },
      {
        key: 'tel',
        label: 'Teléfono visible',
        desc: 'Contactos con número WhatsApp visible (excluye IDs internos de Meta PE.* sin teléfono).',
        bg: 'from-cyan-600 to-sky-700',
        count: f.con_telefono_visible ?? 0,
      },
      {
        key: 'link',
        label: 'Recibieron link matrícula',
        desc: 'Conversaciones donde el bot entregó el enlace directo hacia la plataforma web de matrícula.',
        bg: 'from-violet-600 to-purple-700',
        count: f.recibieron_link_web ?? 0,
      },
      {
        key: 'reg',
        label: 'Registrados en sistema',
        desc: 'Leads cuyo teléfono normalizado coincide con un alumno o apoderado en la base principal.',
        bg: 'from-indigo-600 to-indigo-700',
        count: f.registrados_en_sistema ?? 0,
        tablaEstado: 'todos',
      },
      {
        key: 'ins',
        label: 'Con inscripción',
        desc: 'Usuarios matcheados que llegaron a generar al menos una inscripción (pagada o pendiente).',
        bg: 'from-teal-600 to-teal-700',
        count: f.con_inscripcion ?? 0,
      },
      {
        key: 'pag',
        label: 'Pagados / Activos',
        desc: 'Alumnos matcheados con pago aprobado o matrícula activa confirmada.',
        bg: 'from-emerald-500 to-emerald-600',
        count: f.pagados_activos ?? 0,
        tablaEstado: 'PAGADO_ACTIVO',
      },
    ];

    return definiciones.map((p, idx) => {
      const prev = idx > 0 ? definiciones[idx - 1].count : null;
      const pctTotal = total ? ((p.count / base) * 100).toFixed(1) : '0.0';
      const pctPasoPrevio = prev && prev > 0 ? ((p.count / prev) * 100).toFixed(1) : null;
      const caida = prev != null ? Math.max(0, prev - p.count) : 0;
      // Ancho visual en embudo: proporcional al total, pero escalonado mínimo para legibilidad
      const ratio = total ? p.count / base : 0;
      const widthPct = Math.max(38, Math.min(100, Math.round(38 + ratio * 62)));
      return { ...p, pctTotal, pctPasoPrevio, caida, widthPct };
    });
  }, [data]);

  const pasoSeleccionado = useMemo(
    () => funnelPasos.find((p) => p.key === hitoActivo) || funnelPasos[0] || null,
    [funnelPasos, hitoActivo]
  );

  const horaPico = useMemo(() => {
    const horas = data?.actividad_por_hora ?? [];
    if (!horas.length) return null;
    return horas.reduce((best, cur) => (cur.prom_total > (best?.prom_total ?? -1) ? cur : best), null);
  }, [data]);

  const leadsFiltrados = useMemo(() => {
    const leads = data?.leads_matcheados ?? [];
    const q = busquedaLead.trim().toLowerCase();
    return leads.filter((l) => {
      if (estadoFiltro !== 'todos' && l.estado_sistema !== estadoFiltro) return false;
      if (!q) return true;
      return (
        String(l.nombre || '').toLowerCase().includes(q) ||
        String(l.telefono || '').toLowerCase().includes(q) ||
        String(l.contacto || '').toLowerCase().includes(q)
      );
    });
  }, [data, estadoFiltro, busquedaLead]);

  const f = data?.funnel ?? {};
  const r = data?.rendimiento_bot ?? {};
  const es = data?.estados_sistema ?? {};

  return (
    <div className="space-y-4 pb-8">
      {/* Header + Filtros mutuamente excluyentes */}
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3.5 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-sm shrink-0">
            <BarChart3 size={20} />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-extrabold text-slate-900 dark:text-white leading-tight">
                Rendimiento del Agente IA
              </h1>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                Funnel & Match
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Embudo WhatsApp → Sistema G+ y actividad por hora del día (Lima)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Selector exclusivo de método de filtro */}
          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-semibold">
            {[
              { id: 'todo', label: 'Todo' },
              { id: 'dia', label: 'Por Día' },
              { id: 'mes', label: 'Mes / Año' },
              { id: 'rango', label: 'Rango' },
            ].map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setFiltroModo(m.id)}
                className={`px-2.5 py-1 rounded-lg transition ${
                  filtroModo === m.id
                    ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {filtroModo === 'dia' && (
            <input
              type="date"
              value={diaFiltro}
              onChange={(e) => setDiaFiltro(e.target.value)}
              className="text-xs bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-slate-700 dark:text-slate-200"
            />
          )}

          {filtroModo === 'mes' && (
            <div className="flex items-center gap-1.5">
              <select
                value={mesFiltro}
                onChange={(e) => setMesFiltro(Number(e.target.value))}
                className="text-xs bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-slate-700 dark:text-slate-200"
              >
                {MESES.map((nombre, idx) => (
                  <option key={nombre} value={idx + 1}>{nombre}</option>
                ))}
              </select>
              <select
                value={anioFiltro}
                onChange={(e) => setAnioFiltro(Number(e.target.value))}
                className="text-xs bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-slate-700 dark:text-slate-200"
              >
                {aniosDisponibles.map((y) => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>
          )}

          {filtroModo === 'rango' && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <input
                type="date"
                value={rangoDesde}
                onChange={(e) => setRangoDesde(e.target.value)}
                className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-slate-700 dark:text-slate-200"
              />
              <span className="text-slate-400">–</span>
              <input
                type="date"
                value={rangoHasta}
                onChange={(e) => setRangoHasta(e.target.value)}
                className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-slate-700 dark:text-slate-200"
              />
              <button
                type="button"
                onClick={() => { setRangoDesde(haceDiasISO(7)); setRangoHasta(hoy); }}
                className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300 font-semibold"
              >
                7d
              </button>
              <button
                type="button"
                onClick={() => { setRangoDesde(haceDiasISO(30)); setRangoHasta(hoy); }}
                className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-600 dark:text-slate-300 font-semibold"
              >
                30d
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => cargarDashboard(true)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition disabled:opacity-50"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Actualizar
          </button>

          <Link
            to="/dashboard/admin/agente-chats"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition"
          >
            <MessageSquare size={14} />
            Ver Chats
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3">
        <KpiCard
          icon={MessageSquare}
          label="Conversaciones"
          value={loading ? '...' : (f.total_conversaciones ?? 0).toLocaleString()}
          sub={`${r.total_mensajes ?? 0} msgs (${r.promedio_msgs_por_chat ?? 0}/chat)`}
          tone="blue"
        />
        <KpiCard
          icon={Clock}
          label="Resp. del Bot"
          value={loading ? '...' : formatSeg(r.tiempo_respuesta_prom_seg)}
          sub={`P95: ${formatSeg(r.tiempo_respuesta_p95_seg)}`}
          tone="sky"
        />
        <KpiCard
          icon={Link2}
          label="Link Matrícula"
          value={loading ? '...' : (f.recibieron_link_web ?? 0).toLocaleString()}
          sub={
            f.total_conversaciones
              ? `${((f.recibieron_link_web / f.total_conversaciones) * 100).toFixed(1)}% de chats`
              : '0%'
          }
          tone="violet"
        />
        <KpiCard
          icon={Users}
          label="Match en Sistema"
          value={loading ? '...' : (f.registrados_en_sistema ?? 0).toLocaleString()}
          sub={`${r.tasa_registro_pct ?? 0}% de conversaciones`}
          tone="amber"
        />
        <KpiCard
          icon={CheckCircle2}
          label="Pagados / Activos"
          value={loading ? '...' : (f.pagados_activos ?? 0).toLocaleString()}
          sub={`Conversión: ${r.tasa_pago_pct ?? 0}%`}
          tone="emerald"
        />
        <KpiCard
          icon={Wallet}
          label="Recaudado Match"
          value={loading ? '...' : formatMoneda(r.total_recaudado)}
          sub="Pagos aprobados"
          tone="rose"
        />
      </div>

      {/* Embudo visual + Estados en Sistema */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">Embudo de Conversión</h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Haz clic en cualquier hito del embudo para ver su detalle
              </p>
            </div>
            {(f.sin_telefono_meta ?? 0) > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                <EyeOff size={12} /> {f.sin_telefono_meta} Meta sin tel.
              </span>
            )}
          </div>

          {/* Embudo centrado */}
          <div className="flex flex-col items-center gap-1.5 py-1">
            {funnelPasos.map((paso) => {
              const seleccionado = hitoActivo === paso.key;
              return (
                <button
                  key={paso.key}
                  type="button"
                  onClick={() => setHitoActivo(paso.key)}
                  style={{ width: `${paso.widthPct}%` }}
                  className={`group relative flex items-center justify-between px-4 py-2.5 rounded-xl bg-gradient-to-r ${paso.bg} text-white shadow-sm transition-all duration-300 hover:brightness-110 ${
                    seleccionado ? 'ring-2 ring-offset-2 ring-emerald-400 dark:ring-offset-slate-900 scale-[1.01]' : 'opacity-95'
                  }`}
                >
                  <span className="text-xs font-bold truncate pr-2 text-left">{paso.label}</span>
                  <div className="flex items-baseline gap-2 shrink-0">
                    <span className="text-base font-black leading-none">{paso.count.toLocaleString()}</span>
                    <span className="text-[11px] font-semibold text-white/80">{paso.pctTotal}%</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Panel de detalle del hito seleccionado */}
          {pasoSeleccionado && (
            <div className="mt-4 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                    Hito seleccionado
                  </span>
                  <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                    · {pasoSeleccionado.label}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{pasoSeleccionado.desc}</p>
                <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  <span>
                    Total: <strong className="text-slate-900 dark:text-white">{pasoSeleccionado.count}</strong> ({pasoSeleccionado.pctTotal}% del embudo)
                  </span>
                  {pasoSeleccionado.pctPasoPrevio && (
                    <span>
                      Retención paso previo: <strong className="text-emerald-600 dark:text-emerald-400">{pasoSeleccionado.pctPasoPrevio}%</strong>
                    </span>
                  )}
                  {pasoSeleccionado.caida > 0 && (
                    <span>
                      Caída desde paso anterior: <strong className="text-rose-500">-{pasoSeleccionado.caida}</strong>
                    </span>
                  )}
                </div>
              </div>

              {pasoSeleccionado.tablaEstado && (
                <button
                  type="button"
                  onClick={() => setEstadoFiltro(pasoSeleccionado.tablaEstado)}
                  className="shrink-0 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
                >
                  Filtrar tabla abajo
                </button>
              )}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">Estado Actual en Sistema G+</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              Clasificación de los {f.total_conversaciones ?? 0} contactos según matrícula y pagos
            </p>

            <div className="space-y-2.5">
              {Object.entries(ESTADOS_META).map(([key, meta]) => {
                const count = es[key] ?? 0;
                const Icon = meta.icon;
                const pct = f.total_conversaciones ? ((count / f.total_conversaciones) * 100).toFixed(1) : '0.0';
                return (
                  <div key={key} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold ${meta.badge}`}>
                      <Icon size={12} /> {meta.label}
                    </span>
                    <div className="text-right">
                      <span className="text-sm font-black text-slate-900 dark:text-white">{count}</span>
                      <span className="text-[11px] text-slate-400 ml-1.5">({pct}%)</span>
                    </div>
                  </div>
                );
              })}

              <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300">
                  Contacto suelto (no registrado)
                </span>
                <div className="text-right">
                  <span className="text-sm font-black text-slate-900 dark:text-white">{es.contacto_suelto ?? 0}</span>
                  <span className="text-[11px] text-slate-400 ml-1.5">
                    ({f.total_conversaciones ? (((es.contacto_suelto ?? 0) / f.total_conversaciones) * 100).toFixed(1) : '0.0'}%)
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Gráfico de actividad: 24 horas del día (picos) vs Diaria */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              {vistaGrafico === 'hora'
                ? 'Actividad Promedio por Hora del Día (00h – 23h)'
                : 'Actividad Diaria del Agente'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {vistaGrafico === 'hora'
                ? 'Promedio diario de mensajes por franja horaria (Lima) para detectar horas pico'
                : `Mensajes por fecha ${filtroModo === 'todo' ? '(últimos 30 días)' : '(periodo seleccionado)'}`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {vistaGrafico === 'hora' && horaPico && horaPico.prom_total > 0 && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                <Flame size={12} /> Hora pico: {horaPico.label} ({horaPico.prom_total} msgs/día)
              </span>
            )}
            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-semibold">
              <button
                type="button"
                onClick={() => setVistaGrafico('hora')}
                className={`px-2.5 py-1 rounded-lg transition ${
                  vistaGrafico === 'hora'
                    ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Por Hora (24h)
              </button>
              <button
                type="button"
                onClick={() => setVistaGrafico('dia')}
                className={`px-2.5 py-1 rounded-lg transition ${
                  vistaGrafico === 'dia'
                    ? 'bg-white dark:bg-slate-700 text-emerald-600 dark:text-emerald-300 shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Por Día
              </button>
            </div>
          </div>
        </div>

        <div className="h-64 w-full">
          {vistaGrafico === 'hora' ? (
            data?.actividad_por_hora?.length ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.actividad_por_hora} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.18} />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip
                    formatter={(val, name) => [`${val} msgs/día`, name]}
                    labelFormatter={(lbl) => `Franja ${lbl}`}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar dataKey="prom_cliente" name="Prom. Cliente / día" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="prom_bot" name="Prom. Bot / día" fill="#10b981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                {loading ? 'Cargando franjas horarias...' : 'Sin datos en el periodo seleccionado'}
              </div>
            )
          ) : data?.actividad_diaria?.length ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.actividad_diaria} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" opacity={0.18} />
                <XAxis dataKey="fecha" tick={{ fontSize: 11 }} tickFormatter={(v) => v.slice(5)} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="mensajes_cliente" name="Mensajes Cliente" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                <Bar dataKey="mensajes_bot" name="Respuestas Bot" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-xs text-slate-400">
              {loading ? 'Cargando actividad...' : 'Sin datos en el periodo seleccionado'}
            </div>
          )}
        </div>
      </div>

      {/* Tabla de leads matcheados */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900 dark:text-white">
              Leads Matcheados con Alumnos / Apoderados ({leadsFiltrados.length})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Contactos de WhatsApp que coinciden con usuarios o apoderados registrados en la academia
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={busquedaLead}
                onChange={(e) => setBusquedaLead(e.target.value)}
                placeholder="Filtrar nombre o teléfono..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100"
              />
            </div>

            <select
              value={estadoFiltro}
              onChange={(e) => setEstadoFiltro(e.target.value)}
              className="px-2.5 py-1.5 text-xs rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
            >
              <option value="todos">Todos los estados</option>
              {Object.entries(ESTADOS_META).map(([k, m]) => (
                <option key={k} value={k}>{m.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase tracking-wider text-slate-400">
                <th className="py-2.5 pr-3">Alumno / Contacto</th>
                <th className="py-2.5 px-3">Teléfono</th>
                <th className="py-2.5 px-3">Estado Sistema</th>
                <th className="py-2.5 px-3 text-center">Inscripciones</th>
                <th className="py-2.5 px-3 text-right">Pagado</th>
                <th className="py-2.5 px-3 text-center">Msgs</th>
                <th className="py-2.5 pl-3 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {leadsFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 text-center text-slate-400">
                    {loading ? 'Cargando leads...' : 'No hay leads que coincidan con el filtro'}
                  </td>
                </tr>
              ) : (
                leadsFiltrados.map((lead) => {
                  const meta = ESTADOS_META[lead.estado_sistema] || ESTADOS_META.SIN_INSCRIPCION;
                  return (
                    <tr key={lead.thread_id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                      <td className="py-2.5 pr-3">
                        <p className="font-bold text-slate-900 dark:text-white">{lead.nombre}</p>
                        {lead.contacto && (
                          <p className="text-[11px] text-slate-400">Apoderado: {lead.contacto}</p>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600 dark:text-slate-300">{lead.telefono}</td>
                      <td className="py-2.5 px-3">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${meta.badge}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center font-semibold text-slate-700 dark:text-slate-300">
                        {lead.total_inscripciones}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-800 dark:text-slate-200">
                        {formatMoneda(lead.monto_pagado)}
                      </td>
                      <td className="py-2.5 px-3 text-center text-slate-500">
                        {lead.total_msgs}
                        {lead.recibio_link_web && (
                          <span className="ml-1 text-[10px] text-violet-500 font-bold" title="Recibió link web">🔗</span>
                        )}
                      </td>
                      <td className="py-2.5 pl-3 text-right">
                        <Link
                          to={`/dashboard/admin/agente-chats?search=${encodeURIComponent(lead.wa_id)}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300 font-bold"
                        >
                          Ver chat <ArrowUpRight size={12} />
                        </Link>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default AdminAgentDashboard;
