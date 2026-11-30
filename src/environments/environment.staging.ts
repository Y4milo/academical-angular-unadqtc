export const environment = {
  production: true,
  apiUrl: 'https://academical.staging.unadqtc.edu.pe/api',
  apiBaseUrl: 'https://academical.staging.unadqtc.edu.pe',
  tokenKey: 'OtiProduction@2025.UNADQTC',
  baseUrl: 'https://academical.staging.unadqtc.edu.pe',
  storage: 'https://academical.staging.unadqtc.edu.pe/storage',
  // Tiempo real: el Reverb de staging (127.0.0.1:8083 detrás de nginx, `location /app`). La clave es PÚBLICA por diseño (viaja en el front);
  // el secreto vive solo en el .env de la API del servidor. El host, el puerto y TLS salen de la página.
  realtime: { key: 'djx1nzydevqolox1sp1r' },
};
