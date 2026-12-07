import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export const LOW_STOCK_THRESHOLD = 5;
export const LOW_DAYS_THRESHOLD = 3;

export type StockMedication = {
  id: string;
  medicine_name: string;
  pills_remaining: number;
  daily_dose: number;
};

export async function prepareStockNotifications() {
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('stock-alerts', {
      name: 'Medicine stock alerts',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#1676B8',
    });
  }

  const permissions = await Notifications.getPermissionsAsync();
  if (!permissions.granted) {
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
  }
  return true;
}

export async function refreshStockNotifications(
  userId: string,
  medications: StockMedication[],
) {
  const granted = await prepareStockNotifications();
  if (!granted) return;

  const scheduled = await Notifications.getAllScheduledNotificationsAsync();
  for (const item of scheduled) {
    if (item.content.data?.kind === 'memorymate-low-stock') {
      await Notifications.cancelScheduledNotificationAsync(item.identifier);
    }
  }

  const activeKeys = new Set<string>();
  for (const medication of medications) {
    const remaining = Math.max(0, Number(medication.pills_remaining) || 0);
    const dailyUse = Math.max(0, Number(medication.daily_dose) || 0);
    if (dailyUse <= 0) continue;

    const checks = [
      {
        kind: 'fixed',
        threshold: LOW_STOCK_THRESHOLD,
        title: 'Medicine stock running low',
        body: (count: number) =>
          `${medication.medicine_name} has ${count} tablet(s) remaining. Your alert threshold is ${LOW_STOCK_THRESHOLD}.`,
      },
      {
        kind: 'days',
        threshold: LOW_DAYS_THRESHOLD * dailyUse,
        title: 'Medicine running out soon',
        body: (count: number) =>
          `${medication.medicine_name} has about ${Math.floor(count / dailyUse)} day(s) of stock remaining.`,
      },
    ];

    for (const check of checks) {
      const key = `memorymate:stock-alert:${userId}:${medication.id}:${check.kind}`;
      const previousSignature = await AsyncStorage.getItem(key);
      const signature = String(remaining);
      if (remaining > check.threshold) {
        await AsyncStorage.removeItem(key);
      }

      const daysUntilThreshold = Math.max(0, (remaining - check.threshold) / dailyUse);
      const triggerDate = new Date(Date.now() + daysUntilThreshold * 24 * 60 * 60 * 1000);
      const isLowNow = remaining <= check.threshold;

      if (isLowNow) {
        activeKeys.add(key);
        if (previousSignature !== signature) {
          await Notifications.scheduleNotificationAsync({
            content: {
              title: check.title,
              body: check.body(remaining),
              data: { kind: 'memorymate-low-stock', medicationId: medication.id, alertType: check.kind },
            },
            trigger: null,
          });
          await AsyncStorage.setItem(key, signature);
        }
      } else {
        activeKeys.add(key);
        await Notifications.scheduleNotificationAsync({
          content: {
            title: check.title,
            body: check.body(Math.max(0, remaining - Math.floor(daysUntilThreshold * dailyUse))),
            data: { kind: 'memorymate-low-stock', medicationId: medication.id, alertType: check.kind },
          },
          trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: triggerDate },
        });
      }
    }
  }

  // Clear notification suppression for medicines that were removed or deactivated.
  const allKeys = await AsyncStorage.getAllKeys();
  const prefix = `memorymate:stock-alert:${userId}:`;
  const stale = allKeys.filter((key) => key.startsWith(prefix) && !activeKeys.has(key));
  if (stale.length) await AsyncStorage.multiRemove(stale);
}


export async function sendTestStockNotification() {
  const granted = await prepareStockNotifications();
  if (!granted) return false;

  await Notifications.scheduleNotificationAsync({
    content: {
      title: 'MemoryMate test notification',
      body: 'Great! Phone notifications are working. Your medicine stock alerts can appear here.',
      data: { kind: 'memorymate-test' },
    },
    trigger: null,
  });
  return true;
}
