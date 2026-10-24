import { UserError, log, run, sleep } from "./cli.mjs";

/** Makes sure Docker is running; on macOS it opens Docker Desktop and waits. */
export async function ensureDockerRunning() {
  if (run("docker", ["info"]).ok) {
    log.ok("Docker en marcha");
    return;
  }
  if (process.platform !== "darwin") {
    throw new UserError("Docker no está en marcha. Ábrelo y vuelve a intentarlo.");
  }

  log.info("Abriendo Docker Desktop…");
  run("open", ["-a", "Docker"]);
  for (let i = 0; i < 60; i++) {
    await sleep(3000);
    if (run("docker", ["info"]).ok) {
      log.ok("Docker en marcha");
      return;
    }
  }
  throw new UserError("Docker no ha arrancado en 3 minutos.");
}
