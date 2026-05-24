import React, { createContext, useContext, useState, useEffect } from 'react';
import { useAuth } from './AuthContext';
import { isFirebaseConfigured, db, handleFirestoreError, OperationType } from '@/lib/firebase';
import { collection, doc, query, where, getDocs, setDoc, updateDoc, writeBatch } from 'firebase/firestore';

export interface Notification {
  id: string;
  title: string;
  message: string;
  type: 'system' | 'update' | 'task' | 'achievement';
  created_at: string;
  read: boolean;
  user_id: string;
}

export interface NotificationPreference {
  id: string;
  system_updates: boolean;
  task_reminders: boolean;
  study_achievements: boolean;
  vibe_activity: boolean;
  user_id: string;
}

interface NotificationContextType {
  notifications: Notification[];
  preferences: NotificationPreference;
  loading: boolean;
  addNotification: (title: string, message: string, type: 'system' | 'update' | 'task' | 'achievement') => Promise<void>;
  markAsRead: (id: string) => Promise<void>;
  markAllAsRead: () => Promise<void>;
  clearAll: () => Promise<void>;
  updatePreferences: (updated: Partial<NotificationPreference>) => Promise<void>;
}

const defaultPreferences: NotificationPreference = {
  id: 'default',
  system_updates: true,
  task_reminders: true,
  study_achievements: true,
  vibe_activity: true,
  user_id: 'default',
};

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export function NotificationProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const currentUserId = user?.id || 'guest_default';

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [preferences, setPreferences] = useState<NotificationPreference>({ ...defaultPreferences, id: currentUserId, user_id: currentUserId });
  const [loading, setLoading] = useState(true);

  // Storage keys matching individual users
  const notificationsKey = `studyvibe_notifications_${currentUserId}`;
  const preferencesKey = `studyvibe_notifications_pref_${currentUserId}`;

  // Hook to load preferences and notifications
  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        if (isFirebaseConfigured && user) {
          // 1. Fetch Preferences
          const prefRef = doc(db, 'notification_preferences', currentUserId);
          const prefDocs = await getDocs(query(collection(db, 'notification_preferences'), where('user_id', '==', currentUserId)));
          let userPref = { ...defaultPreferences, id: currentUserId, user_id: currentUserId };

          if (!prefDocs.empty) {
            userPref = prefDocs.docs[0].data() as NotificationPreference;
          } else {
            // Write defaults to firestore
            try {
              await setDoc(prefRef, userPref);
            } catch (err) {
              handleFirestoreError(err, OperationType.CREATE, `notification_preferences/${currentUserId}`);
            }
          }
          setPreferences(userPref);

          // 2. Fetch Notifications
          const notifQuery = query(collection(db, 'notifications'), where('user_id', '==', currentUserId));
          const notifSnap = await getDocs(notifQuery);
          const loaded: Notification[] = [];
          notifSnap.forEach((docEntry) => {
            loaded.push(docEntry.data() as Notification);
          });
          
          // Sort descending
          loaded.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
          setNotifications(loaded);

        } else {
          // Local storage fallbacks
          const localPrefs = localStorage.getItem(preferencesKey);
          if (localPrefs) {
            setPreferences(JSON.parse(localPrefs));
          } else {
            const initialPrefs: NotificationPreference = {
              id: currentUserId,
              system_updates: true,
              task_reminders: true,
              study_achievements: true,
              vibe_activity: true,
              user_id: currentUserId
            };
            setPreferences(initialPrefs);
            localStorage.setItem(preferencesKey, JSON.stringify(initialPrefs));
          }

          const localNotifs = localStorage.getItem(notificationsKey);
          if (localNotifs) {
            setNotifications(JSON.parse(localNotifs));
          } else {
            // Seeding default onboarding notifications only for guest users (NOT for authenticated users)
            if (!user && (currentUserId.startsWith('guest_') || currentUserId === 'guest_default')) {
              const seed: Notification[] = [
                {
                  id: 'seed-1',
                  title: 'Welcome to StudyVibe!',
                  message: 'Your deep focus study workspace is active! Customize ambient white noise timers, jot down thoughts, and track tasks seamlessly.',
                  type: 'system',
                  created_at: new Date(Date.now() - 3600000).toISOString(),
                  read: false,
                  user_id: currentUserId
                },
                {
                  id: 'seed-2',
                  title: 'New: Resizable PDF Preview Sidebar',
                  message: 'Redesigned Notes with Chrome-style Gemini sidebar. Upload any homework PDF slide and click View, then drag the left border to fit your viewport!',
                  type: 'update',
                  created_at: new Date(Date.now() - 7200000).toISOString(),
                  read: false,
                  user_id: currentUserId
                },
                {
                  id: 'seed-3',
                  title: 'Milestone Study Streak Unlocked',
                  message: 'You have a 14-day study streak! Complete task items today to score more gold medals.',
                  type: 'achievement',
                  created_at: new Date(Date.now() - 86400000).toISOString(),
                  read: true,
                  user_id: currentUserId
                }
              ];
              setNotifications(seed);
              localStorage.setItem(notificationsKey, JSON.stringify(seed));
            } else {
              setNotifications([]);
            }
          }
        }
      } catch (e) {
        console.warn('Firebase connection failed, fallback to local indexing.', e);
        const localPrefs = localStorage.getItem(preferencesKey);
        if (localPrefs) setPreferences(JSON.parse(localPrefs));
        
        const localNotifs = localStorage.getItem(notificationsKey);
        if (localNotifs) {
          setNotifications(JSON.parse(localNotifs));
        } else {
          setNotifications([]);
        }
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [currentUserId, user]);

  // Method to add new notification
  const addNotification = async (title: string, message: string, type: 'system' | 'update' | 'task' | 'achievement') => {
    // Check local preferences filters
    if (type === 'system' && !preferences.system_updates) return;
    if (type === 'update' && !preferences.vibe_activity) return; // mapped to updates
    if (type === 'task' && !preferences.task_reminders) return;
    if (type === 'achievement' && !preferences.study_achievements) return;

    const newNotif: Notification = {
      id: `notif_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      title,
      message,
      type,
      created_at: new Date().toISOString(),
      read: false,
      user_id: currentUserId,
    };

    const updated = [newNotif, ...notifications];
    setNotifications(updated);

    try {
      if (isFirebaseConfigured && user) {
        const notifRef = doc(db, 'notifications', newNotif.id);
        await setDoc(notifRef, newNotif);
      } else {
        localStorage.setItem(notificationsKey, JSON.stringify(updated));
      }
    } catch (e) {
      // Graceful fallback to local persistence
      localStorage.setItem(notificationsKey, JSON.stringify(updated));
      if (isFirebaseConfigured && user) {
        handleFirestoreError(e, OperationType.CREATE, `notifications/${newNotif.id}`);
      }
    }
  };

  // Method to mark a single notification as read
  const markAsRead = async (id: string) => {
    const updated = notifications.map(n => n.id === id ? { ...n, read: true } : n);
    setNotifications(updated);

    try {
      if (isFirebaseConfigured && user) {
        const notifRef = doc(db, 'notifications', id);
        await updateDoc(notifRef, { read: true });
      } else {
        localStorage.setItem(notificationsKey, JSON.stringify(updated));
      }
    } catch (e) {
      localStorage.setItem(notificationsKey, JSON.stringify(updated));
      if (isFirebaseConfigured && user) {
        handleFirestoreError(e, OperationType.UPDATE, `notifications/${id}`);
      }
    }
  };

  // Method to mark all notifications as read
  const markAllAsRead = async () => {
    const updated = notifications.map(n => ({ ...n, read: true }));
    setNotifications(updated);

    try {
      if (isFirebaseConfigured && user) {
        const unreadList = notifications.filter(n => !n.read);
        if (unreadList.length > 0) {
          const batch = writeBatch(db);
          unreadList.forEach((notif) => {
            const docRef = doc(db, 'notifications', notif.id);
            batch.update(docRef, { read: true });
          });
          await batch.commit();
        }
      } else {
        localStorage.setItem(notificationsKey, JSON.stringify(updated));
      }
    } catch (e) {
      localStorage.setItem(notificationsKey, JSON.stringify(updated));
      if (isFirebaseConfigured && user) {
        handleFirestoreError(e, OperationType.UPDATE, 'notifications/batch');
      }
    }
  };

  // Method to clear all notifications
  const clearAll = async () => {
    setNotifications([]);

    try {
      if (isFirebaseConfigured && user) {
        const batch = writeBatch(db);
        notifications.forEach((notif) => {
          const docRef = doc(db, 'notifications', notif.id);
          batch.delete(docRef);
        });
        await batch.commit();
      } else {
        localStorage.setItem(notificationsKey, JSON.stringify([]));
      }
    } catch (e) {
      localStorage.setItem(notificationsKey, JSON.stringify([]));
      if (isFirebaseConfigured && user) {
        handleFirestoreError(e, OperationType.DELETE, 'notifications/batch');
      }
    }
  };

  // Update notification preferences
  const updatePreferences = async (updated: Partial<NotificationPreference>) => {
    const nextPrefs = { ...preferences, ...updated, id: currentUserId, user_id: currentUserId };
    setPreferences(nextPrefs);

    try {
      if (isFirebaseConfigured && user) {
        const prefRef = doc(db, 'notification_preferences', currentUserId);
        await setDoc(prefRef, nextPrefs, { merge: true });
      } else {
        localStorage.setItem(preferencesKey, JSON.stringify(nextPrefs));
      }
    } catch (e) {
      localStorage.setItem(preferencesKey, JSON.stringify(nextPrefs));
      if (isFirebaseConfigured && user) {
        handleFirestoreError(e, OperationType.UPDATE, `notification_preferences/${currentUserId}`);
      }
    }
  };

  return (
    <NotificationContext.Provider
      value={{
        notifications,
        preferences,
        loading,
        addNotification,
        markAsRead,
        markAllAsRead,
        clearAll,
        updatePreferences,
      }}
    >
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (context === undefined) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
}
