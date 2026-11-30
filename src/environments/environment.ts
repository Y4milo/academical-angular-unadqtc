export const environment = {
  production: false,

  // 🔥 usa proxy (NO pongas dominio aquí)
  apiUrl: '/api',

  // opcional (si luego necesitas URLs completas)
  apiBaseUrl: 'http://academical.test',

  baseUrl: 'http://academical.test',

  tokenKey: 'OtiProduction@2025.UNADQTC',

  storage: 'http://academical.test/storage',
  // Tiempo real (Reverb local en 8092; el proxy de ng serve pasa /app). La clave es pública; el secreto solo vive en el .env de la API.
  realtime: { key: 'academical-local' },
};
