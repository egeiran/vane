import { File, Paths } from 'expo-file-system';

import { readSettFile, SETT_FILE, SETT_GROUP, type SettFile } from './sett';

/** Fila Sett skriver i Vane sin App Group, eller `null` når Sett ikke har skrevet noe (eller ikke finnes). */
export function readSettFromDisk(): SettFile | null {
  try {
    const group = Paths.appleSharedContainers[SETT_GROUP];
    if (!group) return null;
    const file = new File(group, 'shared', SETT_FILE);
    if (!file.exists) return null;
    return readSettFile(file.textSync());
  } catch {
    return null;
  }
}
