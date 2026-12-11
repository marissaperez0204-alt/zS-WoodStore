# Protocolos de seguridad: SSL, SSH, niveles de acceso, documentos, auditoría, bloqueo por intentos y sesiones

Este documento explica cómo quedan instalados **SSL/TLS (HTTPS)**, **SSH** y los **tipos de
seguridad por rol** para zS WoodStore. Ninguno de estos cambios modifica los usuarios existentes.
El único cambio a la base de datos son las reglas de acceso de `supabase/seguridad/`, que se
aplican a mano (sección 3.4).

---

## 1. SSL / TLS (HTTPS)

SSL cifra todo lo que viaja entre el navegador del cliente y la aplicación: contraseñas de
inicio de sesión, tokens de Supabase, clientes, cotizaciones e inventario.

### 1.1 Qué se configuró en el proyecto

| Archivo | Qué hace |
| --- | --- |
| `src/main.ts` | Si alguien abre la app por `http://` (fuera de localhost), la redirige a `https://` antes de cargar nada. |
| `src/index.html` | Política de seguridad de contenido (CSP): el navegador solo permite conectarse a la propia app, a Supabase (`https://*.supabase.co`, `wss://*.supabase.co`) y a Google Fonts. Bloquea scripts externos. |
| `vercel.json` / `netlify.toml` | Cabeceras de seguridad: HSTS (obliga HTTPS por 2 años), CSP, anti-clickjacking (`X-Frame-Options`), `nosniff`, `Referrer-Policy` y `Permissions-Policy`. |
| `angular.json` | Se desactivó el "inline critical CSS" en producción porque inserta un `onload` en línea que la CSP bloquearía. Se agregó la configuración `ssl` para el servidor de desarrollo. |
| `scripts/generate-ssl-cert.mjs` | Genera un certificado autofirmado para probar en `https://localhost:4200`. |
| `deploy/nginx/woodstore.conf` | Configuración lista para un servidor propio con Nginx + Let's Encrypt (TLS 1.2/1.3). |

La conexión con Supabase ya usa HTTPS (`https://joubpnwapwvuvoziewzt.supabase.co`); Supabase
administra su propio certificado.

### 1.2 Activar HTTPS según dónde se publique

**GitHub Pages** (opción actual)
1. Repositorio → `Settings` → `Pages`.
2. Marcar **Enforce HTTPS**. GitHub emite y renueva el certificado solo.
3. Si se usa dominio propio: en `Custom domain` escribir el dominio, crear los registros DNS que
   indica GitHub, esperar a que aparezca el certificado y entonces marcar **Enforce HTTPS**.

GitHub Pages no permite cabeceras propias; por eso la CSP va también como `<meta>` en `index.html`.

**Vercel / Netlify**
El certificado SSL (Let's Encrypt) se emite automáticamente al conectar el dominio. Las
cabeceras de `vercel.json` / `netlify.toml` se aplican solas en el siguiente despliegue.

**Servidor propio (VPS, AWS EC2, etc.)**
Seguir las instrucciones al inicio de `deploy/nginx/woodstore.conf` (instalar certbot, emitir el
certificado y recargar Nginx). Certbot renueva el certificado automáticamente.

**Supabase** (sin tocar datos)
En `Authentication > URL Configuration` todas las URLs de producción deben empezar con
`https://`. Las de `http://localhost` solo sirven para desarrollo.

### 1.3 HTTPS en desarrollo local

```bash
npm run start:ssl
```

Genera `ssl/localhost.crt` y `ssl/localhost.key` (la primera vez) y abre la app en
`https://localhost:4200`. La carpeta `ssl/` está en `.gitignore` y nunca se sube.

Para quitar el aviso de "conexión no segura" del navegador, confiar en el certificado:

- **Windows**: doble clic en `ssl\localhost.crt` → Instalar certificado → Usuario actual →
  "Entidades de certificación raíz de confianza".
- **macOS**: `sudo security add-trusted-cert -d -r trustRoot -k /Library/Keychains/System.keychain ssl/localhost.crt`
- **Linux**: `sudo cp ssl/localhost.crt /usr/local/share/ca-certificates/ && sudo update-ca-certificates`

### 1.4 Verificar

- El navegador muestra el candado y la URL empieza con `https://`.
- Abrir la versión `http://` redirige a `https://`.
- Revisar cabeceras en https://securityheaders.com y el certificado en
  https://www.ssllabs.com/ssltest/ (meta: calificación A o superior; aplica a Vercel/Netlify/Nginx).

---

## 2. SSH en el equipo del cliente

SSH permite al cliente conectarse de forma cifrada y sin contraseña a GitHub (para actualizar el
código) y, si lo tiene, a su servidor. Se usan llaves **ed25519** protegidas con frase de paso.

### 2.1 Instalación

**Windows 10/11** (PowerShell; como Administrador la primera vez):

```powershell
powershell -ExecutionPolicy Bypass -File deploy\ssh\configurar-ssh-cliente.ps1 -Email correo@cliente.com
# con servidor propio:
powershell -ExecutionPolicy Bypass -File deploy\ssh\configurar-ssh-cliente.ps1 -Email correo@cliente.com -Servidor usuario@servidor.com
```

**macOS / Linux / Git Bash**:

```bash
bash deploy/ssh/configurar-ssh-cliente.sh correo@cliente.com
# con servidor propio:
bash deploy/ssh/configurar-ssh-cliente.sh correo@cliente.com usuario@servidor.com
```

El script:
1. Instala/activa el cliente OpenSSH y `ssh-agent` (Windows).
2. Crea la llave `~/.ssh/id_ed25519_woodstore` (pide una frase de paso: no dejarla vacía).
3. Agrega la llave al `ssh-agent`.
4. Añade a `~/.ssh/config` un bloque propio para `github.com` (y `woodstore-servidor` si se
   indicó) con cifrados modernos y sin contraseña. No modifica otras entradas del archivo y no
   se duplica si se ejecuta dos veces.
5. Muestra la llave pública para copiarla.

### 2.2 Registrar la llave pública

- **GitHub**: `Settings` → `SSH and GPG keys` → `New SSH key` → pegar la llave pública.
- **Servidor propio**: `ssh-copy-id -i ~/.ssh/id_ed25519_woodstore.pub usuario@servidor.com`

### 2.3 Usar SSH con el repositorio

```bash
ssh -T git@github.com            # debe responder "Hi <usuario>! You've successfully authenticated"
git remote set-url origin git@github.com:wooodstore/zS-WoodStore.git
git pull                          # ya funciona por SSH
```

Para entrar al servidor: `ssh woodstore-servidor`.

### 2.4 Endurecer el servidor SSH (solo si hay servidor propio)

`deploy/ssh/sshd_config.d/99-woodstore.conf` desactiva el acceso con contraseña y como `root`,
limita los intentos y fuerza criptografía moderna. **Antes de aplicarlo**, comprobar que ya se
entra con la llave en una sesión abierta:

```bash
sudo cp deploy/ssh/sshd_config.d/99-woodstore.conf /etc/ssh/sshd_config.d/
sudo sshd -t && sudo systemctl reload ssh
```

---

## 3. Tipos de seguridad: qué puede ver cada usuario

Cada usuario tiene un **rol** y cada rol solo puede abrir ciertas secciones. Las secciones
prohibidas desaparecen del menú y, si alguien escribe la URL a mano, la app lo regresa a una
sección permitida.

### 3.1 Roles incluidos

| Sección | admin | ventas | almacen | usuario |
| --- | :-: | :-: | :-: | :-: |
| Stock General | ✔ | ✔ | ✔ | ✔ |
| Catálogo de Perfiles | ✔ | ✔ | ✔ | |
| Proveedores de Materiales | ✔ | | ✔ | |
| Clientes de Envíos | ✔ | ✔ | | |
| Cotizaciones de Envío | ✔ | ✔ | | |
| Shipment Tally | ✔ | | ✔ | |
| Historial (de Shipment Tally) | ✔ | | ✔ | |
| Analytics | ✔ | | | |
| Documentos (ver sección 5) | ✔ | ✔ | ✔ | ✔ |
| Auditoría (ver sección 6) | ✔ | | | |
| Configuración (perfil y contraseña) | ✔ | ✔ | ✔ | ✔ |

- `usuario` es el rol que la base de datos ya asigna por defecto. Cualquier rol desconocido, o
  un error al leer el rol, se trata como `usuario` (nunca se da acceso de más).
- Se aceptan variantes: `Administrador` → admin, `Almacén`/`bodega` → almacen, `vendedor` → ventas.

**Para cambiar qué ve cada rol** solo se edita `src/app/services/permisos.config.ts`
(lista `PERMISOS_POR_ROL`). Ahí mismo se pueden crear roles nuevos.

### 3.2 Asignar el rol a una persona

El rol vive en la columna `rol` de la tabla `usuarios`, que ya existía. No se agregó nada.

1. Supabase → **Table Editor** → tabla `usuarios`.
2. Buscar a la persona por su correo y escribir en `rol`: `admin`, `ventas`, `almacen` o `usuario`.
3. La persona cierra sesión y vuelve a entrar.

> **Importante antes de publicar:** todas las cuentas existentes probablemente tienen el rol
> `usuario` y, con este cambio, solo verán Stock General y Configuración. Asigna `admin` a las
> cuentas de los administradores **antes** de desplegar la nueva versión.

### 3.3 Archivos

| Archivo | Función |
| --- | --- |
| `src/app/services/permisos.config.ts` | Tabla de roles y secciones (lo único que hay que editar). |
| `src/app/services/permisos.service.ts` | Lee el rol directamente de Supabase (no de `localStorage`, que el usuario puede alterar). |
| `src/app/services/rol.guard.ts` | Bloquea las rutas no permitidas aunque se escriba la URL. |
| `src/app/services/menu-permiso.directive.ts` | Oculta del menú lateral las secciones no permitidas. |
| `src/app/app.routes.ts` | Cada ruta protegida usa ahora `authGuard` + `rolGuard`. |
| `src/app/services/auth.service.ts` | La app ya no escribe el rol al guardar el perfil (antes copiaba el de `localStorage`, lo que permitía subirse de nivel). Al iniciar sesión se lee el rol y se entra a la primera sección permitida. |

### 3.4 Candado en la base de datos (Supabase)

Las reglas de la app solo controlan lo que se ve en pantalla. Para que **nadie pueda entrar a la
base de datos por fuera de la app** (por ejemplo, usando la API de Supabase directamente) están
los archivos de `supabase/seguridad/`:

| Archivo | Función |
| --- | --- |
| `01_permisos_por_rol.sql` | Aplica en la base de datos las mismas reglas de la tabla 3.1. |
| `99_deshacer_permisos_por_rol.sql` | Regresa todo a como estaba, por si hiciera falta. |

Qué hace `01_permisos_por_rol.sql`:

- **Quien no inició sesión** no puede leer ni escribir ninguna tabla.
- Cada tabla solo la abre el rol correcto:

  | Tabla | Lee | Modifica |
  | --- | --- | --- |
  | productos | todos los roles | admin, ventas, almacen |
  | proveedores | admin, almacen | admin, almacen |
  | clientes | admin, ventas | admin, ventas |
  | cotizaciones | admin, ventas | admin, ventas |
  | shipment_tallies | admin, almacen | admin, almacen |
  | notificaciones (avisos de cotizaciones) | admin, ventas | admin, ventas |
  | usuarios | cada quien solo su propio registro | cada quien solo su nombre y correo |

- **Nadie puede cambiarse el rol**: ni editándolo, ni al registrarse. Antes, quien se registraba
  mandando `"rol": "admin"` quedaba como admin; ahora toda cuenta nueva empieza como `usuario`.
- **No modifica usuarios ni datos**: no cambia roles, nombres, correos ni registros existentes.

**Cómo aplicarlo**

1. Asigna los roles primero (sección 3.2). Quien no tenga rol asignado queda como `usuario`.
2. Supabase → **SQL Editor** → pegar `supabase/seguridad/01_permisos_por_rol.sql` → **Run**.
3. Supabase → **Authentication → Sign In / Providers** → desactivar **Allow new users to sign up**,
   para que solo entren las cuentas que el administrador invite (`Authentication → Users → Invite`).

Los archivos están en `supabase/seguridad/` y no en `supabase/migrations/` a propósito, para que
Supabase no los ejecute automáticamente al subir cambios a GitHub. Se corren a mano cuando ya están
asignados los roles. Se pueden ejecutar más de una vez sin problema.

El SQL se probó en una base PostgreSQL de prueba con la estructura de `schema.sql` y un usuario
de cada rol: cada rol abre solo sus tablas, los intentos de subirse a admin quedan bloqueados, el
perfil se sigue editando desde Configuración y los usuarios existentes quedan sin ningún cambio.

> La cuenta `woodstoreinventory@gmail.com` ya tiene el rol `admin` desde la migración
> `20260522120000_notifications_and_seed`.

Si se cambia la tabla de permisos en `permisos.config.ts`, hay que reflejar el mismo cambio en
`01_permisos_por_rol.sql` y volver a ejecutarlo.

---

## 4. Pruebas contra inyección SQL (back y front)

### 4.1 Cómo está protegido

**Back (base de datos):**
- La app nunca arma instrucciones SQL con texto. Todas las consultas pasan por la librería de
  Supabase (`.from().select().eq()`), que envía los valores por separado de la instrucción
  (consultas parametrizadas). Un texto como `' OR 1=1 --` se busca literalmente, no se ejecuta.
- No hay funciones en la base que ejecuten SQL armado con texto (`EXECUTE` dinámico) ni
  funciones públicas para correr SQL libre.
- Aunque alguien ataque la API directamente, las reglas de `supabase/seguridad/01_permisos_por_rol.sql`
  limitan qué tablas puede ver cada rol y bloquean el cambio de rol.

**Front (app):**
- Angular convierte en texto todo lo que se muestra con `{{ }}` en las pantallas.
- El reporte de Shipment Tally (imprimir / PDF) armaba HTML con lo que escribe el usuario. Ahora
  todo pasa por la función `esc()` de `shipment-tally.component.ts`, que lo convierte en texto.
- La política de contenido (CSP) bloquea scripts que no sean de la propia app.

### 4.2 Prueba automática contra tu Supabase

```bash
node scripts/test-inyeccion-sql.mjs
```

Pide el correo y la contraseña de una cuenta de la app y ataca la API de Supabase directamente
(saltándose la app) con textos típicos de inyección: `' OR '1'='1`, `; DROP TABLE`, `UNION SELECT`,
`pg_sleep`, manipulación de filtros, acceso sin sesión, lectura de tablas internas, intento de
cambiarse el rol, etc. Al final muestra cada prueba como **OK** o **FALLA**.

- Por defecto **solo lee**: no crea, cambia ni borra nada. El intento de cambiarse el rol apunta a
  un usuario que no existe, así que tampoco modifica nada.
- `node scripts/test-inyeccion-sql.mjs --escritura` además guarda un producto de prueba con texto
  malicioso, revisa que se haya guardado como texto normal y lo borra.
- Conviene correrlo con una cuenta de cada rol. Con una cuenta `usuario`, por ejemplo, también
  confirma que no puede ver clientes ni proveedores.
- Antes de aplicar `01_permisos_por_rol.sql` es normal que salga FALLA en "Cambiarse el rol a admin".

### 4.3 Prueba manual en la app (front)

En cada formulario (productos, proveedores, clientes, cotizaciones, Shipment Tally, login),
escribe en los campos de texto:

```
' OR '1'='1
Robert'); DROP TABLE productos; --
<img src=x onerror=alert('XSS')>
<script>alert('XSS')</script>
```

Resultado esperado:
- **Login:** "credenciales incorrectas", nunca entra.
- **Formularios:** se guarda y se muestra tal cual, como texto. No aparece ninguna ventana de
  alerta, no se rompe la pantalla y las demás filas siguen ahí.
- **Shipment Tally → Imprimir / PDF:** el texto aparece literal en el reporte, sin alertas ni imagen rota.

Borra después los registros de prueba.

---

## 5. Documentos compartidos entre computadoras (desde cualquier red)

La sección **Documentos** de la app permite subir, organizar en carpetas y descargar archivos.
Los archivos se guardan en el servidor (Supabase Storage, en la nube), así que dos computadoras
que no están juntas ni en la misma red pueden compartirlos: basta con abrir la app e iniciar
sesión desde cualquier lugar con internet. Todo viaja cifrado por HTTPS.

### 5.1 Carpetas y permisos

| Carpeta | Ver y descargar | Subir, crear subcarpetas y borrar |
| --- | --- | --- |
| General | admin, ventas, almacen, usuario | admin, ventas, almacen |
| Ventas | admin, ventas | admin, ventas |
| Almacen | admin, almacen | admin, almacen |
| Administracion | admin | admin |

- La pantalla solo muestra las carpetas que el rol puede ver, y oculta los botones de subir y
  borrar donde el rol solo puede leer.
- La base de datos aplica las mismas reglas: aunque alguien intente entrar por la API a una
  carpeta ajena, no puede ver, subir ni borrar nada.
- Sin iniciar sesión no se puede ver ni descargar ningún archivo (el espacio es privado). Las
  descargas usan enlaces temporales que vencen en 1 minuto.
- Máximo 50 MB por archivo. Tipos permitidos: PDF, imágenes, Word, Excel, PowerPoint, TXT, CSV y ZIP
  (no se aceptan programas ni scripts).
- Los nombres se limpian antes de guardarse (sin acentos ni símbolos raros, sin `../`).

Para cambiar las carpetas o los permisos, se edita `CARPETAS_DOCUMENTOS` en
`src/app/services/permisos.config.ts` **y** la función `documento_permitido` en
`supabase/seguridad/02_documentos_storage.sql`, y se vuelve a ejecutar ese SQL.

### 5.2 Activarlo en Supabase

1. Debe estar aplicado `01_permisos_por_rol.sql` (sección 3.4).
2. Supabase → **SQL Editor** → pegar `supabase/seguridad/02_documentos_storage.sql` → **Run**.
3. En **Storage** aparecerá el espacio `documentos`. Las carpetas principales se crean solas
   al subir el primer archivo en cada una.

Para quitarlo: `98_deshacer_documentos_storage.sql` (no borra los archivos ya subidos).

### 5.3 Probarlo entre dos computadoras

1. Computadora A (por ejemplo en la oficina): entra a la app, abre **Documentos → General** y
   sube un archivo.
2. Computadora B, en otra red (por ejemplo con los datos del celular como internet): abre la
   misma página publicada, inicia sesión y en **Documentos → General** descarga el archivo.
3. Con una cuenta `ventas`, confirma que no aparecen las carpetas Almacen ni Administracion.

### 5.4 Archivos

| Archivo | Función |
| --- | --- |
| `src/app/documentos/` | Pantalla Documentos (carpetas, subir, descargar, borrar). |
| `src/app/services/documentos.service.ts` | Comunicación con Supabase Storage. |
| `src/app/services/permisos.config.ts` | Carpetas y quién puede verlas o modificarlas. |
| `supabase/seguridad/02_documentos_storage.sql` | Espacio privado y reglas de acceso en la base de datos. |

---

## 6. Auditoría de logs (bitácora de movimientos)

La base de datos registra automáticamente **quién hizo qué y cuándo**, desde que cada usuario
inicia sesión:

| Acción | Cuándo se registra |
| --- | --- |
| Inicio de sesión | Cada vez que alguien entra a la app |
| Crear / Modificar / Eliminar | Productos, proveedores, clientes, cotizaciones, Shipment Tally, usuarios (y notificaciones si existe). Se guardan los datos de antes y después y qué campos cambiaron |
| Subir / Borrar archivo, Crear carpeta | Sección Documentos |
| Descargar archivo | Sección Documentos |

### 6.1 Por qué es confiable

- Lo escribe la **base de datos** con *triggers*, no la app: aunque alguien use la API directamente,
  su movimiento queda registrado igual.
- **Nadie puede editar ni borrar la bitácora** desde la app ni la API, ni siquiera un admin
  (solo el dueño del proyecto desde el panel de Supabase).
- **Solo el rol admin** puede consultarla.
- Si algo fallara al registrar, el inicio de sesión y las subidas de archivos siguen funcionando
  (no se bloquea a nadie). En cambio, un cambio a productos, clientes, etc. **no se guarda** si no
  se puede registrar.
- Guardar un registro sin cambiar nada no genera movimientos (evita ruido).

### 6.2 Pantalla Auditoría (solo admin)

Menú → **Auditoría**:
- Filtros por usuario (correo), acción, sección y rango de fechas.
- 👁 **Ver detalle**: muestra campo por campo el valor de antes (rojo) y después (verde).
- 📈 **Ver sesión** (en las filas de *Inicio de sesión*): muestra todo lo que hizo ese usuario
  desde que entró hasta su siguiente inicio de sesión.
- **CSV**: exporta lo que se está viendo (protegido contra fórmulas maliciosas al abrirlo en Excel).

### 6.3 Activarlo en Supabase

1. Deben estar aplicados `01_permisos_por_rol.sql` y `02_documentos_storage.sql`.
2. Supabase → **SQL Editor** → pegar `supabase/seguridad/03_auditoria.sql` → **Run**.
3. Desde ese momento se registra todo (lo anterior no, porque no existía la bitácora).

Si Supabase no permite registrar en Storage, al ejecutar el SQL aparece un aviso y lo demás se
instala igual (las descargas sí se registran). Para quitarlo: `97_deshacer_auditoria.sql`
(conserva lo ya registrado).

### 6.4 Archivos

| Archivo | Función |
| --- | --- |
| `supabase/seguridad/03_auditoria.sql` | Tabla `auditoria`, triggers y permisos |
| `src/app/auditoria/` | Pantalla Auditoría |
| `src/app/services/auditoria.service.ts` | Consultas a la bitácora y registro de descargas |

> El plan gratuito de Supabase incluye 500 MB de base de datos. La bitácora crece con el uso;
> si algún día hace falta, se pueden borrar movimientos viejos desde el SQL Editor de Supabase.

---

## 7. Bloqueo por intentos fallidos de inicio de sesión

**Regla:** 5 contraseñas incorrectas en 15 minutos bloquean esa cuenta durante 15 minutos.

- En el login, la app avisa cuántos intentos quedan ("Te quedan 3 intentos…", "Último intento…").
- Al bloquearse, muestra cuántos minutos faltan. Mientras dure el bloqueo **no se puede entrar ni
  con la contraseña correcta**: lo impide la base de datos, aunque alguien use la API directamente.
- Al entrar correctamente se reinicia el contador. Al terminar los 15 minutos se desbloquea solo.
- El **admin** ve en **Auditoría → Intentos fallidos de inicio de sesión** las cuentas con intentos
  fallidos o bloqueadas, y puede **Desbloquear** (o **Reiniciar** el contador).
- Los bloqueos y desbloqueos quedan en la bitácora de auditoría.

### 7.1 Activarlo

1. Deben estar aplicados `01_permisos_por_rol.sql` y, para que quede en la bitácora, `03_auditoria.sql`.
2. Supabase → **SQL Editor** → pegar `supabase/seguridad/04_bloqueo_login.sql` → **Run**.
3. Recomendado, en Supabase → **Authentication → Rate Limits**: revisar el límite de
   *sign-ins* por IP (por defecto 30 cada 5 minutos). Ese límite frena a quien intente adivinar
   contraseñas atacando la API directamente, sin pasar por la app.
4. Recomendado, en **Authentication → Providers → Email**: subir la longitud mínima de contraseña
   (por ejemplo a 10).

Para cambiar los números (intentos, ventana, duración), editar `public.login_politica()` al inicio
del SQL y volver a ejecutarlo. Para quitarlo: `96_deshacer_bloqueo_login.sql`.

### 7.2 Probarlo

1. En el login, escribe un correo existente con una contraseña incorrecta 5 veces: verás cómo
   bajan los intentos y luego el mensaje de cuenta bloqueada.
2. Escribe la contraseña correcta: tampoco deja entrar.
3. Como admin, en **Auditoría** aparece la cuenta bloqueada; presiona **Desbloquear** y vuelve a
   entrar con la contraseña correcta.

> Como cualquier bloqueo por intentos, alguien que conozca un correo podría bloquearlo a propósito
> escribiendo contraseñas falsas. Por eso el bloqueo es temporal (15 min) y el admin puede quitarlo.

### 7.3 Archivos

| Archivo | Función |
| --- | --- |
| `supabase/seguridad/04_bloqueo_login.sql` | Contador, reglas y candado en el servidor |
| `src/app/services/bloqueo-login.service.ts` | Consulta y reporta intentos; desbloqueo |
| `src/app/services/auth.service.ts` | Usa el bloqueo al iniciar sesión |
| `src/app/auditoria/` | Panel de cuentas bloqueadas |

---

## 8. Tipo de sesión que maneja el sistema

El sistema usa **autenticación por contraseña** y mantiene la sesión con **tokens JWT**
(Supabase Auth). No usa sesiones clásicas de servidor con cookies.

| Etapa | Cómo funciona |
| --- | --- |
| **Entrar** (autenticación) | Correo y contraseña. Supabase guarda la contraseña cifrada con **bcrypt**; nadie puede leerla. Protegido por el bloqueo de 5 intentos (sección 7). |
| **Mantener la sesión** | Supabase entrega un **access token (JWT)** firmado que dura **1 hora** (`jwt_expiry = 3600`) y un **refresh token**. |
| **Cada consulta** | La app manda el access token; la base de datos lo verifica y obtiene quién es (`auth.uid()`) para aplicar los permisos por rol. |
| **Renovación** | Antes de que venza, la app pide un access token nuevo con el refresh token (`autoRefreshToken`). Cada refresh token se usa **una sola vez** (rotación). |
| **Dónde se guarda** | En el navegador (`persistSession`); viaja solo por HTTPS. |
| **Cerrar sesión** | `signOut` revoca el refresh token en el servidor y borra los tokens del navegador. También se puede cerrar en **todos los dispositivos**. |

### 8.1 Dónde se ve en la app

**Configuración → Sesión** muestra: método de autenticación, tipo de sesión, algoritmo de firma
del token, hora de inicio de sesión, cuándo se emitió y cuándo vence el token (con cuenta
regresiva), si la renovación automática está activa, nivel de autenticación e ID de la sesión.
Nunca se muestran los tokens completos. Botones: **Renovar ahora**, **Cerrar Sesión** y
**Cerrar en todos**.

### 8.2 Corrección incluida

Antes, el enlace **Cerrar Sesión** del menú lateral solo llevaba al login sin cerrar la sesión
(los tokens seguían guardados). Ahora cierra la sesión de verdad en todas las pantallas
(`src/app/services/menu-permiso.directive.ts` → `AuthService.logout()`).

---

## 9. Buenas prácticas

- Nunca subir llaves privadas (`id_ed25519*`, `*.key`, `*.pem`) al repositorio; ya están en `.gitignore`.
- Nunca usar la `service_role` key de Supabase en Angular (solo la `publishable`).
- Dar a cada persona el rol mínimo que necesite; reservar `admin` para quien administra el sistema.
- Si una llave SSH se pierde o se compromete: borrarla en GitHub/servidor y volver a ejecutar el script.
- Si en el futuro se agrega otro servicio externo (API, CDN de imágenes, etc.), añadir su dominio a la
  CSP en `src/index.html`, `vercel.json`, `netlify.toml` y `deploy/nginx/woodstore.conf`.
