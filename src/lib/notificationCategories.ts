import * as Notifications from 'expo-notifications';

let queue: Promise<unknown> = Promise.resolve();

/**
 * Registrerer knappene på en type varsel, én type om gangen. iOS har én samlet liste, og
 * `expo-notifications` leser den før den legger til: to samtidige kall ved oppstart kunne fjerne
 * knappene den andre nettopp la inn.
 */
export function setCategory(id: string, actions: Notifications.NotificationAction[]): Promise<void> {
  const run = queue.then(() => Notifications.setNotificationCategoryAsync(id, actions));
  queue = run.catch(() => {});
  return run.then(() => {});
}
