# zS WoodStore en Docker y Kubernetes

La app (Angular) se empaqueta en una **imagen Docker** con Nginx y se despliega en
**Kubernetes** con 2 copias. La base de datos sigue en **Supabase** (en la nube): los
contenedores solo llevan la app, y se conectan a Supabase por HTTPS igual que antes.

```
 Navegador ──► Kubernetes (namespace woodstore)
                 ├─ Service (puerto 30080)
                 └─ Deployment: 2 Pods ──► contenedor woodstore:1.0 (Nginx, puerto 8080)
                                             │
                                             └──► Supabase (base de datos, login, archivos)
```

## Archivos

| Archivo | Qué es |
| --- | --- |
| `Dockerfile` | Receta de la imagen: compila con Node y sirve con Nginx sin privilegios |
| `.dockerignore` | Lo que no entra a la imagen (node_modules, secretos, llaves, etc.) |
| `deploy/docker/nginx.conf` | Nginx del contenedor: puerto 8080, rutas de Angular, cabeceras de seguridad, `/healthz` |
| `docker-compose.yml` | Levantar el contenedor con un solo comando |
| `k8s/namespace.yaml` | Espacio `woodstore`, con la política de seguridad *restricted* |
| `k8s/deployment.yaml` | 2 copias de la app, sin root, sistema de archivos de solo lectura |
| `k8s/service.yaml` | Entrada a la app en el puerto 30080 |
| `k8s/pdb.yaml` | Siempre queda al menos 1 copia funcionando |
| `k8s/kustomization.yaml` | Junta todo para desplegarlo con un comando |
| `k8s/opcional/` | HTTPS con dominio (Ingress), autoescalado (HPA) y NetworkPolicy |

## 0. Instalar (una sola vez)

1. Descargar e instalar **Docker Desktop** para Windows desde docker.com (acepta instalar WSL 2
   si lo pide) y reiniciar.
2. Abrir Docker Desktop y esperar a que diga *Engine running*.
3. Para Kubernetes: Docker Desktop → ⚙️ **Settings → Kubernetes** → marcar
   **Enable Kubernetes** → si pregunta el tipo de cluster, elegir **kubeadm** → **Apply & restart**.
   Esperar a que el ícono de Kubernetes se ponga verde.

Comprobar en la terminal de VS Code:

```powershell
docker --version
kubectl get nodes      # debe mostrar "docker-desktop   Ready"
```

## 1. Docker

En la terminal, dentro de `zS-WoodStore-main`:

```powershell
# Construir la imagen (la primera vez tarda unos minutos)
docker build -t woodstore:1.0 .

# Levantar el contenedor
docker compose up -d

# Ver que esté corriendo y "healthy"
docker ps
```

Abrir **http://localhost:8080** e iniciar sesión.

Comandos útiles:

```powershell
docker logs woodstore          # ver registros de Nginx
docker compose down            # detener y borrar el contenedor
```

> La imagen usa la URL y la publishable key de `src/environments/environment.production.ts`.
> Para usar otro proyecto de Supabase sin tocar ese archivo:
> `docker build -t woodstore:1.0 --build-arg SUPABASE_URL=https://xxxx.supabase.co --build-arg SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxx .`
> Nunca pasar la *secret* / *service_role* key.

## 2. Kubernetes

Con la imagen ya construida (paso 1):

```powershell
# Si el contenedor de Docker sigue arriba, detenerlo primero
docker compose down

# Desplegar todo
kubectl apply -k k8s

# Ver las 2 copias (Pods) hasta que digan Running y 1/1
kubectl get pods -n woodstore -w
```

(Para salir de la vista en vivo: **Ctrl+C**.) Abrir **http://localhost:30080** e iniciar sesión.

### Demostraciones

```powershell
# Todo lo desplegado
kubectl get all -n woodstore

# Autorreparación: borrar una copia y ver cómo Kubernetes crea otra sola
kubectl delete pod -n woodstore -l app.kubernetes.io/name=woodstore --wait=false
kubectl get pods -n woodstore -w

# Escalar a 4 copias y regresar a 2
kubectl scale deployment woodstore -n woodstore --replicas=4
kubectl scale deployment woodstore -n woodstore --replicas=2

# Registros de la app
kubectl logs -n woodstore deployment/woodstore

# Actualizar a una versión nueva sin dejar de atender (rolling update)
docker build -t woodstore:1.1 .
kubectl set image deployment/woodstore woodstore=woodstore:1.1 -n woodstore
kubectl rollout status deployment/woodstore -n woodstore
# ...y si algo sale mal, regresar a la versión anterior:
kubectl rollout undo deployment/woodstore -n woodstore
```

### Quitar todo

```powershell
kubectl delete -k k8s
```

## 3. Seguridad de los contenedores

- **Imagen mínima**: la imagen final solo tiene Nginx y los archivos compilados; no lleva Node,
  código fuente, `node_modules`, llaves SSH, certificados ni archivos `.env`.
- **Sin root**: el contenedor corre como el usuario `nginx` (uid 101), en el puerto 8080.
- **Solo lectura**: el sistema de archivos del contenedor no se puede modificar; solo `/tmp`.
- **Sin privilegios**: se quitan todas las *capabilities* de Linux y se prohíbe escalar privilegios.
- **Namespace restricted**: Kubernetes rechaza en `woodstore` cualquier contenedor que no
  cumpla lo anterior.
- **Sin acceso a la API de Kubernetes**: `automountServiceAccountToken: false`.
- **Límites de CPU y memoria**: un contenedor no puede acaparar el equipo.
- **Salud**: Docker y Kubernetes revisan `/healthz` y reinician el contenedor si deja de responder.
- **Cabeceras de seguridad** (CSP, X-Frame-Options, etc.) iguales a las de producción.
- **HTTPS**: en local se usa `http://localhost` (el navegador lo considera seguro). En un servidor
  real, `k8s/opcional/ingress-tls.yaml` publica la app con certificado SSL de Let's Encrypt y
  redirige http → https.

## 4. Opcionales (cluster real)

```powershell
kubectl apply -f k8s/opcional/hpa.yaml            # autoescalado 2-5 copias (requiere metrics-server)
kubectl apply -f k8s/opcional/networkpolicy.yaml  # solo trafico al puerto 8080 (requiere Calico/Cilium)
kubectl apply -f k8s/opcional/ingress-tls.yaml    # HTTPS con dominio (requiere ingress-nginx y cert-manager)
```

En un cluster real (no Docker Desktop) la imagen debe subirse a un registro, por ejemplo
`docker tag woodstore:1.0 ghcr.io/USUARIO/woodstore:1.0` y `docker push ...`, y cambiar
`image:` en `k8s/deployment.yaml`.

## 5. Problemas comunes

| Problema | Solución |
| --- | --- |
| `kubectl` no se reconoce | Activar Kubernetes en Docker Desktop y abrir una terminal nueva |
| Pods en `ErrImagePull` / `ImagePullBackOff` | La imagen no está en el cluster: construirla con `docker build -t woodstore:1.0 .`. Si Docker Desktop usa cluster **kind**, cambiarlo a **kubeadm** en Settings → Kubernetes |
| `port is already allocated` (8080) | Otro programa usa el puerto: en `docker-compose.yml` cambiar `"8080:8080"` por `"8081:8080"` |
| `npm ci` falla dentro de `docker build` | Revisar que `package-lock.json` esté en la carpeta y que haya internet |
| La app abre pero no inicia sesión | Revisar que `environment.production.ts` tenga la URL y llave del proyecto correcto y volver a construir la imagen |
