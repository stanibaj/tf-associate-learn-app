/** What an earlier attempt left in the VM's Docker, and what the next one needs. */
import { isValidToken } from '../engine/token';
import type { PracticeVm } from './types';

/** The image of the Docker exercises. `destroy` can delete it; the VM's own registry has it (vm/). */
const IMAGE = 'nginx:stable-alpine';

export interface Leftovers {
  containers: string[];
  networks: string[];
}

/** The names that contain the whole token. Anything but a token is refused. */
export function selectByToken(names: string[], token: string): string[] {
  if (!isValidToken(token)) throw new Error(`Invalid token: ${token}`);
  return names.filter((name) => name.includes(token));
}

async function sh(vm: PracticeVm, command: string): Promise<string[]> {
  const { exitCode, stdout, stderr } = await vm.run(command);
  if (exitCode !== 0) throw new Error(stderr.trim() || `${command}: exit ${exitCode}`);
  return stdout.split('\n').filter(Boolean);
}

export async function findLeftovers(vm: PracticeVm, tokens: string[]): Promise<Leftovers> {
  // Before anything runs.
  tokens.forEach((token) => selectByToken([], token));
  const select = (names: string[]) => names.filter((name) => tokens.some((token) => selectByToken([name], token).length));
  const containers = select(await sh(vm, "docker ps -a --format '{{.Names}}'"));
  const networks = select(await sh(vm, "docker network ls --format '{{.Name}}'"));
  return { containers, networks };
}

const quote = (name: string) => `'${name.replaceAll("'", `'\\''`)}'`;

/** Exactly what is listed. Containers first: a network in use can't be removed. */
export async function removeLeftovers(vm: PracticeVm, { containers, networks }: Leftovers): Promise<void> {
  if (containers.length) await sh(vm, `docker rm -f -- ${containers.map(quote).join(' ')}`);
  if (networks.length) await sh(vm, `docker network rm ${networks.map(quote).join(' ')}`);
}

/** The running containers that publish one of these ports. */
export async function portHolders(vm: PracticeVm, ports: number[]): Promise<{ name: string; port: number }[]> {
  const holders: { name: string; port: number }[] = [];
  for (const port of ports) {
    for (const name of await sh(vm, `docker ps --filter publish=${port} --format '{{.Names}}'`)) holders.push({ name, port });
  }
  return holders;
}

export async function ensureImage(vm: PracticeVm): Promise<void> {
  await sh(vm, `docker image inspect ${IMAGE} >/dev/null 2>&1 || docker pull -q ${IMAGE}`);
}
