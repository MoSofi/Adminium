// SPDX-License-Identifier: MIT
/**
 * What a command touches outside itself: the folder it runs in, the
 * environment, the network, its output and the programs it runs. Tests pass
 * their own; the bin passes the process's.
 */
import { execFileSync } from 'node:child_process';
import type { Server } from 'node:http';

export type Env = Readonly<Record<string, string | undefined>>;

export interface CliIo {
  cwd: string;
  env: Env;
  fetch: typeof fetch;
  /** One line of output. */
  out: (line: string) => void;
  /** One line of complaint. */
  err: (line: string) => void;
  /** Runs a program and returns what it printed. Throws when it fails. */
  exec: (command: string, args: readonly string[], options: { cwd: string }) => string;
  /** Called once a server a command starts is listening. */
  onListening?: (server: Server) => void;
}

/** A released app's manifest is read from its archive, and can be larger than Node's 1 MiB. */
const MAX_OUTPUT = 64 * 1024 * 1024;

export function processIo(): CliIo {
  return {
    cwd: process.cwd(),
    env: process.env,
    fetch: (input, init) => fetch(input, init),
    out: (line) => process.stdout.write(`${line}\n`),
    err: (line) => process.stderr.write(`${line}\n`),
    exec: (command, args, { cwd }) => execFileSync(command, [...args], { cwd, encoding: 'utf8', stdio: 'pipe', maxBuffer: MAX_OUTPUT }),
  };
}

/** A command's refusal: printed as one message, exit code 1, no stack. */
export class CliError extends Error {
  override name = 'CliError';
}

/** The flags a command was given, and what is left. Refuses a flag it does not know, by name. */
export function parseFlags(
  args: readonly string[],
  { booleans = [], values = [] }: { booleans?: readonly string[]; values?: readonly string[] },
): { flags: Record<string, string | true>; rest: string[] } {
  const flags: Record<string, string | true> = {};
  const rest: string[] = [];
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] as string;
    if (!arg.startsWith('--')) {
      rest.push(arg);
      continue;
    }
    const [name, inline] = arg.includes('=') ? [arg.slice(0, arg.indexOf('=')), arg.slice(arg.indexOf('=') + 1)] : [arg, undefined];
    if (booleans.includes(name)) {
      if (inline !== undefined) throw new CliError(`${name} takes no value`);
      flags[name] = true;
    } else if (values.includes(name)) {
      const value = inline ?? args[i + 1];
      if (value === undefined || (inline === undefined && value.startsWith('--'))) throw new CliError(`${name} needs a value`);
      if (inline === undefined) i += 1;
      flags[name] = value;
    } else {
      // An ignored flag reads as one that took effect, so it is refused.
      throw new CliError(`unknown argument ${name}`);
    }
  }
  return { flags, rest };
}
