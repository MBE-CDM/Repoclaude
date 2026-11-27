@echo off
REM Lance la console de test des flux (Windows) - prerequis : Java 17+.
REM Ouvrir ensuite http://localhost:8090/console/  (Ctrl+C pour arreter)
setlocal
cd /d "%~dp0.."
set "JAR=target\middleware-eqdom-0.1.0.jar"
if not exist "%JAR%" (
  call mvnw.cmd -q -B package -DskipTests
  if errorlevel 1 exit /b 1
)
if "%CONSOLE_PORT%"=="" set "CONSOLE_PORT=8090"
echo Console : http://localhost:%CONSOLE_PORT%/console/
java -jar "%JAR%" --spring.profiles.active=console
