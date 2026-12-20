// Chạy Host, ba Remote và Facade LLM. Build web trước bằng npm run poc:build.
const { spawn } = require('node:child_process');
const required = ['LLM_API_KEY', 'LLM_BASE_URL', 'LLM_MODEL'];
if (required.some((name) => !process.env[name]?.trim())) {
  console.error('Cần đặt LLM_API_KEY, LLM_BASE_URL và LLM_MODEL trong môi trường trước khi chạy.');
  process.exit(1);
}
const children = [
  spawn('node', ['scripts/poc-serve.cjs', 'host=3000', 'chat-remote=3001', 'progress-remote=3002', 'personalization-remote=3003'], { stdio: 'inherit' }),
  spawn('node', ['--experimental-strip-types', '--no-warnings', 'packages/ai-service-facade/src/main.ts'], { stdio: 'inherit', env: { ...process.env, PORT: '4000' } }),
];
let stopping = false;
function stop(code) {
  if (stopping) return;
  stopping = true;
  children.forEach((child) => child.kill());
  process.exitCode = code;
}
children.forEach((child) => {
  child.on('error', () => stop(1));
  child.on('exit', (code) => stop(code ?? 1));
});
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
console.log('Mở http://localhost:3000 (Ctrl+C để dừng)');
