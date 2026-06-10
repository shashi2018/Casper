# Casper service installer — run from an ELEVATED PowerShell.
#
# Idempotent: removes and re-installs each service every time.

# NOTE: do NOT set $ErrorActionPreference='Stop' globally — NSSM writes to
# stderr on success, which PowerShell can wrap as a NativeCommandError and
# halt the script. Handle errors per-call.

$NSSM        = 'C:\tools\nssm\nssm.exe'
$CASPER_DIR  = 'C:\Users\shash\Documents\casper'
$VENV_PY     = "$CASPER_DIR\.venv\Scripts\python.exe"
$UVX         = 'C:\Users\shash\.local\bin\uvx.exe'
$CFD         = 'C:\Program Files (x86)\cloudflared\cloudflared.exe'
$CFD_CONFIG  = 'C:\Users\shash\.cloudflared\config.yml'
$LOG_DIR     = "$CASPER_DIR\logs"
$OAUTH_JSON  = "$CASPER_DIR\google_oauth.json"
$CREDS_DIR   = 'C:\Users\shash\.google_workspace_mcp\credentials'

if (-not (Test-Path $LOG_DIR)) { New-Item -ItemType Directory -Path $LOG_DIR | Out-Null }

$Services = @(
    @{
        Name        = 'CasperMCP'
        Description = 'workspace_mcp (Gmail + Calendar) on :8002'
        Exe         = $UVX
        Args        = 'workspace-mcp --transport streamable-http --tools gmail calendar'
        Env         = @{
            'GOOGLE_CLIENT_SECRET_PATH'    = $OAUTH_JSON
            'GOOGLE_MCP_CREDENTIALS_DIR'   = $CREDS_DIR
            'USER_GOOGLE_EMAIL'            = 'shashivardhanreddy.t@gmail.com'
            'WORKSPACE_MCP_HOST'           = '127.0.0.1'
            'WORKSPACE_MCP_PORT'           = '8002'
            'WORKSPACE_MCP_TRANSPORT'      = 'streamable-http'
            'OAUTHLIB_INSECURE_TRANSPORT'  = '1'
            'GOOGLE_OAUTH_REDIRECT_URI'    = 'https://mcp.shashivardhan.org/oauth2callback'
        }
    },
    @{
        Name        = 'CasperProxy'
        Description = 'Bearer-auth reverse proxy on :8001'
        Exe         = $VENV_PY
        Args        = '-m uvicorn mcp_proxy:app --host 127.0.0.1 --port 8001'
        Env         = @{}
    },
    @{
        Name        = 'Casper'
        Description = 'Casper FastAPI on :8000'
        Exe         = $VENV_PY
        Args        = '-m uvicorn main:app --host 127.0.0.1 --port 8000'
        Env         = @{}
    },
    @{
        Name        = 'CasperTunnel'
        Description = 'Cloudflare Tunnel: mcp.shashivardhan.org -> :8001'
        Exe         = $CFD
        Args        = "tunnel --config `"$CFD_CONFIG`" run casper-mcp"
        Env         = @{}
    },
    @{
        Name        = 'CasperVoice'
        Description = 'Casper hands-free voice loop on the Lenovo'
        Exe         = $VENV_PY
        Args        = '-m voice'
        Env         = @{}
    }
)

Write-Host "==> Stopping anything listening on 8000/8001/8002 (foreground processes)"
foreach ($port in 8000,8001,8002) {
    Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue |
        Select-Object -ExpandProperty OwningProcess -Unique |
        ForEach-Object { try { Stop-Process -Id $_ -Force -ErrorAction SilentlyContinue } catch {} }
}

Write-Host "==> Removing existing Casper* services (idempotent)"
foreach ($svc in $Services) {
    $existing = Get-Service -Name $svc.Name -ErrorAction SilentlyContinue
    if ($existing) {
        if ($existing.Status -eq 'Running') {
            cmd /c "`"$NSSM`" stop $($svc.Name) confirm" 2>$null | Out-Null
        }
        cmd /c "`"$NSSM`" remove $($svc.Name) confirm" 2>$null | Out-Null

        # Wait for the SCM to FULLY release the service before the install
        # loop recreates it. Without this poll, a still-pending deletion
        # makes `nssm install` fail with error 1072 (marked for deletion);
        # the service then silently never comes back. This race has bitten
        # us three times (Disabled StartType, stale build, full removal).
        $deadline = (Get-Date).AddSeconds(30)
        while (Get-Service -Name $svc.Name -ErrorAction SilentlyContinue) {
            if ((Get-Date) -gt $deadline) {
                throw "Service $($svc.Name) still present 30s after remove; SCM stuck. Close services.msc / the Task Manager Services tab (open handles block deletion) and re-run."
            }
            Start-Sleep -Milliseconds 500
        }
        Write-Host "  removed $($svc.Name)"
    }
}

foreach ($svc in $Services) {
    $name = $svc.Name
    Write-Host ""
    Write-Host "==> Installing $name"

    cmd /c "`"$NSSM`" install $name `"$($svc.Exe)`" $($svc.Args)" 2>$null | Out-Null
    cmd /c "`"$NSSM`" set $name Description `"$($svc.Description)`"" 2>$null | Out-Null
    cmd /c "`"$NSSM`" set $name AppDirectory `"$CASPER_DIR`"" 2>$null | Out-Null
    cmd /c "`"$NSSM`" set $name AppStdout `"$LOG_DIR\service-$name.stdout.log`"" 2>$null | Out-Null
    cmd /c "`"$NSSM`" set $name AppStderr `"$LOG_DIR\service-$name.stderr.log`"" 2>$null | Out-Null
    cmd /c "`"$NSSM`" set $name AppRotateFiles 1" 2>$null | Out-Null
    cmd /c "`"$NSSM`" set $name AppRotateBytes 5242880" 2>$null | Out-Null
    cmd /c "`"$NSSM`" set $name Start SERVICE_AUTO_START" 2>$null | Out-Null
    cmd /c "`"$NSSM`" set $name AppExit Default Restart" 2>$null | Out-Null
    cmd /c "`"$NSSM`" set $name AppRestartDelay 5000" 2>$null | Out-Null
    cmd /c "`"$NSSM`" set $name AppThrottle 10000" 2>$null | Out-Null

    if ($svc.Env.Count -gt 0) {
        # NSSM AppEnvironmentExtra wants each VAR=val on its own line/arg.
        $envArgs = ($svc.Env.GetEnumerator() | ForEach-Object { "$($_.Key)=$($_.Value)" }) -join ' '
        cmd /c "`"$NSSM`" set $name AppEnvironmentExtra $envArgs" 2>$null | Out-Null
    }

    cmd /c "`"$NSSM`" start $name" 2>$null | Out-Null
    Write-Host "  installed + started $name"
}

Start-Sleep -Seconds 5
Write-Host ""
Write-Host "==> Service status"
Get-Service -Name 'Casper*' | Format-Table -Property Name,Status,StartType -AutoSize

Write-Host "==> Listening ports"
foreach ($port in 8000,8001,8002) {
    $conn = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    if ($conn) { Write-Host "  :$port  LISTEN  pid=$($conn.OwningProcess[0])" }
    else       { Write-Host "  :$port  NOT LISTENING" }
}

Write-Host ""
Write-Host "==> Verifying every service is installed and set to Automatic"
$problems = @()
foreach ($svc in $Services) {
    $s = Get-Service -Name $svc.Name -ErrorAction SilentlyContinue
    if (-not $s) {
        $problems += "MISSING: $($svc.Name)"
    } elseif ("$($s.StartType)" -ne 'Automatic') {
        $problems += "NOT AUTOMATIC: $($svc.Name) (StartType=$($s.StartType))"
    }
}
if ($problems.Count -gt 0) {
    Write-Host ""
    foreach ($p in $problems) { Write-Host "  !! $p" }
    # Fail loudly: a missing or Disabled service is exactly the silent
    # failure mode that left CasperProxy gone without anyone noticing.
    throw "Service verification FAILED: $($problems -join '; '). Fix before relying on these services."
}
Write-Host "  OK - all $($Services.Count) services present and Automatic."

Write-Host ""
Write-Host "==> Done. Verify with:"
Write-Host "    curl http://127.0.0.1:8000/health"
Write-Host "    curl https://mcp.shashivardhan.org/healthz"
