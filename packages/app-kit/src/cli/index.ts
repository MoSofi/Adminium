// SPDX-License-Identifier: MIT
/**
 * `adminium-app`, the release and words commands every app runs.
 */
export async function main(args: readonly string[]): Promise<number> {
  const [command] = args;
  if (command === undefined || command === '--help' || command === '-h') {
    console.info('usage: adminium-app <command> [...]');
    return command === undefined ? 1 : 0;
  }
  console.error(`adminium-app: unknown command "${command}"`);
  return 1;
}
