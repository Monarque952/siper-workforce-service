process.env.SIPER_WORKER_ONCE = "1";
process.env.SIPER_WORKER_AUTOSTART = "1";
await import("../src/worker.js");
