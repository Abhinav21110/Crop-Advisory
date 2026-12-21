// Forward only the Tailscale IPv4 interface to the selected local web server.
import net from "node:net";
import { execFileSync } from "node:child_process";

let tailnetAddress;
const webPort = Number(process.env.CROPCARE_WEB_PORT ?? 8080);
if (!Number.isInteger(webPort) || webPort < 1 || webPort > 65535) {
  throw new Error("CROPCARE_WEB_PORT must be a valid TCP port.");
}
try {
  tailnetAddress = execFileSync("tailscale", ["ip", "-4"], {
    encoding: "utf8",
  }).trim();
  const octets = tailnetAddress.split(".").map(Number);
  if (
    !net.isIPv4(tailnetAddress) ||
    octets[0] !== 100 ||
    octets[1] < 64 ||
    octets[1] > 127
  ) {
    throw new Error("No Tailscale IPv4 address is available.");
  }
  const response = await fetch(`http://127.0.0.1:${webPort}/`, {
    signal: AbortSignal.timeout(3000),
  });
  if (!response.ok)
    throw new Error("The local app did not respond successfully.");
} catch (error) {
  console.error(
    `${error.message} Start Tailscale and the local app on port ${webPort} first.`,
  );
  process.exit(1);
}

const connections = new Set();
const server = net.createServer((incoming) => {
  const upstream = net.connect({ host: "127.0.0.1", port: webPort });
  connections.add(incoming);
  connections.add(upstream);
  for (const socket of [incoming, upstream]) {
    socket.on("close", () => connections.delete(socket));
    socket.on("error", () => {
      incoming.destroy();
      upstream.destroy();
    });
  }
  incoming.pipe(upstream);
  upstream.pipe(incoming);
});
server.on("error", (error) => {
  console.error(`Could not open the tailnet forwarder: ${error.message}`);
  process.exitCode = 1;
});
server.listen(webPort, tailnetAddress, () => {
  console.log(`CropCare on your tailnet: http://${tailnetAddress}:${webPort}`);
  console.log("Keep the local app running. Ctrl+C stops tailnet access.");
});
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    for (const socket of connections) socket.destroy();
    server.close();
  });
}
