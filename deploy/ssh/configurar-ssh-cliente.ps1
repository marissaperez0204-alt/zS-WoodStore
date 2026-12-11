# Configura SSH en el equipo del cliente con Windows 10/11 (cliente OpenSSH integrado).
#  - Instala/activa el cliente OpenSSH y el servicio ssh-agent
#  - Crea una llave ed25519 protegida con frase de paso
#  - Escribe %USERPROFILE%\.ssh\config con opciones seguras para GitHub (y un servidor opcional)
#
# Uso (PowerShell como Administrador la primera vez, para activar ssh-agent):
#   powershell -ExecutionPolicy Bypass -File deploy\ssh\configurar-ssh-cliente.ps1 -Email correo@cliente.com
#   powershell -ExecutionPolicy Bypass -File deploy\ssh\configurar-ssh-cliente.ps1 -Email correo@cliente.com -Servidor usuario@mi-servidor.com
param(
  [Parameter(Mandatory = $true)][string]$Email,
  [string]$Servidor = ""
)
$ErrorActionPreference = "Stop"

$sshDir = Join-Path $env:USERPROFILE ".ssh"
$key    = Join-Path $sshDir "id_ed25519_woodstore"
$config = Join-Path $sshDir "config"
$marca  = "# >>> zS WoodStore SSH >>>"

# 1. Cliente OpenSSH
if (-not (Get-Command ssh-keygen -ErrorAction SilentlyContinue)) {
  Write-Host "Instalando cliente OpenSSH..."
  Add-WindowsCapability -Online -Name OpenSSH.Client~~~~0.0.1.0 | Out-Null
}

# 2. Servicio ssh-agent
$agent = Get-Service ssh-agent -ErrorAction SilentlyContinue
if ($agent) {
  if ($agent.StartType -ne "Automatic") {
    try { Set-Service ssh-agent -StartupType Automatic } catch { Write-Warning "Ejecuta como Administrador para activar ssh-agent automaticamente." }
  }
  if ($agent.Status -ne "Running") { try { Start-Service ssh-agent } catch { Write-Warning "No se pudo iniciar ssh-agent." } }
}

# 3. Llave
New-Item -ItemType Directory -Force -Path $sshDir | Out-Null
if (Test-Path $key) {
  Write-Host "La llave $key ya existe; se reutiliza."
} else {
  Write-Host "Creando llave SSH ed25519. Se pedira una frase de paso (recomendado: no dejarla vacia)."
  ssh-keygen -t ed25519 -a 100 -C $Email -f $key
}

# Permisos: solo el usuario actual puede leer la llave privada
icacls $key /inheritance:r /grant:r "$($env:USERNAME):(R,W)" | Out-Null
ssh-add $key

# 4. ~/.ssh/config
if (-not (Test-Path $config)) { New-Item -ItemType File -Path $config | Out-Null }
$actual = Get-Content $config -Raw -ErrorAction SilentlyContinue
if ($actual -and $actual.Contains($marca)) {
  Write-Host "El archivo config ya tiene la configuracion de WoodStore; no se modifica."
} else {
  $keyPath = $key -replace '\\', '/'
  $bloque = @"

$marca
Host github.com
  HostName github.com
  User git
  IdentityFile $keyPath
  IdentitiesOnly yes
  AddKeysToAgent yes
  PasswordAuthentication no
"@
  if ($Servidor) {
    $hostName = ($Servidor -split '@')[-1]
    $bloque += "`n`nHost woodstore-servidor`n  HostName $hostName`n"
    if ($Servidor.Contains('@')) { $bloque += "  User $(($Servidor -split '@')[0])`n" }
    $bloque += "  Port 22`n  IdentityFile $keyPath`n  IdentitiesOnly yes`n  AddKeysToAgent yes`n  ServerAliveInterval 60`n  PasswordAuthentication no"
  }
  $bloque += @"


Host github.com woodstore-servidor
  StrictHostKeyChecking ask
  HashKnownHosts yes
  KexAlgorithms curve25519-sha256,curve25519-sha256@libssh.org
  Ciphers chacha20-poly1305@openssh.com,aes256-gcm@openssh.com,aes128-gcm@openssh.com
  MACs hmac-sha2-512-etm@openssh.com,hmac-sha2-256-etm@openssh.com
# <<< zS WoodStore SSH <<<
"@
  # OpenSSH en Windows requiere el archivo sin BOM
  [System.IO.File]::AppendAllText($config, $bloque, (New-Object System.Text.UTF8Encoding $false))
  Write-Host "Configuracion agregada a $config"
}

Write-Host ""
Write-Host "======================================================================"
Write-Host "Llave publica (copiala en GitHub > Settings > SSH and GPG keys > New SSH key):"
Write-Host "----------------------------------------------------------------------"
Get-Content "$key.pub"
Write-Host "======================================================================"
Write-Host "Prueba la conexion con:  ssh -T git@github.com"
Write-Host "Para usar SSH en el proyecto: git remote set-url origin git@github.com:USUARIO/zS-WoodStore.git"
