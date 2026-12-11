# zS WoodStore

Aplicacion Angular para inventario, clientes, proveedores, cotizaciones y Shipment Tally.

## Stack

- Angular 20
- Supabase Auth
- Supabase Postgres
- jsPDF/html2canvas para generar PDF de Shipment Tally

## Desarrollo local

1. Instalar dependencias:

```bash
npm ci --legacy-peer-deps
```

2. El proyecto ya esta conectado al Supabase `joubpnwapwvuvoziewzt`. Para recrear la base desde cero, ejecutar:

```text
supabase/schema.sql
```

3. Configurar `src/environments/environment.ts`:

```ts
export const environment = {
  production: false,
  supabaseUrl: 'https://TU-PROYECTO.supabase.co',
  supabasePublishableKey: 'TU_PUBLISHABLE_KEY'
};
```

4. Iniciar la app:

```bash
npm start
```

La app abre en `http://localhost:4200/`.

Para desarrollo con HTTPS (`https://localhost:4200/`):

```bash
npm run start:ssl
```

## Docker y Kubernetes

Ver [DOCKER-KUBERNETES.md](DOCKER-KUBERNETES.md): `docker build -t woodstore:1.0 .`,
`docker compose up -d` (http://localhost:8080) y `kubectl apply -k k8s` (http://localhost:30080).

## Seguridad (SSL, SSH y roles)

Ver [SEGURIDAD.md](SEGURIDAD.md): HTTPS forzado, cabeceras de seguridad, certificados,
configuracion de llaves SSH en el equipo del cliente y permisos por rol
(`src/app/services/permisos.config.ts`).

## Despliegue

El proyecto incluye configuracion para:

- GitHub Pages: `.github/workflows/angular-pages.yml`
- Vercel: `vercel.json`
- Netlify: `netlify.toml`

URL publica esperada en GitHub Pages:

```text
https://wooodstore.github.io/zS-WoodStore/
```

Configura estas variables/secretos en la plataforma elegida:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`

Nunca uses la `service_role` key en Angular; esa llave solo pertenece a servidores privados.

## Comandos utiles

```bash
npm run build
npm run build:prod
npm run test
```
