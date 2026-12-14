// SPDX-License-Identifier: MIT
/**
 * Ports a contract may hand its servers.
 *
 * The Fetch standard blocks some ports ("bad ports": SIP, IRC, X11 and older
 * services), and Node's `fetch` refuses them however the server listens. A
 * harness that boots a server on one waits out its deadline on a server that
 * was up all along. The list is Node 22's own, checked against its `fetch` by
 * this package's tests.
 */

export const FETCH_BAD_PORTS: ReadonlySet<number> = new Set([
  1, 7, 9, 11, 13, 15, 17, 19, 20, 21, 22, 23, 25, 37, 42, 43, 53, 69, 77, 79, 87, 95, 101, 102, 103, 104, 109, 110, 111,
  113, 115, 117, 119, 123, 135, 137, 139, 143, 161, 179, 389, 427, 465, 512, 513, 514, 515, 526, 530, 531, 532, 540, 548,
  554, 556, 563, 587, 601, 636, 989, 990, 993, 995, 1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061, 6000, 6566,
  6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080,
]);

/** Whether `fetch` refuses this port. */
export const isFetchBadPort = (port: number): boolean => FETCH_BAD_PORTS.has(port);

/**
 * The `count` ports from `base` (`base`, `base + 1`, …), for a server and the
 * sinks beside it. Throws, naming the ports, when one is not a port or is one
 * `fetch` refuses, so a contract fails at once with the reason instead of
 * timing out. `who` names the server in the message.
 */
export function fetchablePorts(base: number, count: number, who = 'the server'): number[] {
  const ports = Array.from({ length: count }, (_, i) => base + i);
  const invalid = ports.filter((p) => !Number.isInteger(p) || p < 1 || p > 65535);
  if (invalid.length > 0) throw new Error(`${who} cannot use ports ${String(base)}–${String(base + count - 1)}: ${invalid.join(', ')} is no port`);
  const refused = ports.filter(isFetchBadPort);
  if (refused.length > 0) {
    throw new Error(
      `${who} cannot use ports ${String(base)}–${String(base + count - 1)}: fetch refuses ${refused.join(', ')} ` +
        '(a "bad port"), so it would never be seen to answer. Move the base.',
    );
  }
  return ports;
}
