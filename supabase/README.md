# Supabase setup

1. Create or open the Supabase project for WoodStore.
2. Connect the project to the GitHub repo `WooodStore/zS-WoodStore`.
3. In the GitHub Integration form, set `Working directory` to `.` because this repo has `supabase/` at the root.
4. Supabase will run migrations from `supabase/migrations`.
5. If you do not enable automatic migrations, open SQL Editor and run `schema.sql` manually.
6. In Authentication settings, use invite-only users or disable public signups for production.
7. Copy your Project URL and Publishable Key.
8. Set them in `src/environments/environment.ts` for local development, or as GitHub/Vercel/Netlify secrets for deployment.

Security by role: after assigning roles in `usuarios.rol`, run `seguridad/01_permisos_por_rol.sql` in SQL Editor (see `../SEGURIDAD.md`, section 3.4).

Never put a Supabase secret/service-role key in this Angular app. The browser must only use the publishable key.
