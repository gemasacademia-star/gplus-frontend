import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Bot, PowerOff, WifiOff, Loader2, RefreshCw } from 'lucide-react';
import agenteService from '../../services/agente.service';

const POLL_INTERVAL_MS = 2000;
const ERROR_BACKOFF_MS = 4000;
const TZ = 'America/Lima';

function formatElapsed(lastOkMs, nowMs) {
  if (!lastOkMs) return 'sin consulta';
  const diffSec = Math.max(0, Math.floor((nowMs - lastOkMs) / 1000));
  if (diffSec === 0) return 'ahora';
  if (diffSec < 60) return `hace ${diffSec}s`;
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `hace ${mins}m ${secs}s`;
}

function formatLimaDateTime(isoString) {
  if (!isoString) return '—';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('es-PE', {
    timeZone: TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

const AgentStabilityBadge = () => {
  const [estado, setEstado] = useState(null);
  const [hasError, setHasError] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [lastOkMs, setLastOkMs] = useState(null);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isChecking, setIsChecking] = useState(false);

  const timeoutRef = useRef(null);
  const abortRef = useRef(null);
  const mountedRef = useRef(true);

  const clearScheduledPoll = useCallback(() => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
  }, []);

  const fetchStatus = useCallback(async ({ refresh = false } = {}) => {
    if (!mountedRef.current) return false;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    if (refresh) {
      setIsChecking(true);
    }

    try {
      const data = await agenteService.obtenerEstabilidad({
        refresh,
        signal: controller.signal,
      });

      if (!mountedRef.current || controller.signal.aborted) return false;

      const timestamp = Date.now();
      setEstado(data);
      setHasError(false);
      setErrorMsg('');
      setLastOkMs(timestamp);
      setNowMs(timestamp);
      return true;
    } catch (err) {
      if (err?.name === 'AbortError' || !mountedRef.current) {
        return false;
      }
      setHasError(true);
      setErrorMsg(err?.message || 'Error de conexión');
      return false;
    } finally {
      if (mountedRef.current) {
        setIsChecking(false);
      }
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    const scheduleNext = (delayMs) => {
      clearScheduledPoll();
      if (!mountedRef.current || document.visibilityState === 'hidden') return;
      timeoutRef.current = setTimeout(async () => {
        const ok = await fetchStatus({ refresh: false });
        if (mountedRef.current && document.visibilityState !== 'hidden') {
          scheduleNext(ok ? POLL_INTERVAL_MS : ERROR_BACKOFF_MS);
        }
      }, delayMs);
    };

    const runImmediateAndSchedule = async () => {
      clearScheduledPoll();
      if (document.visibilityState === 'hidden') return;
      const ok = await fetchStatus({ refresh: false });
      if (mountedRef.current && document.visibilityState !== 'hidden') {
        scheduleNext(ok ? POLL_INTERVAL_MS : ERROR_BACKOFF_MS);
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        clearScheduledPoll();
        abortRef.current?.abort();
      } else {
        runImmediateAndSchedule();
      }
    };

    runImmediateAndSchedule();
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const tickInterval = setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        setNowMs(Date.now());
      }
    }, 1000);

    return () => {
      mountedRef.current = false;
      clearScheduledPoll();
      abortRef.current?.abort();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      clearInterval(tickInterval);
    };
  }, [clearScheduledPoll, fetchStatus]);

  const handleManualRefresh = async () => {
    clearScheduledPoll();
    const ok = await fetchStatus({ refresh: true });
    if (mountedRef.current && document.visibilityState !== 'hidden') {
      timeoutRef.current = setTimeout(async function pollLoop() {
        const loopOk = await fetchStatus({ refresh: false });
        if (mountedRef.current && document.visibilityState !== 'hidden') {
          timeoutRef.current = setTimeout(pollLoop, loopOk ? POLL_INTERVAL_MS : ERROR_BACKOFF_MS);
        }
      }, ok ? POLL_INTERVAL_MS : ERROR_BACKOFF_MS);
    }
  };

  const elapsed = formatElapsed(lastOkMs, nowMs);

  const tooltipText = estado
    ? [
        `Agente: ${estado.agente}`,
        `Estado: ${estado.estable ? 'ACTIVO (true)' : 'APAGADO (false)'}`,
        `Motivo: ${estado.motivo || 'Ninguno'}`,
        `Último cambio en BD: ${formatLimaDateTime(estado.updated_at)}`,
        `Última consulta: ${formatLimaDateTime(estado.consultado_en)}`,
        `Latencia BD: ${estado.latencia_ms ?? '—'} ms`,
      ].join('\n')
    : hasError
      ? `Sin conexión con estabilidad_agente: ${errorMsg}`
      : 'Verificando estado en estabilidad_agente...';

  // Estado 1: Carga inicial
  if (!estado && !hasError) {
    return (
      <div
        title={tooltipText}
        className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-1.5 sm:px-3.5 sm:py-2 shadow-sm flex items-center gap-2.5 max-w-full"
      >
        <div className="w-8 h-8 rounded-xl bg-slate-200/80 text-slate-600 flex items-center justify-center shrink-0">
          <Loader2 size={16} className="animate-spin" />
        </div>
        <div className="min-w-0">
          <p className="text-xs font-bold text-slate-700 truncate">Verificando Agente GEMAS...</p>
          <p className="text-[11px] text-slate-400 truncate hidden sm:block">Consultando estabilidad_agente</p>
        </div>
      </div>
    );
  }

  // Estado 2: Error / Sin conexión
  if (hasError) {
    return (
      <div
        title={tooltipText}
        className="rounded-2xl border border-amber-300 bg-amber-50/90 px-3 py-1.5 sm:px-3.5 sm:py-2 shadow-sm flex items-center gap-2.5 sm:gap-3 max-w-full"
      >
        <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
          <WifiOff size={16} />
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className="text-xs font-extrabold text-slate-800 truncate">Agente GEMAS</span>
            <span className="px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-amber-200/80 text-amber-900 shrink-0">
              SIN CONEXIÓN
            </span>
          </div>
          <p className="text-[11px] text-amber-800/90 truncate">
            Reintentando...{lastOkMs ? ` · última OK ${elapsed}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={handleManualRefresh}
          title="Reintentar ahora"
          className="p-1.5 rounded-lg text-amber-700 hover:bg-amber-200/60 transition-colors shrink-0"
        >
          <RefreshCw size={14} className={isChecking ? 'animate-spin' : ''} />
        </button>
      </div>
    );
  }

  const isActivo = Boolean(estado?.estable);

  // Estado 3: Activo vs Apagado
  return (
    <div
      title={tooltipText}
      className={`rounded-2xl border px-3 py-1.5 sm:px-3.5 sm:py-2 shadow-sm flex items-center gap-2.5 sm:gap-3 max-w-full transition-colors ${
        isActivo
          ? 'bg-emerald-50/90 border-emerald-200'
          : 'bg-rose-50 border-rose-300'
      }`}
    >
      <div
        className={`relative w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
          isActivo ? 'bg-emerald-500 text-white' : 'bg-rose-500 text-white'
        }`}
      >
        {isActivo ? <Bot size={16} /> : <PowerOff size={16} />}
        <span className="absolute -top-1 -right-1 flex h-2.5 w-2.5">
          <span
            className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
              isActivo ? 'bg-emerald-400' : 'bg-rose-400'
            }`}
          />
          <span
            className={`relative inline-flex rounded-full h-2.5 w-2.5 border border-white ${
              isActivo ? 'bg-emerald-500' : 'bg-rose-600'
            }`}
          />
        </span>
      </div>

      <div className="min-w-0">
        <div className="flex items-center gap-1.5">
          <span className="text-xs font-extrabold text-slate-800 truncate">Agente GEMAS</span>
          <span
            className={`px-1.5 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider shrink-0 ${
              isActivo
                ? 'bg-emerald-200/80 text-emerald-900'
                : 'bg-rose-200/90 text-rose-900'
            }`}
          >
            {isActivo ? 'ACTIVO' : 'APAGADO'}
          </span>
        </div>
        <p
          className={`text-[11px] truncate ${
            isActivo ? 'text-emerald-800/80' : 'text-rose-800/90 font-medium'
          }`}
        >
          {isActivo ? (
            <>
              Última consulta {elapsed}
              {estado?.latencia_ms != null && (
                <span className="hidden sm:inline"> · {estado.latencia_ms}ms</span>
              )}
            </>
          ) : estado?.motivo ? (
            <>
              {estado.motivo} · {elapsed}
            </>
          ) : (
            <>Detenido · última consulta {elapsed}</>
          )}
        </p>
      </div>

      <button
        type="button"
        onClick={handleManualRefresh}
        title="Consultar estabilidad ahora"
        className={`p-1.5 rounded-lg transition-colors shrink-0 ${
          isActivo
            ? 'text-emerald-700 hover:bg-emerald-200/60'
            : 'text-rose-700 hover:bg-rose-200/60'
        }`}
      >
        <RefreshCw size={14} className={isChecking ? 'animate-spin' : ''} />
      </button>
    </div>
  );
};

export default AgentStabilityBadge;
