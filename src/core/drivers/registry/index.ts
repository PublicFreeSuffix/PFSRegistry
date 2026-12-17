import { getSetting } from '@/services/settings';
import { PfsByosDriver } from './pfs-byos';
import { MockRegistryDriver } from './mock';
import { RegistryDriverError, type RegistryDriver } from './types';

export * from './types';
export { PfsByosDriver } from './pfs-byos';
export { MockRegistryDriver } from './mock';

const globalForDriver = globalThis as unknown as {
  __pfsTestRegistryDriver?: RegistryDriver | null;
};

export function setTestRegistryDriver(driver: RegistryDriver | null): void {
  globalForDriver.__pfsTestRegistryDriver = driver;
}

export async function getRegistryDriver(override?: {
  baseUrl?: string;
  apiToken?: string;
}): Promise<RegistryDriver> {
  if (globalForDriver.__pfsTestRegistryDriver) {
    return globalForDriver.__pfsTestRegistryDriver;
  }

  const baseUrl = override?.baseUrl ?? (await getSetting('pfs.apiBaseUrl'));
  const apiToken = override?.apiToken ?? (await getSetting('pfs.apiToken'));

  if (baseUrl === 'mock://local' || process.env.PFS_REGISTRY_DRIVER === 'mock') {
    return new MockRegistryDriver();
  }

  if (!baseUrl || !apiToken) {
    throw new RegistryDriverError(
      'PFS BYOS API is not configured. Please complete setup or configure PFS credentials in Admin Settings.',
      503,
      'pfs_not_configured'
    );
  }

  return new PfsByosDriver({ baseUrl, apiToken });
}
