#!/usr/bin/env bash
# Configura SSH en el equipo del cliente (Linux, macOS o Git Bash en Windows).
#  - Crea una llave ed25519 protegida con frase de paso
#  - La agrega al ssh-agent
#  - Escribe ~/.ssh/config con opciones seguras para GitHub (y un servidor opcional)
#  - Opcionalmente cambia el remoto git del proyecto de HTTPS a SSH
#
# Uso:
#   bash deploy/ssh/configurar-ssh-cliente.sh correo@cliente.com
#   bash deploy/ssh/configurar-ssh-cliente.sh correo@cliente.com usuario@mi-servidor.com
set -euo pipefail

EMAIL="${1:-}"
SERVIDOR="${2:-}"
SSH_DIR="$HOME/.ssh"
KEY="$SSH_DIR/id_ed25519_woodstore"
CONFIG="$SSH_DIR/config"
MARCA="# >>> zS WoodStore SSH >>>"

if [ -z "$EMAIL" ]; then
  echo "Uso: $0 correo@cliente.com [usuario@servidor]" >&2
  exit 1
fi

command -v ssh-keygen >/dev/null || { echo "No se encontro OpenSSH (ssh-keygen). Instalalo primero." >&2; exit 1; }

mkdir -p "$SSH_DIR"
chmod 700 "$SSH_DIR"

# 1. Llave
if [ -f "$KEY" ]; then
  echo "La llave $KEY ya existe; se reutiliza."
else
  echo "Creando llave SSH ed25519. Se pedira una frase de paso (recomendado: no dejarla vacia)."
  ssh-keygen -t ed25519 -a 100 -C "$EMAIL" -f "$KEY"
fi
chmod 600 "$KEY"
chmod 644 "$KEY.pub"

# 2. ssh-agent
if [ -z "${SSH_AUTH_SOCK:-}" ]; then
  eval "$(ssh-agent -s)" >/dev/null
fi
if [ "$(uname)" = "Darwin" ]; then
  ssh-add --apple-use-keychain "$KEY" 2>/dev/null || ssh-add "$KEY"
else
  ssh-add "$KEY"
fi

# 3. ~/.ssh/config (bloque propio, no toca lo que ya exista)
touch "$CONFIG"
chmod 600 "$CONFIG"
if grep -qF "$MARCA" "$CONFIG"; then
  echo "~/.ssh/config ya tiene la configuracion de WoodStore; no se modifica."
else
  {
    echo ""
    echo "$MARCA"
    echo "Host github.com"
    echo "  HostName github.com"
    echo "  User git"
    echo "  IdentityFile $KEY"
    echo "  IdentitiesOnly yes"
    echo "  AddKeysToAgent yes"
    echo "  PasswordAuthentication no"
    if [ -n "$SERVIDOR" ]; then
      echo ""
      echo "Host woodstore-servidor"
      echo "  HostName ${SERVIDOR#*@}"
      [ "$SERVIDOR" != "${SERVIDOR#*@}" ] && echo "  User ${SERVIDOR%@*}"
      echo "  Port 22"
      echo "  IdentityFile $KEY"
      echo "  IdentitiesOnly yes"
      echo "  AddKeysToAgent yes"
      echo "  ServerAliveInterval 60"
      echo "  PasswordAuthentication no"
    fi
    echo ""
    echo "Host github.com woodstore-servidor"
    echo "  StrictHostKeyChecking ask"
    echo "  HashKnownHosts yes"
    echo "  KexAlgorithms curve25519-sha256,curve25519-sha256@libssh.org"
    echo "  Ciphers chacha20-poly1305@openssh.com,aes256-gcm@openssh.com,aes128-gcm@openssh.com"
    echo "  MACs hmac-sha2-512-etm@openssh.com,hmac-sha2-256-etm@openssh.com"
    echo "# <<< zS WoodStore SSH <<<"
  } >> "$CONFIG"
  echo "Configuracion agregada a $CONFIG"
fi

# 4. Remoto git -> SSH
if git rev-parse --is-inside-work-tree >/dev/null 2>&1; then
  URL="$(git remote get-url origin 2>/dev/null || true)"
  if [[ "$URL" =~ ^https://github\.com/(.+)$ ]]; then
    NUEVA="git@github.com:${BASH_REMATCH[1]}"
    read -r -p "Cambiar el remoto origin de $URL a $NUEVA? [s/N] " R
    if [[ "$R" =~ ^[sS]$ ]]; then
      git remote set-url origin "$NUEVA"
      echo "Remoto actualizado."
    fi
  fi
fi

echo ""
echo "======================================================================"
echo "Llave publica (copiala en GitHub > Settings > SSH and GPG keys > New SSH key"
[ -n "$SERVIDOR" ] && echo "y en el servidor con: ssh-copy-id -i $KEY.pub $SERVIDOR"
echo ")"
echo "----------------------------------------------------------------------"
cat "$KEY.pub"
echo "======================================================================"
echo "Despues prueba la conexion con:  ssh -T git@github.com"
