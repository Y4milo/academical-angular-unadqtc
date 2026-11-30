export const environment = {
  production: true,
  apiUrl: 'https://academical.unadqtc.edu.pe/api',
  apiBaseUrl: 'https://academical.unadqtc.edu.pe',
  tokenKey: 'OtiProduction@2025.UNADQTC',
  baseUrl: 'https://academical.unadqtc.edu.pe',
  storage: 'https://academical.unadqtc.edu.pe/storage',
  // Tiempo real: null hasta que el servidor tenga su Reverb (ver docs/design/reverb-academical-propuesta.md de la API). Al desplegarlo:
  // realtime: { key: '<REVERB_APP_KEY pública del servidor>' }. Sin él, las pantallas se comportan como antes.
  realtime: null,
};
