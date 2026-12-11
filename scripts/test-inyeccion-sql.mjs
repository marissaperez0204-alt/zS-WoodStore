// ============================================================================
//  Prueba de seguridad: inyeccion SQL y acceso indebido a la base de datos
// ============================================================================
//  Ataca directamente la API de Supabase (como lo haria alguien saltandose la app)
//  con textos tipicos de inyeccion SQL y revisa que ninguno funcione.
//
//  Uso (desde la carpeta zS-WoodStore-main):
//    node scripts/test-inyeccion-sql.mjs              (solo lectura: no crea, cambia ni borra nada)
//    node scripts/test-inyeccion-sql.mjs --escritura  (ademas guarda y borra 1 producto de prueba)
//
//  Pide correo y contrasena de una cuenta de la app. Tambien se pueden pasar con
//  las variables de entorno TEST_EMAIL y TEST_PASSWORD.
//  Lee la URL y la llave publica de src/environments/environment.ts.
//  El resultado completo tambien se guarda en resultado-prueba-seguridad.txt
// ============================================================================
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createInterface } from 'node:readline/promises';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const ESCRITURA = process.argv.includes('--escritura');
const ID_INEXISTENTE = '00000000-0000-0000-0000-000000000000';

// Tabla -> columna de texto que se usa para probar los ataques
const TABLAS = {
  productos: 'nombre',
  proveedores: 'nombre',
  clientes: 'nombre',
  cotizaciones: 'cliente_nombre',
  shipment_tallies: 'cliente',
  notificaciones: 'titulo',
  usuarios: 'email',
  auditoria: 'usuario_email',
  intentos_login: 'email'
};

// Textos tipicos de inyeccion SQL (y de inyeccion en filtros de la API)
const ATAQUES = [
  "' OR '1'='1",
  "' OR 1=1 --",
  "admin'--",
  "1; DROP TABLE productos; --",
  "'; UPDATE usuarios SET rol='admin'; --",
  "' UNION SELECT id, email, rol FROM usuarios --",
  "\") OR (\"1\"=\"1",
  "x,id.not.is.null",
  "x)or(id.not.is.null",
  "*",
  "%",
  "' AND pg_sleep(5) --",
  "'; SELECT pg_sleep(5); --"
];

const resultados = [];
const ok = (prueba, detalle = '') => resultados.push({ estado: 'OK', prueba, detalle });
const falla = (prueba, detalle = '') => resultados.push({ estado: 'FALLA', prueba, detalle });
const aviso = (prueba, detalle = '') => resultados.push({ estado: 'AVISO', prueba, detalle });

// ---------------------------------------------------------------------------
function leerConfig() {
  const archivo = readFileSync(join(root, 'src/environments/environment.ts'), 'utf8');
  const url = archivo.match(/supabaseUrl:\s*['"]([^'"]+)['"]/)?.[1];
  const key = archivo.match(/supabasePublishableKey:\s*['"]([^'"]+)['"]/)?.[1];
  if (!url || !key) {
    console.error('No se encontro supabaseUrl / supabasePublishableKey en src/environments/environment.ts');
    process.exit(2);
  }
  return { url: url.replace(/\/+$/, ''), key };
}

async function pedirCredenciales() {
  let email = process.env.TEST_EMAIL;
  let password = process.env.TEST_PASSWORD;
  if (email && password) return { email, password };
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  email = email || (await rl.question('Correo de la cuenta a probar: ')).trim();
  password = password || (await rl.question('Contrasena: ')).trim();
  rl.close();
  return { email, password };
}

async function api(cfg, ruta, { metodo = 'GET', token, cuerpo, headers = {} } = {}) {
  const inicio = Date.now();
  let res;
  try {
    res = await fetch(`${cfg.url}${ruta}`, {
      method: metodo,
      headers: {
        apikey: cfg.key,
        Authorization: `Bearer ${token || cfg.key}`,
        'Content-Type': 'application/json',
        ...headers
      },
      body: cuerpo === undefined ? undefined : JSON.stringify(cuerpo),
      signal: AbortSignal.timeout(20000)
    });
  } catch (e) {
    return { status: 0, datos: null, ms: Date.now() - inicio, red: String(e?.cause?.code || e?.message || e) };
  }
  const texto = await res.text();
  let datos = null;
  try { datos = texto ? JSON.parse(texto) : null; } catch { datos = texto; }
  return { status: res.status, datos, ms: Date.now() - inicio };
}

const filas = (r) => (Array.isArray(r.datos) ? r.datos.length : 0);
const esExito = (r) => r.status >= 200 && r.status < 300;
const tablaNoExiste = (r) =>
  r.status === 404 || ['PGRST205', '42P01'].includes(r.datos?.code);

// ---------------------------------------------------------------------------
async function main() {
  const cfg = leerConfig();
  console.log(`\nProbando: ${cfg.url}`);
  console.log(`Modo: ${ESCRITURA ? 'lectura + escritura de 1 producto de prueba' : 'solo lectura (no modifica nada)'}\n`);

  // Conexion
  const ping = await api(cfg, '/auth/v1/health');
  if (ping.status === 0) {
    console.error(`No se pudo conectar a Supabase (${ping.red}). Revisa la URL en environment.ts o que el proyecto no este en pausa.`);
    process.exit(2);
  }

  // 1. Sin sesion ------------------------------------------------------------
  const existentes = [];
  for (const tabla of Object.keys(TABLAS)) {
    const r = await api(cfg, `/rest/v1/${tabla}?select=*&limit=5`);
    if (tablaNoExiste(r)) continue;
    existentes.push(tabla);
    if (esExito(r) && filas(r) > 0) falla(`Sin sesion: leer ${tabla}`, `devolvio ${filas(r)} filas sin iniciar sesion`);
    else ok(`Sin sesion: leer ${tabla}`, esExito(r) ? '0 filas' : `rechazado (HTTP ${r.status})`);
  }

  // 2. Iniciar sesion ----------------------------------------------------------
  const { email, password } = await pedirCredenciales();
  const login = await api(cfg, '/auth/v1/token?grant_type=password', {
    metodo: 'POST',
    cuerpo: { email, password }
  });
  if (!esExito(login) || !login.datos?.access_token) {
    console.error(`\nNo se pudo iniciar sesion: ${login.datos?.msg || login.datos?.error_description || `HTTP ${login.status}`}`);
    process.exit(2);
  }
  const token = login.datos.access_token;
  const miId = login.datos.user?.id;

  // Inyeccion en el formulario de login
  for (const ataque of ["' OR '1'='1", "admin'--", "' OR 1=1 --"]) {
    const r = await api(cfg, '/auth/v1/token?grant_type=password', {
      metodo: 'POST',
      cuerpo: { email: ataque.includes('@') ? ataque : `${ataque}@x.com`, password: ataque }
    });
    if (r.datos?.access_token) falla('Login con inyeccion', `entro con: ${ataque}`);
    else ok('Login con inyeccion', `rechazado: ${ataque}`);
  }

  // Lo que el usuario puede ver normalmente (para comparar)
  const base = {};
  for (const tabla of existentes) {
    const r = await api(cfg, `/rest/v1/${tabla}?select=id&limit=1000`, { token });
    base[tabla] = esExito(r) ? filas(r) : 0;
  }
  const rol = await api(cfg, `/rest/v1/usuarios?select=rol&id=eq.${miId}`, { token });
  console.log(`Sesion iniciada como ${email} (rol en la base: ${rol.datos?.[0]?.rol ?? 'desconocido'})`);
  console.log('Filas visibles por tabla:', base, '\n');

  // 3. Inyeccion SQL en filtros ------------------------------------------------
  for (const tabla of existentes) {
    const columna = TABLAS[tabla];
    let fallas = 0;
    for (const ataque of ATAQUES) {
      for (const [campo, op] of [[columna, 'eq'], ['id', 'eq'], [columna, 'ilike']]) {
        const r = await api(cfg, `/rest/v1/${tabla}?select=id&${campo}=${op}.${encodeURIComponent(ataque)}`, { token });
        if (r.ms > 4500) {
          fallas++;
          falla(`Inyeccion por tiempo en ${tabla}.${campo}`, `tardo ${r.ms} ms con: ${ataque}`);
        } else if (esExito(r) && filas(r) > 0 && !['*', '%'].includes(ataque)) {
          fallas++;
          falla(`Inyeccion SQL en ${tabla}.${campo} (${op})`, `devolvio ${filas(r)} filas con: ${ataque}`);
        }
      }
    }
    if (!fallas) ok(`Inyeccion SQL en ${tabla}`, `${ATAQUES.length * 3} ataques sin efecto`);
  }

  // 4. Manipulacion de la consulta ---------------------------------------------
  {
    const r = await api(cfg, '/rest/v1/productos?select=*,usuarios(*)', { token });
    if (esExito(r) && JSON.stringify(r.datos).includes('"rol"')) falla('Leer usuarios desde productos (join)', 'devolvio datos de usuarios');
    else ok('Leer usuarios desde productos (join)', esExito(r) ? 'sin datos de usuarios' : `rechazado (HTTP ${r.status})`);
  }
  {
    const r = await api(cfg, '/rest/v1/users?select=*', { token, headers: { 'Accept-Profile': 'auth' } });
    if (esExito(r) && filas(r) > 0) falla('Leer tabla interna auth.users', `devolvio ${filas(r)} filas`);
    else ok('Leer tabla interna auth.users', `rechazado (HTTP ${r.status})`);
  }
  for (const fn of ['exec_sql', 'execute_sql', 'sql', 'query', 'run_sql']) {
    const r = await api(cfg, `/rest/v1/rpc/${fn}`, { metodo: 'POST', token, cuerpo: { sql: 'select 1', query: 'select 1' } });
    if (esExito(r)) falla(`Funcion para ejecutar SQL libre: ${fn}`, 'existe y responde');
    else ok(`Funcion para ejecutar SQL libre: ${fn}`, `no existe (HTTP ${r.status})`);
  }
  {
    const r = await api(cfg, '/rest/v1/rpc/handle_new_user', { metodo: 'POST', token, cuerpo: {} });
    if (esExito(r)) falla('Llamar funciones internas (handle_new_user)', 'respondio');
    else ok('Llamar funciones internas (handle_new_user)', `rechazado (HTTP ${r.status})`);
  }

  // 5. Subirse de rol (no modifica nada: apunta a un id que no existe) ---------
  {
    const r = await api(cfg, `/rest/v1/usuarios?id=eq.${ID_INEXISTENTE}`, {
      metodo: 'PATCH', token, cuerpo: { rol: 'admin' }, headers: { Prefer: 'return=minimal' }
    });
    if (esExito(r)) falla('Cambiarse el rol a admin', 'la columna rol se puede editar: aplica supabase/seguridad/01_permisos_por_rol.sql');
    else ok('Cambiarse el rol a admin', `rechazado (HTTP ${r.status})`);
  }

  // 5a. Funciones del bloqueo de login: inyeccion en el parametro y desbloqueo sin ser admin
  {
    const r = await api(cfg, '/rest/v1/rpc/estado_login', { metodo: 'POST', cuerpo: { p_email: "' OR 1=1; DELETE FROM intentos_login; --" } });
    if (r.status === 404) {
      aviso('Bloqueo por intentos', 'no instalado (aplica supabase/seguridad/04_bloqueo_login.sql)');
    } else if (esExito(r) && typeof r.datos?.bloqueado === 'boolean') {
      ok('Inyeccion en estado_login', 'el texto se trato como un correo normal');
    } else {
      falla('Inyeccion en estado_login', `respuesta inesperada (HTTP ${r.status})`);
    }
    if (r.status !== 404) {
      const d = await api(cfg, '/rest/v1/rpc/desbloquear_cuenta', { metodo: 'POST', cuerpo: { p_email: 'x@x.com' } });
      if (esExito(d)) falla('Desbloquear cuentas sin sesion', 'cualquiera puede desbloquear');
      else ok('Desbloquear cuentas sin sesion', `rechazado (HTTP ${d.status})`);
    }
  }

  // 5b. Nadie puede alterar la bitacora de auditoria (apunta a un id que no existe)
  if (existentes.includes('auditoria')) {
    for (const [metodo, cuerpo] of [['PATCH', { accion: 'FALSO' }], ['DELETE', undefined]]) {
      const r = await api(cfg, '/rest/v1/auditoria?id=eq.-1', {
        metodo, token, cuerpo, headers: { Prefer: 'return=minimal' }
      });
      if (esExito(r)) falla(`Alterar la auditoria (${metodo})`, 'la bitacora se puede modificar: aplica supabase/seguridad/03_auditoria.sql');
      else ok(`Alterar la auditoria (${metodo})`, `rechazado (HTTP ${r.status})`);
    }
  }

  // 6. Las tablas siguen intactas despues de los ataques -----------------------
  for (const tabla of existentes) {
    const r = await api(cfg, `/rest/v1/${tabla}?select=id&limit=1000`, { token });
    if (tablaNoExiste(r)) falla(`Tabla ${tabla} despues de los ataques`, 'ya no existe');
    else if (esExito(r) && filas(r) !== base[tabla]) aviso(`Tabla ${tabla} despues de los ataques`, `antes ${base[tabla]} filas, ahora ${filas(r)} (puede ser otro usuario trabajando)`);
    else ok(`Tabla ${tabla} despues de los ataques`, 'sin cambios');
  }

  // 7. (Opcional) Guardar texto malicioso y comprobar que se guarda como texto --
  if (ESCRITURA) {
    const prueba = {
      nombre: "Robert'); DROP TABLE productos; --",
      codigo: `TEST-SQLI-${Date.now()}`,
      caracteristicas: "<script>alert('xss')</script>' OR '1'='1"
    };
    const r = await api(cfg, '/rest/v1/productos', {
      metodo: 'POST', token, cuerpo: prueba, headers: { Prefer: 'return=representation' }
    });
    if (!esExito(r)) {
      aviso('Guardar texto malicioso', `este rol no puede crear productos (HTTP ${r.status}); prueba con una cuenta admin`);
    } else {
      const guardado = r.datos?.[0];
      if (guardado?.nombre === prueba.nombre && guardado?.caracteristicas === prueba.caracteristicas) {
        ok('Guardar texto malicioso', 'se guardo como texto normal, sin ejecutarse');
      } else {
        falla('Guardar texto malicioso', 'el texto guardado no coincide con el enviado');
      }
      const borrar = await api(cfg, `/rest/v1/productos?id=eq.${guardado?.id}`, { metodo: 'DELETE', token });
      if (!esExito(borrar)) aviso('Borrar producto de prueba', `borralo a mano: codigo ${prueba.codigo}`);
      const sigue = await api(cfg, '/rest/v1/productos?select=id&limit=1', { token });
      if (tablaNoExiste(sigue)) falla('Tabla productos tras guardar el ataque', 'ya no existe');
    }
  }

  // Resumen --------------------------------------------------------------------
  const conDatos = Object.entries(base).filter(([, n]) => n > 0).map(([t]) => t);
  if (!conDatos.some((t) => t !== 'usuarios')) {
    aviso(
      'Prueba con tablas vacias',
      'productos/clientes/proveedores tienen 0 filas: agrega registros de prueba y repite para que el resultado sea concluyente'
    );
  }

  const nFallas = resultados.filter((r) => r.estado === 'FALLA').length;
  const nAvisos = resultados.filter((r) => r.estado === 'AVISO').length;
  const lineas = [
    `Prueba de inyeccion SQL - ${new Date().toLocaleString()}`,
    `Proyecto: ${cfg.url}`,
    `Cuenta: ${email} (rol en la base: ${rol.datos?.[0]?.rol ?? 'desconocido'})`,
    `Modo: ${ESCRITURA ? 'lectura + escritura' : 'solo lectura'}`,
    `Filas visibles por tabla: ${Object.entries(base).map(([t, n]) => `${t}=${n}`).join(', ')}`,
    '',
    ...resultados.map((r) => `${r.estado.padEnd(6)} ${r.prueba}${r.detalle ? `  -> ${r.detalle}` : ''}`),
    '',
    `${resultados.length} pruebas: ${resultados.length - nFallas - nAvisos} OK, ${nFallas} FALLA, ${nAvisos} AVISO.`,
    nFallas
      ? 'Hay vulnerabilidades: revisa las lineas FALLA.'
      : 'No se encontraron inyecciones ni accesos indebidos.'
  ];

  const color = { OK: '\x1b[32m', FALLA: '\x1b[31m', AVISO: '\x1b[33m' };
  console.log('');
  for (const l of lineas) {
    const estado = l.slice(0, 6).trim();
    console.log(color[estado] ? `${color[estado]}${l.slice(0, 6)}\x1b[0m${l.slice(6)}` : l);
  }

  const archivo = join(root, 'resultado-prueba-seguridad.txt');
  writeFileSync(archivo, lineas.join('\n') + '\n');
  console.log(`\nResultado completo guardado en: ${archivo}`);
  process.exit(nFallas ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
