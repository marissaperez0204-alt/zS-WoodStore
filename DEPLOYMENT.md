# zS WoodStore deployment

## Estado actual

- Frontend: Angular estatico.
- Backend/Base de datos: Supabase `joubpnwapwvuvoziewzt`.
- Produccion recomendada inicial: GitHub Pages.
- URL esperada: `https://wooodstore.github.io/zS-WoodStore/`.

## GitHub Pages

1. En GitHub abre `Settings > Pages`.
2. En `Build and deployment`, elige `Source: GitHub Actions`.
3. En `Actions`, ejecuta o espera el workflow `Deploy Angular site to GitHub Pages`.
4. Cuando termine, abre `https://wooodstore.github.io/zS-WoodStore/`.
5. En `Settings > Pages` marca **Enforce HTTPS** (ver `SEGURIDAD.md`).

El workflow usa `.github/workflows/angular-pages.yml`, compila con `npm run build:pages` y publica `docs/browser`.

## Supabase Auth

En `Authentication > URL Configuration`:

- Site URL: `https://wooodstore.github.io/zS-WoodStore/`
- Additional Redirect URLs:
  - `http://localhost:4200`
  - `http://127.0.0.1:4200`
  - `https://wooodstore.github.io/zS-WoodStore/`

## Vercel o Netlify

Tambien hay configuracion lista:

- Vercel: `vercel.json`
- Netlify: `netlify.toml`

Variables necesarias si no usas los environments versionados:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`

## AWS S3 + CloudFront

Para un servidor propio con HTTPS hay una configuracion Nginx + Let's Encrypt en
`deploy/nginx/woodstore.conf` (ver `SEGURIDAD.md`).

AWS tambien sirve para este proyecto, pero requiere una cuenta AWS, bucket S3, distribucion CloudFront y dominio/SSL si se quiere URL profesional. La carpeta a publicar es el resultado de:

```bash
npm run build:prod
```

Para GitHub Pages usa:

```bash
npm run build:pages
```
