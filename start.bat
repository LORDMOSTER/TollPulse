@echo off
setlocal EnableExtensions

title TollPulse - Full Stack Launcher
cd /d "%~dp0"

set "ROOT=%~dp0"
if "%ROOT:~-1%"=="\" (
    set "ROOT_NO_SLASH=%ROOT:~0,-1%"
) else (
    set "ROOT_NO_SLASH=%ROOT%"
)

echo ========================================================================
echo   TollPulse - Automated Full-Stack Startup Launcher
echo ========================================================================
echo.

:: Resolve WSL path for project root (handles /mnt/c/... dynamically)
for /f "delims=" %%I in ('wsl -e wslpath -a "%ROOT_NO_SLASH%" 2^>nul') do set "WSL_ROOT=%%I"
if not defined WSL_ROOT (
    echo [ERROR] Could not resolve project path inside Ubuntu WSL.
    echo         Make sure Ubuntu WSL is installed and working.
    pause
    exit /b 1
)

:: Detect Windows Terminal (unified tabbed window) vs classic separate consoles
set "USE_WT=0"
where wt >nul 2>&1
if %ERRORLEVEL% EQU 0 set "USE_WT=1"

:: Locate Kafka 3.9.2 directory inside Ubuntu WSL (ignore archives/other folders)
for /f "delims=" %%K in ('wsl -e bash -lc "if [ -d ~/kafka_2.13-3.9.2 ]; then echo ~/kafka_2.13-3.9.2; else ls -d ~/kafka_[0-9]*/ 2>/dev/null | head -n 1; fi"') do set "WSL_KAFKA=%%K"
if not defined WSL_KAFKA (
    echo [ERROR] Kafka directory not found in Ubuntu WSL ^(expected ~/kafka_2.13-3.9.2^).
    pause
    exit /b 1
)
if "%WSL_KAFKA:~-1%"=="/" set "WSL_KAFKA=%WSL_KAFKA:~0,-1%"

echo [INFO] Project Root (Win) : %ROOT_NO_SLASH%
echo [INFO] Project Root (WSL) : %WSL_ROOT%
echo [INFO] Kafka Dir   (WSL)  : %WSL_KAFKA%
if "%USE_WT%"=="1" (
    echo [INFO] Terminal Mode      : Windows Terminal ^(unified tabbed window^)
) else (
    echo [INFO] Terminal Mode      : Standard Command Prompt windows
)
echo.

:: ------------------------------------------------------------------------
:: 1. ZooKeeper (Ubuntu WSL, Port 2181)
:: ------------------------------------------------------------------------
wsl -e bash -lc "exec 3<>/dev/tcp/127.0.0.1/2181" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo [OK] ZooKeeper already listening on :2181
) else (
    echo [1/8] Starting ZooKeeper in Ubuntu WSL...
    if "%USE_WT%"=="1" (
        wt -w tollpulse new-tab --title "1. ZooKeeper" wsl -e bash -lc "cd '%WSL_KAFKA%' && bin/zookeeper-server-start.sh config/zookeeper.properties || exec bash"
        timeout /t 2 /nobreak >nul
    ) else (
        start "1. TollPulse ZooKeeper (WSL)" wsl -e bash -lc "cd '%WSL_KAFKA%' && bin/zookeeper-server-start.sh config/zookeeper.properties || exec bash"
    )
    call :WAIT_WSL_PORT 2181 "ZooKeeper" 45
)

:: ------------------------------------------------------------------------
:: 2. Kafka Broker (Ubuntu WSL, Port 9092)
:: ------------------------------------------------------------------------
wsl -e bash -lc "exec 3<>/dev/tcp/127.0.0.1/9092" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo [OK] Kafka Broker already listening on :9092
) else (
    echo [2/8] Clearing any stale ZooKeeper broker lock & starting Kafka Broker...
    wsl -e bash -lc "cd '%WSL_KAFKA%' && (bin/zookeeper-shell.sh localhost:2181 delete /brokers/ids/0 >/dev/null 2>&1 || true)"
    if "%USE_WT%"=="1" (
        wt -w tollpulse new-tab --title "2. Kafka Broker" wsl -e bash -lc "cd '%WSL_KAFKA%' && bin/kafka-server-start.sh config/server.properties || exec bash"
        timeout /t 1 /nobreak >nul
    ) else (
        start "2. TollPulse Kafka Broker (WSL)" wsl -e bash -lc "cd '%WSL_KAFKA%' && bin/kafka-server-start.sh config/server.properties || exec bash"
    )
    call :WAIT_WSL_PORT 9092 "Kafka Broker" 60
)

:: Ensure toll_events topic (3 partitions, RF=1) exists cleanly
echo [INFO] Verifying Kafka topic 'toll_events' (3 partitions)...
wsl -e bash -lc "cd '%WSL_KAFKA%' && bin/kafka-topics.sh --create --if-not-exists --topic toll_events --bootstrap-server localhost:9092 --partitions 3 --replication-factor 1"

:: Ensure WSL python venv exists before spawning the 3 Python terminals
wsl -e bash -lc "cd '%WSL_ROOT%/kafka_app' && (test -d .venv || (python3 -m venv .venv && source .venv/bin/activate && pip install -r requirements.txt))"

:: ------------------------------------------------------------------------
:: 3. Lake Consumer Group (Ubuntu WSL: toll-lake-group)
:: ------------------------------------------------------------------------
echo [3/8] Starting Kafka Lake Consumer (toll-lake-group)...
if "%USE_WT%"=="1" (
    wt -w tollpulse new-tab --title "3. Lake Consumer" wsl -e bash -lc "cd '%WSL_ROOT%/kafka_app' && source .venv/bin/activate && python lake_consumer.py || exec bash"
    timeout /t 1 /nobreak >nul
) else (
    start "3. TollPulse Lake Consumer (WSL)" wsl -e bash -lc "cd '%WSL_ROOT%/kafka_app' && source .venv/bin/activate && python lake_consumer.py || exec bash"
)

:: ------------------------------------------------------------------------
:: 4. Alert Consumer Group (Ubuntu WSL: toll-alert-group)
:: ------------------------------------------------------------------------
echo [4/8] Starting Kafka Alert Consumer (toll-alert-group)...
if "%USE_WT%"=="1" (
    wt -w tollpulse new-tab --title "4. Alert Consumer" wsl -e bash -lc "cd '%WSL_ROOT%/kafka_app' && source .venv/bin/activate && python alert_consumer.py || exec bash"
    timeout /t 1 /nobreak >nul
) else (
    start "4. TollPulse Alert Consumer (WSL)" wsl -e bash -lc "cd '%WSL_ROOT%/kafka_app' && source .venv/bin/activate && python alert_consumer.py || exec bash"
)

:: ------------------------------------------------------------------------
:: 5. FastAPI Producer (Ubuntu WSL, Port 8000)
:: ------------------------------------------------------------------------
echo [5/8] Starting FastAPI Producer (:8000)...
if "%USE_WT%"=="1" (
    wt -w tollpulse new-tab --title "5. FastAPI (:8000)" wsl -e bash -lc "cd '%WSL_ROOT%/kafka_app' && source .venv/bin/activate && uvicorn main:app --host 0.0.0.0 --port 8000 --reload || exec bash"
    timeout /t 1 /nobreak >nul
) else (
    start "5. TollPulse FastAPI Producer (WSL)" wsl -e bash -lc "cd '%WSL_ROOT%/kafka_app' && source .venv/bin/activate && uvicorn main:app --host 0.0.0.0 --port 8000 --reload || exec bash"
)

:: ------------------------------------------------------------------------
:: 6. React + Three.js 3D Simulator (Windows, Port 5173)
:: ------------------------------------------------------------------------
echo [6/8] Starting React + Three.js Frontend (:5173)...
if "%USE_WT%"=="1" (
    wt -w tollpulse new-tab --title "6. Frontend (:5173)" -d "%ROOT_NO_SLASH%\frontend" cmd /k "(if not exist node_modules call npm install) && npm run dev"
    timeout /t 1 /nobreak >nul
) else (
    start "6. TollPulse Frontend (:5173)" /D "%ROOT_NO_SLASH%\frontend" cmd /k "(if not exist node_modules call npm install) && npm run dev"
)

:: ------------------------------------------------------------------------
:: 7. Streamlit Analytics Dashboard (Windows, Port 8501)
:: ------------------------------------------------------------------------
echo [7/8] Starting Streamlit Dashboard (:8501)...
if "%USE_WT%"=="1" (
    wt -w tollpulse new-tab --title "7. Dashboard (:8501)" -d "%ROOT_NO_SLASH%" cmd /k "dashboard\.venv\Scripts\python.exe -m streamlit run dashboard\app.py --server.port 8501"
    timeout /t 1 /nobreak >nul
) else (
    start "7. TollPulse Dashboard (:8501)" /D "%ROOT_NO_SLASH%" cmd /k "dashboard\.venv\Scripts\python.exe -m streamlit run dashboard\app.py --server.port 8501"
)

:: ------------------------------------------------------------------------
:: 8. Docker Desktop + Apache Airflow 3.4 via Astro CLI (Windows, Port 8080)
:: ------------------------------------------------------------------------
docker info >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo [8/8] Starting Docker Desktop and waiting for container engine...
    if exist "C:\Program Files\Docker\Docker\Docker Desktop.exe" (
        start "" "C:\Program Files\Docker\Docker\Docker Desktop.exe"
        call :WAIT_DOCKER 90
    ) else (
        echo [WARN] Docker Desktop not found at default path.
    )
)

docker info >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo [8/8] Starting Apache Airflow via Astro CLI (:8080)...
    if "%USE_WT%"=="1" (
        wt -w tollpulse new-tab --title "8. Airflow (:8080)" -d "%ROOT_NO_SLASH%\airflow_app" cmd /k "astro local start"
    ) else (
        start "8. TollPulse Airflow (:8080)" /D "%ROOT_NO_SLASH%\airflow_app" cmd /k "astro local start"
    )
) else (
    echo [WARN] Docker Desktop did not respond in time. Opening Airflow tab with instructions...
    if "%USE_WT%"=="1" (
        wt -w tollpulse new-tab --title "8. Airflow (Start Docker)" -d "%ROOT_NO_SLASH%\airflow_app" cmd /k "echo Start Docker Desktop first, then run: astro local start"
    ) else (
        start "8. TollPulse Airflow (Start Docker)" /D "%ROOT_NO_SLASH%\airflow_app" cmd /k "echo Start Docker Desktop first, then run: astro local start"
    )
)

echo.
echo ========================================================================
echo   All TollPulse services launched!
echo   - 3D Highway Simulator : http://localhost:5173
echo   - FastAPI Health       : http://localhost:8000/api/health
echo   - Streamlit Dashboard  : http://localhost:8501
echo   - Airflow UI           : http://localhost:8080
echo ========================================================================
echo.
pause
exit /b 0

:: ------------------------------------------------------------------------
:: Subroutine: Wait until TCP port inside Ubuntu WSL accepts connections
:: ------------------------------------------------------------------------
:WAIT_WSL_PORT
set "PORT=%~1"
set "NAME=%~2"
set "MAX_SECS=%~3"
set /a TRIES=0
set /a MAX_TRIES=MAX_SECS / 2

:WAIT_LOOP
wsl -e bash -lc "exec 3<>/dev/tcp/127.0.0.1/%PORT%" >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo [OK] %NAME% is listening on :%PORT%
    goto :eof
)
set /a TRIES+=1
if %TRIES% GEQ %MAX_TRIES% (
    echo [WARN] Timed out waiting for %NAME% on :%PORT% after %MAX_SECS%s. Continuing...
    goto :eof
)
echo       Waiting for %NAME% on :%PORT% (%TRIES%/%MAX_TRIES%)...
timeout /t 2 /nobreak >nul
goto :WAIT_LOOP

:: ------------------------------------------------------------------------
:: Subroutine: Wait until Docker Desktop engine answers
:: ------------------------------------------------------------------------
:WAIT_DOCKER
set "DOCKER_MAX_SECS=%~1"
set /a D_TRIES=0
set /a D_MAX_TRIES=DOCKER_MAX_SECS / 3

:WAIT_DOCKER_LOOP
docker info >nul 2>&1
if %ERRORLEVEL% EQU 0 (
    echo [OK] Docker Desktop engine is ready!
    goto :eof
)
set /a D_TRIES+=1
if %D_TRIES% GEQ %D_MAX_TRIES% (
    echo [WARN] Timed out waiting for Docker Desktop after %DOCKER_MAX_SECS%s.
    goto :eof
)
echo       Waiting for Docker Desktop (%D_TRIES%/%D_MAX_TRIES%)...
timeout /t 3 /nobreak >nul
goto :WAIT_DOCKER_LOOP
