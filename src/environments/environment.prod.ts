export const environment = {
  production: true,
  apiUrl: 'https://academical.unadqtc.edu.pe/api',
  apiBaseUrl: 'https://academical.unadqtc.edu.pe',
  tokenKey: 'OtiProduction@2025.UNADQTC',
  baseUrl: 'https://academical.unadqtc.edu.pe',
  storage: 'https://academical.unadqtc.edu.pe/storage',
  // Tiempo real: el Reverb de producción (127.0.0.1:8082 detrás de nginx, `location /app`). La clave es PÚBLICA por diseño (viaja en el front);
  // el secreto vive solo en el .env de la API del servidor. El host, el puerto y TLS salen de la página.
  realtime: { key: 'zwau7rl17ckc5b8pnag3' },
};
