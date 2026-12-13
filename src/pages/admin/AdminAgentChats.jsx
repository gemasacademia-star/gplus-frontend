import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  MessageSquare, Search, Phone, MapPin, Users, Calendar, Clock, Bot, User, UserCheck,
  ChevronLeft, ChevronRight, Info, X, RefreshCw, ArrowLeft, Filter, Sparkles, GraduationCap,
  HeartHandshake, Link2, EyeOff, Lock,
} from 'lucide-react';
import toast from 'react-hot-toast';
import agenteService from '../../services/agente.service';

const TZ = 'America/Lima';
const LIMITE_LISTA = 25;
const LIMITE_CHAT = 100;

// ───────────────────────── helpers de fecha (siempre hora de Lima) ─────────────────────────
const toDate = (v) => {
  const d = v ? new Date(v) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
};
const diaClave = (v) => {
  const d = toDate(v);
  return d ? d.toLocaleDateString('en-CA', { timeZone: TZ }) : '';
};
const formatHora = (v) => {
  const d = toDate(v);
  return d ? d.toLocaleTimeString('es-PE', { hour: '2-digit', minute: '2-digit', timeZone: TZ }) : '';
};
const formatFechaLista = (v) => {
  const d = toDate(v);
  if (!d) return '';
  const hoy = diaClave(new Date());
  const ayer = diaClave(new Date(Date.now() - 864e5));
  const clave = diaClave(d);
  if (clave === hoy) return formatHora(d);
  if (clave === ayer) return 'Ayer';
  return d.toLocaleDateString('es-PE', { day: '2-digit', month: '2-digit', year: '2-digit', timeZone: TZ });
};
const formatFechaDivisor = (v) => {
  const d = toDate(v);
  if (!d) return '';
  const clave = diaClave(d);
  if (clave === diaClave(new Date())) return 'Hoy';
  if (clave === diaClave(new Date(Date.now() - 864e5))) return 'Ayer';
  return d.toLocaleDateString('es-PE', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric', timeZone: TZ });
};
const formatSegundos = (seg) => {
  if (seg === null || seg === undefined || Number.isNaN(Number(seg))) return null;
  const s = Number(seg);
  if (s < 60) return `+${s}s`;
  if (s < 3600) return `+${Math.floor(s / 60)}m ${s % 60}s`;
  return `+${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`;
};

const parseEmoji = (metadata) => {
  if (!metadata) return null;
  if (typeof metadata === 'object') return metadata.emoji || null;
  try {
    return JSON.parse(metadata)?.emoji || null;
  } catch {
    return null;
  }
};

// ───────────────────────── identidad del chat (alumno / apoderado / suelto / Meta) ─────────────────────────
const CATEGORIAS = {
  alumno: {
    label: 'Alumno', icon: GraduationCap,
    avatar: 'from-emerald-500 to-teal-600',
    chip: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300',
  },
  contacto: {
    label: 'Apoderado', icon: HeartHandshake,
    avatar: 'from-violet-500 to-purple-600',
    chip: 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300',
  },
  suelto: {
    label: 'Suelto', icon: Phone,
    avatar: 'from-sky-500 to-blue-600',
    chip: 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300',
  },
  meta: {
    label: 'Sin teléfono', icon: EyeOff,
    avatar: 'from-amber-400 to-orange-500',
    chip: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300',
  },
};

const resolverIdentidad = (conv) => {
  const coincidencias = conv?.vinculo?.coincidencias || [];
  const alumno = coincidencias.find((c) => c.tipo === 'alumno');
  const contacto = coincidencias.find((c) => c.tipo === 'contacto');
  const idCorto = String(conv?.wa_id || '').replace(/^PE\./, '').slice(-6);

  if (alumno) {
    return { categoria: 'alumno', titulo: alumno.nombre, detalle: conv.telefono || conv.vinculo?.telefono || conv.telefono_detectado };
  }
  if (contacto) {
    return {
      categoria: 'contacto',
      titulo: contacto.contacto || 'Apoderado',
      detalle: `${contacto.relacion || 'Contacto'} de ${contacto.nombre}`,
    };
  }
  if (conv?.tipo_id === 'meta') {
    return {
      categoria: 'meta',
      titulo: conv.nombre_declarado_posible ? `${conv.nombre_declarado_posible} · Usuario Meta` : `Usuario Meta ···${idCorto}`,
      detalle: conv.telefono_detectado ? `Tel. en el chat: ${conv.telefono_detectado}` : conv.wa_id,
    };
  }
  return {
    categoria: 'suelto',
    titulo: conv?.telefono || conv?.wa_id,
    detalle: conv?.nombre_declarado_posible ? `Dice llamarse ${conv.nombre_declarado_posible}` : conv?.pais_o_tipo_id,
  };
};

// ───────────────────────── piezas de UI ─────────────────────────
const Avatar = ({ conv, size = 'md' }) => {
  const { categoria } = resolverIdentidad(conv);
  const cfg = CATEGORIAS[categoria];
  const Icon = cfg.icon;
  const emoji = parseEmoji(conv?.metadata_conversacion);
  const dim = size === 'lg' ? 'w-12 h-12 text-xl' : 'w-11 h-11 text-lg';
  return (
    <div className={`relative ${dim} rounded-full bg-gradient-to-br ${cfg.avatar} text-white flex items-center justify-center shrink-0 shadow-sm`}>
      {emoji ? <span>{emoji}</span> : <Icon size={size === 'lg' ? 20 : 18} />}
      {(categoria === 'alumno' || categoria === 'contacto') && (
        <span className="absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full bg-white dark:bg-slate-900 flex items-center justify-center">
          <UserCheck size={10} className="text-emerald-600" />
        </span>
      )}
    </div>
  );
};

const CategoriaChip = ({ categoria }) => {
  const cfg = CATEGORIAS[categoria];
  return <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${cfg.chip}`}>{cfg.label}</span>;
};

/** Texto estilo WhatsApp: saltos de línea y *negritas*. */
const WhatsAppText = ({ text }) => {
  if (!text) return null;
  return (
    <div className="space-y-1 text-[13.5px] leading-relaxed break-words">
      {String(text).split('\n').map((line, i) => (
        <p key={i} className="min-h-[1em]">
          {line.split(/(\*[^*]+\*)/g).map((part, j) =>
            part.length > 2 && part.startsWith('*') && part.endsWith('*')
              ? <strong key={j} className="font-bold">{part.slice(1, -1)}</strong>
              : <React.Fragment key={j}>{part}</React.Fragment>
          )}
        </p>
      ))}
    </div>
  );
};

const ConversacionSkeleton = () => (
  <div className="px-3.5 py-3 flex items-start gap-3 animate-pulse">
    <div className="w-11 h-11 rounded-full bg-slate-200 dark:bg-slate-800" />
    <div className="flex-1 space-y-2 pt-1">
      <div className="h-3 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
      <div className="h-2.5 w-full rounded bg-slate-100 dark:bg-slate-800/70" />
      <div className="h-2.5 w-1/3 rounded bg-slate-100 dark:bg-slate-800/70" />
    </div>
  </div>
);

const ConversacionItem = React.memo(({ conv, activa, onSelect }) => {
  const { categoria, titulo, detalle } = resolverIdentidad(conv);
  return (
    <button
      onClick={() => onSelect(conv.thread_id)}
      className={`w-full text-left px-3.5 py-3 flex items-start gap-3 transition-colors border-l-[3px] ${
        activa
          ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-500'
          : 'border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50'
      }`}
    >
      <Avatar conv={conv} />
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <span className="font-bold text-[13.5px] text-slate-900 dark:text-white truncate">{titulo}</span>
          <span className="text-[11px] text-slate-400 shrink-0">{formatFechaLista(conv.ultima_fecha)}</span>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{detalle}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
          <span className="mr-1">{conv.ultimo_quien === 'Bot' ? '🤖' : '👤'}</span>
          {conv.ultimo_mensaje || 'Sin mensajes de texto'}
        </p>
        <div className="flex flex-wrap items-center gap-1 mt-1.5">
          <CategoriaChip categoria={categoria} />
          {conv.zona_mencionada && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300 truncate max-w-[110px]">
              📍 {conv.zona_mencionada}
            </span>
          )}
          {conv.sede_mencionada && (
            <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
              🏟 {conv.sede_mencionada}
            </span>
          )}
          <span className="ml-auto text-[10px] font-bold text-slate-400">{conv.total_mensajes} msgs</span>
        </div>
      </div>
    </button>
  );
});
ConversacionItem.displayName = 'ConversacionItem';

const TABS = [
  { id: 'todos', label: 'Todos' },
  { id: 'alumnos', label: 'Alumnos' },
  { id: 'sueltos', label: 'Sueltos' },
  { id: 'sin_telefono', label: 'Sin tel.' },
];

const FilaPerfil = ({ icon: Icon, color, label, children }) => (
  <div className="flex items-start gap-2.5">
    <Icon size={14} className={`${color} mt-0.5 shrink-0`} />
    <div className="min-w-0">
      <span className="text-[10px] font-bold uppercase text-slate-400 block">{label}</span>
      <span className="text-slate-800 dark:text-slate-200 font-medium break-words">{children}</span>
    </div>
  </div>
);

// ───────────────────────── vista principal ─────────────────────────
const AdminAgentChats = () => {
  const [searchParams] = useSearchParams();
  const initialSearch = searchParams.get('search') || '';
  const [resumen, setResumen] = useState(null);
  const [conversaciones, setConversaciones] = useState([]);
  const [pagination, setPagination] = useState({ total: 0, page: 1, totalPages: 1 });
  const [loadingList, setLoadingList] = useState(true);

  const [tipo, setTipo] = useState('todos');
  const [searchInput, setSearchInput] = useState(initialSearch);
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [enMensajes, setEnMensajes] = useState(false);
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [page, setPage] = useState(1);

  const [selectedThreadId, setSelectedThreadId] = useState(null);
  const [chatPerfil, setChatPerfil] = useState(null);
  const [mensajes, setMensajes] = useState([]);
  const [msgPagination, setMsgPagination] = useState({ total: 0, page: 1, hasMoreOlder: false });
  const [loadingChat, setLoadingChat] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [showProfilePanel, setShowProfilePanel] = useState(true);

  const mensajesRef = useRef(null);
  const listaAbort = useRef(null);
  const chatAbort = useRef(null);

  // Debounce del buscador; al cambiar cualquier filtro volvemos a la página 1.
  useEffect(() => {
    const t = setTimeout(() => {
      setSearchQuery(searchInput);
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const cargarResumen = useCallback(async () => {
    try {
      setResumen(await agenteService.obtenerResumen());
    } catch (err) {
      console.error(err);
    }
  }, []);

  const cargarConversaciones = useCallback(async () => {
    listaAbort.current?.abort();
    const controller = new AbortController();
    listaAbort.current = controller;
    setLoadingList(true);
    try {
      const data = await agenteService.listarConversaciones({
        page, limit: LIMITE_LISTA, search: searchQuery, fechaDesde, fechaHasta, tipo, enMensajes, signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      setConversaciones(data.conversaciones || []);
      setPagination(data.pagination || { total: 0, page: 1, totalPages: 1 });
      setLoadingList(false);
    } catch (err) {
      if (err?.name === 'AbortError') return; // llegó una búsqueda más nueva
      toast.error(err.message || 'No se pudieron cargar las conversaciones');
      setLoadingList(false);
    }
  }, [page, searchQuery, fechaDesde, fechaHasta, tipo, enMensajes]);

  useEffect(() => { cargarResumen(); }, [cargarResumen]);
  useEffect(() => { cargarConversaciones(); }, [cargarConversaciones]);
  useEffect(() => () => { listaAbort.current?.abort(); chatAbort.current?.abort(); }, []);

  const irAlFinal = () => {
    requestAnimationFrame(() => {
      const el = mensajesRef.current;
      if (el) el.scrollTop = el.scrollHeight; // scroll del contenedor, no de toda la página
    });
  };

  const abrirConversacion = useCallback(async (threadId) => {
    chatAbort.current?.abort();
    const controller = new AbortController();
    chatAbort.current = controller;
    setSelectedThreadId(threadId);
    setLoadingChat(true);
    setMensajes([]);
    try {
      const data = await agenteService.obtenerMensajes(threadId, { page: 1, limit: LIMITE_CHAT, signal: controller.signal });
      if (controller.signal.aborted) return;
      setChatPerfil(data.perfil || null);
      setMensajes(data.mensajes || []);
      setMsgPagination(data.pagination || { total: 0, page: 1, hasMoreOlder: false });
      setLoadingChat(false);
      irAlFinal();
    } catch (err) {
      if (err?.name === 'AbortError') return;
      toast.error(err.message || 'Error al abrir la conversación');
      setLoadingChat(false);
    }
  }, []);

  const cargarMensajesAnteriores = async () => {
    if (!selectedThreadId || !msgPagination.hasMoreOlder || loadingOlder) return;
    const el = mensajesRef.current;
    const alturaPrevia = el?.scrollHeight || 0;
    setLoadingOlder(true);
    try {
      const data = await agenteService.obtenerMensajes(selectedThreadId, { page: msgPagination.page + 1, limit: LIMITE_CHAT });
      setMensajes((prev) => [...(data.mensajes || []), ...prev]);
      setMsgPagination(data.pagination || msgPagination);
      // Mantiene la posición de lectura al insertar mensajes arriba.
      requestAnimationFrame(() => { if (el) el.scrollTop = el.scrollHeight - alturaPrevia; });
    } catch (err) {
      toast.error(err.message || 'Error al cargar mensajes anteriores');
    } finally {
      setLoadingOlder(false);
    }
  };

  const refrescarTodo = () => {
    cargarResumen();
    cargarConversaciones();
    if (selectedThreadId) abrirConversacion(selectedThreadId);
  };

  const cambiarTipo = (nuevo) => { setTipo(nuevo); setPage(1); };
  const hayFiltros = Boolean(searchInput || fechaDesde || fechaHasta || tipo !== 'todos');
  const limpiarFiltros = () => {
    setSearchInput(''); setSearchQuery(''); setFechaDesde(''); setFechaHasta(''); setTipo('todos'); setPage(1);
  };

  const identidadChat = useMemo(() => (chatPerfil ? resolverIdentidad(chatPerfil) : null), [chatPerfil]);

  const pegarTelefono = (e) => {
    // Pegar "+51 907 249 324" o "(51) 907-249-324": el servidor ignora espacios, guiones y +51.
    const texto = e.clipboardData?.getData('text') || '';
    if (/^[\d\s+()-]{7,}$/.test(texto)) {
      e.preventDefault();
      setSearchInput(texto.trim());
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-5.5rem)] md:h-[calc(100vh-2.5rem)] gap-3">
      {/* Encabezado */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl px-4 py-3 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-sm">
            <MessageSquare size={20} />
          </div>
          <div>
            <h1 className="text-lg font-black tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
              Chats del Agente IA
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                WhatsApp Bot
              </span>
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Conversaciones cruzadas con tus alumnos por número de teléfono
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {resumen && (
            <>
              <div className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Chats </span>
                <strong className="text-slate-900 dark:text-white">{resumen.total_conversaciones.toLocaleString()}</strong>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Mensajes </span>
                <strong className="text-slate-900 dark:text-white">{resumen.total_mensajes.toLocaleString()}</strong>
              </div>
              <div className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-xs">
                <span className="text-emerald-600 dark:text-emerald-300">Hoy </span>
                <strong className="text-emerald-700 dark:text-emerald-200">{resumen.mensajes_hoy.toLocaleString()}</strong>
              </div>
            </>
          )}
          <button
            onClick={refrescarTodo}
            className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-colors"
            title="Actualizar"
          >
            <RefreshCw size={16} className={loadingList ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Contenedor estilo WhatsApp Web */}
      <div className="flex-1 min-h-0 flex bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-sm">
        {/* ── Bandeja ── */}
        <div className={`${selectedThreadId ? 'hidden md:flex' : 'flex'} w-full md:w-[350px] lg:w-[380px] flex-col border-r border-slate-200 dark:border-slate-800`}>
          <div className="p-3 border-b border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  onPaste={pegarTelefono}
                  placeholder="Teléfono (con o sin +51), nombre o texto…"
                  className="w-full pl-9 pr-8 py-2 text-sm rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/40"
                />
                {searchInput && (
                  <button onClick={() => setSearchInput('')} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600">
                    <X size={14} />
                  </button>
                )}
              </div>
              <button
                onClick={() => setShowFilters((v) => !v)}
                className={`p-2 rounded-xl border transition-colors ${
                  showFilters || fechaDesde || fechaHasta
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-700 dark:bg-emerald-900/30 dark:border-emerald-700 dark:text-emerald-300'
                    : 'bg-slate-100 border-transparent text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                }`}
                title="Más filtros"
              >
                <Filter size={16} />
              </button>
            </div>

            {/* Pestañas: alumnos vinculados vs. contactos sueltos */}
            <div className="flex gap-1 overflow-x-auto [scrollbar-width:none]">
              {TABS.map((t) => {
                const activo = tipo === t.id;
                const n = resumen?.por_tipo?.[t.id];
                return (
                  <button
                    key={t.id}
                    onClick={() => cambiarTipo(t.id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-colors ${
                      activo
                        ? 'bg-emerald-600 text-white shadow-sm'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                    }`}
                  >
                    {t.label}
                    {n !== undefined && (
                      <span className={`text-[10px] px-1.5 rounded-full ${activo ? 'bg-white/25' : 'bg-white dark:bg-slate-900 text-slate-500'}`}>
                        {n}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {showFilters && (
              <div className="grid grid-cols-2 gap-2 pt-0.5">
                <label className="block">
                  <span className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Desde</span>
                  <input type="date" value={fechaDesde} onChange={(e) => { setFechaDesde(e.target.value); setPage(1); }}
                    className="w-full px-2 py-1.5 text-xs rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white" />
                </label>
                <label className="block">
                  <span className="block text-[10px] font-bold uppercase text-slate-400 mb-1">Hasta</span>
                  <input type="date" value={fechaHasta} onChange={(e) => { setFechaHasta(e.target.value); setPage(1); }}
                    className="w-full px-2 py-1.5 text-xs rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-white" />
                </label>
                <label className="col-span-2 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input type="checkbox" checked={enMensajes} onChange={(e) => { setEnMensajes(e.target.checked); setPage(1); }} className="accent-emerald-600" />
                  Buscar también dentro de los mensajes (lento: solo si lo necesitas)
                </label>
              </div>
            )}

            {hayFiltros && (
              <button onClick={limpiarFiltros} className="text-xs text-red-500 hover:underline">Limpiar filtros</button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
            {loadingList && conversaciones.length === 0 ? (
              Array.from({ length: 7 }).map((_, i) => <ConversacionSkeleton key={i} />)
            ) : conversaciones.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-400">
                <Search size={28} className="mx-auto mb-2 opacity-40" />
                No se encontraron conversaciones.
              </div>
            ) : (
              <div className={loadingList ? 'opacity-60 transition-opacity' : 'transition-opacity'}>
                {conversaciones.map((conv) => (
                  <ConversacionItem
                    key={conv.thread_id}
                    conv={conv}
                    activa={selectedThreadId === conv.thread_id}
                    onSelect={abrirConversacion}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="p-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
            <span>Pág. {pagination.page} / {pagination.totalPages} · {pagination.total} chats</span>
            <div className="flex items-center gap-1">
              <button disabled={page <= 1 || loadingList} onClick={() => setPage((p) => p - 1)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"><ChevronLeft size={16} /></button>
              <button disabled={page >= pagination.totalPages || loadingList} onClick={() => setPage((p) => p + 1)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"><ChevronRight size={16} /></button>
            </div>
          </div>
        </div>

        {/* ── Hilo de mensajes ── */}
        <div className={`${selectedThreadId ? 'flex' : 'hidden md:flex'} flex-1 flex-col min-w-0 bg-[#efeae2] dark:bg-slate-950 relative`}>
          {!selectedThreadId ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
              <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4">
                <MessageSquare size={32} />
              </div>
              <h2 className="text-lg font-bold text-slate-800 dark:text-white">Selecciona una conversación</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mt-1">
                Elige un perfil de la izquierda para ver cómo respondió el bot. Usa las pestañas para separar a tus
                alumnos de los contactos sueltos.
              </p>
            </div>
          ) : (
            <>
              <div className="px-4 py-3 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <button onClick={() => setSelectedThreadId(null)}
                    className="md:hidden p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300">
                    <ArrowLeft size={18} />
                  </button>
                  {chatPerfil && <Avatar conv={chatPerfil} size="lg" />}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">
                        {identidadChat?.titulo || 'Cargando…'}
                      </h3>
                      {identidadChat && <CategoriaChip categoria={identidadChat.categoria} />}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {chatPerfil?.telefono || chatPerfil?.wa_id}
                      {chatPerfil?.titulo_conversacion ? ` · ${chatPerfil.titulo_conversacion}` : ''}
                      {msgPagination.total > 0 ? ` · ${msgPagination.total} mensajes` : ''}
                    </p>
                  </div>
                </div>
                <button onClick={() => setShowProfilePanel((v) => !v)}
                  className={`hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                    showProfilePanel
                      ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}>
                  <Info size={15} /> Perfil
                </button>
              </div>

              <div
                ref={mensajesRef}
                className="flex-1 overflow-y-auto px-3 sm:px-6 py-4 space-y-2 bg-[radial-gradient(circle_at_1px_1px,rgba(0,0,0,0.045)_1px,transparent_0)] [background-size:22px_22px]"
              >
                {msgPagination.hasMoreOlder && (
                  <div className="flex justify-center pb-3">
                    <button onClick={cargarMensajesAnteriores} disabled={loadingOlder}
                      className="px-4 py-1.5 rounded-full bg-white/95 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 shadow-sm hover:bg-white transition disabled:opacity-60">
                      {loadingOlder ? 'Cargando…' : 'Cargar mensajes anteriores'}
                    </button>
                  </div>
                )}

                {loadingChat ? (
                  <div className="space-y-3 animate-pulse">
                    {[60, 40, 70, 50].map((w, i) => (
                      <div key={i} className={`flex ${i % 2 ? 'justify-end' : 'justify-start'}`}>
                        <div className="h-14 rounded-2xl bg-white/70 dark:bg-slate-800/70" style={{ width: `${w}%` }} />
                      </div>
                    ))}
                  </div>
                ) : mensajes.length === 0 ? (
                  <div className="text-center py-12 text-sm text-slate-500">No hay mensajes de texto en esta conversación.</div>
                ) : (
                  mensajes.map((m, idx) => {
                    const esBot = m.quien === 'Bot';
                    const nuevoDia = idx === 0 || diaClave(m.fecha) !== diaClave(mensajes[idx - 1].fecha);
                    const delta = formatSegundos(m.segundos_desde_anterior);
                    return (
                      <React.Fragment key={m.id}>
                        {nuevoDia && (
                          <div className="flex justify-center my-3 sticky top-0 z-10">
                            <span className="px-3 py-1 rounded-full bg-white/95 dark:bg-slate-800/95 text-[11px] font-semibold text-slate-600 dark:text-slate-300 shadow-sm capitalize">
                              {formatFechaDivisor(m.fecha)}
                            </span>
                          </div>
                        )}
                        <div className={`flex ${esBot ? 'justify-end' : 'justify-start'}`}>
                          <div className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-3.5 py-2.5 shadow-sm ${
                            esBot
                              ? 'bg-[#d9fdd3] dark:bg-emerald-900/70 text-slate-900 dark:text-emerald-50 rounded-tr-sm'
                              : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 rounded-tl-sm'
                          }`}>
                            <div className="flex items-center justify-between gap-3 mb-1 text-[10px] font-bold opacity-70">
                              <span className="flex items-center gap-1">
                                {esBot ? <Bot size={12} /> : <User size={12} />}
                                {m.quien} · Turno #{m.turno}
                              </span>
                              <span>#{m.orden}</span>
                            </div>
                            <WhatsAppText text={m.mensaje} />
                            <div className="flex items-center justify-end gap-2 mt-1.5 text-[10px] opacity-60">
                              {delta && <span className="flex items-center gap-0.5"><Clock size={10} />{delta}</span>}
                              <span>{formatHora(m.fecha)}</span>
                            </div>
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  })
                )}
              </div>

              <div className="px-4 py-2 bg-white/90 dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center justify-center gap-2 text-[11px] text-slate-500">
                <Lock size={12} /> Vista de solo lectura · las respuestas las envía el agente automáticamente
              </div>
            </>
          )}
        </div>

        {/* ── Perfil ── */}
        {selectedThreadId && showProfilePanel && chatPerfil && (
          <div className="hidden lg:flex w-[310px] flex-col border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-y-auto">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Sparkles size={15} className="text-emerald-500" /> Perfil del cliente
              </h4>
              <button onClick={() => setShowProfilePanel(false)} className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400">
                <X size={16} />
              </button>
            </div>

            <div className="p-4 space-y-4 text-xs">
              <div className="flex flex-col items-center text-center gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                <Avatar conv={chatPerfil} size="lg" />
                <div>
                  <p className="font-bold text-sm text-slate-900 dark:text-white">{identidadChat?.titulo}</p>
                  <p className="text-slate-500 dark:text-slate-400">{chatPerfil.telefono || chatPerfil.telefono_detectado || chatPerfil.wa_id}</p>
                </div>
                {identidadChat && <CategoriaChip categoria={identidadChat.categoria} />}
              </div>

              {/* Vínculo con alumnos */}
              <div className="space-y-2">
                <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1.5">
                  <Link2 size={12} /> Vínculo con la academia
                </span>
                {chatPerfil.vinculo?.coincidencias?.length ? (
                  <div className="space-y-2">
                    {chatPerfil.vinculo.coincidencias.map((c, i) => (
                      <div key={`${c.alumno_id}-${c.tipo}-${i}`} className="p-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-100 dark:border-emerald-900/40">
                        <p className="font-bold text-emerald-800 dark:text-emerald-200">{c.nombre}</p>
                        <p className="text-emerald-700/80 dark:text-emerald-300/80">
                          {c.tipo === 'alumno' ? 'Teléfono del alumno' : `${c.relacion || 'Contacto'}: ${c.contacto}`}
                          {c.activo === false ? ' · inactivo' : ''}
                        </p>
                        <p className="text-[10px] text-slate-400 mt-0.5">ID alumno #{c.alumno_id}</p>
                      </div>
                    ))}
                    {chatPerfil.vinculo.origen === 'texto' && (
                      <p className="text-[11px] text-slate-500">Vinculado por un número que el cliente escribió en el chat.</p>
                    )}
                  </div>
                ) : chatPerfil.tipo_id === 'meta' ? (
                  <p className="p-2.5 rounded-xl bg-amber-50 dark:bg-amber-900/20 text-amber-800 dark:text-amber-200 leading-relaxed">
                    Este usuario escribe desde un identificador de Meta (<strong>{chatPerfil.wa_id}</strong>) y WhatsApp no
                    entrega su teléfono. Si en la conversación escribe su número, se vinculará solo con el alumno.
                  </p>
                ) : (
                  <p className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300">
                    Este número no coincide con ningún alumno ni apoderado registrado: es un contacto suelto.
                  </p>
                )}
              </div>

              <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
                <FilaPerfil icon={Phone} color="text-emerald-500" label="WhatsApp / ID">
                  {chatPerfil.telefono || chatPerfil.wa_id}
                  <span className="block text-slate-500 font-normal">{chatPerfil.pais_o_tipo_id}</span>
                </FilaPerfil>
                {chatPerfil.telefono_detectado && (
                  <FilaPerfil icon={Phone} color="text-sky-500" label="Teléfono escrito en el chat">{chatPerfil.telefono_detectado}</FilaPerfil>
                )}
                {chatPerfil.nombre_declarado_posible && (
                  <FilaPerfil icon={User} color="text-slate-500" label="Nombre declarado">{chatPerfil.nombre_declarado_posible}</FilaPerfil>
                )}
                <FilaPerfil icon={MapPin} color="text-blue-500" label="Zonas mencionadas">{chatPerfil.zona_mencionada || 'No mencionada'}</FilaPerfil>
                <FilaPerfil icon={Users} color="text-purple-500" label="Público / edades">
                  {chatPerfil.publico || 'No especificado'}
                  {chatPerfil.edades_mencionadas ? ` (${chatPerfil.edades_mencionadas} años)` : ''}
                </FilaPerfil>
                <FilaPerfil icon={Calendar} color="text-amber-500" label="Sede mencionada">{chatPerfil.sede_mencionada || 'No especificada'}</FilaPerfil>
                {chatPerfil.titulo_conversacion && (
                  <FilaPerfil icon={MessageSquare} color="text-teal-500" label="Tema">{chatPerfil.titulo_conversacion}</FilaPerfil>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminAgentChats;
