process.env.SIPER_WORKER_AUTOSTART = "1";
const worker = await import("./worker.js");

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => void worker.disconnectWorker().finally(() => process.exit(0)));
}
