@echo off
echo Running validate-schema.mjs
node scripts\validate-schema.mjs
if %errorlevel% neq 0 exit /b %errorlevel%

echo Running test-repositories.mjs
call npx tsx --env-file=.env.local scripts\test-repositories.mjs
if %errorlevel% neq 0 exit /b %errorlevel%

echo Running test-tx-runner.ts
call npx tsx --env-file=.env.local scripts\test-tx-runner.ts
if %errorlevel% neq 0 exit /b %errorlevel%

echo Running test-supplier-statement.mjs
call npx tsx --env-file=.env.local scripts\test-supplier-statement.mjs
if %errorlevel% neq 0 exit /b %errorlevel%

echo Running test-services.mjs
call npx tsx --env-file=.env.local scripts\test-services.mjs
if %errorlevel% neq 0 exit /b %errorlevel%

echo Running test-phase4r-b.ts
call npx tsx --env-file=.env.local scripts\test-phase4r-b.ts
if %errorlevel% neq 0 exit /b %errorlevel%

echo Running test-phase4r-c.ts
call npx tsx --env-file=.env.local scripts\test-phase4r-c.ts
if %errorlevel% neq 0 exit /b %errorlevel%

echo All tests passed!
