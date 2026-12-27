import { spawn, spawnSync } from 'node:child_process';
import { existsSync, copyFileSync, constants, } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { loadEnvFile } from 'node:process';

const root = fileURLToPath(new URL('..', import.meta.url));
const windows = process.platform === 'win32';
const python = resolve(root, 'backend', '.venv', windows ? 'Scripts/python.exe' : 'bin/python');
const npm = process.env.npm_execpath;
const action = process.argv[2];

function run(command, args, cwd = root) {
  const result = spawnSync(command, args, { cwd, stdio: 'inherit', env: process.env });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}
function loadConfig() {
  if (!existsSync(resolve(root, '.env'))) throw new Error('Run npm run setup first to create .env.');
  loadEnvFile(resolve(root, '.env'));
}
function requirePython() {
  if (!existsSync(python)) throw new Error('Run npm run setup first.');
}

if (action === 'setup') {
  if (!existsSync(resolve(root, '.env'))) {
    copyFileSync(resolve(root, '.env.example'), resolve(root, '.env'), constants.COPYFILE_EXCL);
    console.log('Created .env. Set NEO4J_PASSWORD to your local Neo4j password before seeding.');
  }
  if (!existsSync(python)) run(windows ? 'python' : 'python3', ['-m', 'venv', 'backend/.venv']);
  run(python, ['-m', 'pip', 'install', '-r', 'requirements.txt'], resolve(root, 'backend'));
  if (!npm) throw new Error('Run this command through npm.');
  run(process.execPath, [npm, 'ci', '--prefix', 'frontend']);
  console.log('Setup complete. Start Neo4j, check .env, then run npm run seed.');
} else if (action === 'seed') {
  requirePython();
  loadConfig();
  if (!process.env.NEO4J_PASSWORD || process.env.NEO4J_PASSWORD === 'replace-with-a-local-password') {
    throw new Error('Set NEO4J_PASSWORD in .env to your local Neo4j password.');
  }
  run(python, ['-m', 'app.ingest', 'import'], resolve(root, 'backend'));
} else if (action === 'dev') {
  requirePython();
  loadConfig();
  if (!npm) throw new Error('Run this command through npm.');
  const children = [
    spawn(python, ['-m', 'uvicorn', 'app.main:app', '--host', '127.0.0.1', '--port', '8000', '--reload'],
      { cwd: resolve(root, 'backend'), stdio: 'inherit', env: process.env }),
    spawn(process.execPath, [npm, 'run', 'dev', '--prefix', 'frontend'],
      { cwd: root, stdio: 'inherit', env: process.env })
  ];
  let stopping = false;
  function stop(code = 0) {
    if (stopping) return;
    stopping = true;
    for (const child of children) child.kill();
    process.exitCode = code;
  }
  for (const child of children) {
    child.on('error', error => { console.error(error.message); stop(1); });
    child.on('exit', code => { if (!stopping) stop(code ?? 1); });
  }
  process.on('SIGINT', () => stop());
  process.on('SIGTERM', () => stop());
} else {
  throw new Error('Use npm run setup, npm run seed, or npm run dev.');
}
