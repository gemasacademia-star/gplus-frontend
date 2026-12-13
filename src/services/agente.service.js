import apiFetch from '../interceptors/api';
import { API_ROUTES } from '../constants/apiRoutes';
import { parseJsonResponse } from './httpHelpers';

const agenteService = {
  obtenerResumen: async () => {
    const response = await apiFetch.get(API_ROUTES.AGENTE_CHATS.RESUMEN);
    const result = await parseJsonResponse(response, 'Error al cargar resumen del agente');
    return result.data;
  },

  obtenerEstabilidad: async ({ refresh = false, signal } = {}) => {
    const url = refresh
      ? `${API_ROUTES.AGENTE_CHATS.ESTABILIDAD}?refresh=1`
      : API_ROUTES.AGENTE_CHATS.ESTABILIDAD;
    const response = await apiFetch.get(url, { signal });
    const result = await parseJsonResponse(response, 'Error al verificar estabilidad del agente');
    return result.data;
  },

  obtenerDashboard: async ({ fechaDesde = '', fechaHasta = '', refresh = false, signal } = {}) => {
    const params = new URLSearchParams();
    if (fechaDesde) params.set('fechaDesde', fechaDesde);
    if (fechaHasta) params.set('fechaHasta', fechaHasta);
    if (refresh) params.set('refresh', '1');
    const qs = params.toString();
    const url = qs ? `${API_ROUTES.AGENTE_CHATS.DASHBOARD}?${qs}` : API_ROUTES.AGENTE_CHATS.DASHBOARD;
    const response = await apiFetch.get(url, { signal });
    const result = await parseJsonResponse(response, 'Error al cargar dashboard del agente');
    return result.data;
  },

  // tipo: 'todos' | 'alumnos' | 'sueltos' | 'sin_telefono'
  listarConversaciones: async ({
    page = 1,
    limit = 25,
    search = '',
    fechaDesde = '',
    fechaHasta = '',
    tipo = 'todos',
    enMensajes = false,
    signal,
  } = {}) => {
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('limit', String(limit));
    params.set('tipo', tipo);
    if (search.trim()) params.set('search', search.trim());
    if (fechaDesde) params.set('fechaDesde', fechaDesde);
    if (fechaHasta) params.set('fechaHasta', fechaHasta);
    if (enMensajes) params.set('enMensajes', '1');

    const response = await apiFetch.get(`${API_ROUTES.AGENTE_CHATS.CONVERSACIONES}?${params.toString()}`, { signal });
    const result = await parseJsonResponse(response, 'Error al cargar conversaciones del agente');
    return result.data;
  },

  obtenerMensajes: async (threadId, { page = 1, limit = 100, signal } = {}) => {
    const params = new URLSearchParams();
    params.set('page', String(page));
    params.set('limit', String(limit));

    const response = await apiFetch.get(`${API_ROUTES.AGENTE_CHATS.MENSAJES(threadId)}?${params.toString()}`, { signal });
    const result = await parseJsonResponse(response, 'Error al cargar mensajes de la conversación');
    return result.data;
  },
};

export default agenteService;
