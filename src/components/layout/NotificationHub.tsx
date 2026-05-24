import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useNotifications, Notification } from '@/context/NotificationContext';
import { Bell, Check, Trash2, Award, Clock, Sparkles, Info, Settings as SettingsIcon, CheckCheck, Inbox, MessageSquareCode } from 'lucide-react';
import { useNavigate } from '@tanstack/react-router';

interface NotificationHubProps {
  showOnMobile?: boolean;
}

export function NotificationBell({ showOnMobile = false }: NotificationHubProps) {
  const { notifications, markAsRead, markAllAsRead, clearAll } = useNotifications();
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  const unreadCount = notifications.filter((n) => !n.read).length;

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleNotificationClick = (id: string, type: string) => {
    markAsRead(id);
    // Option to navigate based on type
    if (type === 'task') {
      navigate({ to: '/tasks' });
      setIsOpen(false);
    } else if (type === 'achievement') {
      navigate({ to: '/analytics' });
      setIsOpen(false);
    }
  };

  const getIconForType = (type: Notification['type']) => {
    switch (type) {
      case 'achievement':
        return <Award className="w-4 h-4 text-amber-400" />;
      case 'task':
        return <Clock className="w-4 h-4 text-emerald-400" />;
      case 'update':
        return <Sparkles className="w-4 h-4 text-purple-400" />;
      case 'system':
      default:
        return <Info className="w-4 h-4 text-sky-400" />;
    }
  };

  const getColorClassForType = (type: Notification['type']) => {
    switch (type) {
      case 'achievement':
        return 'bg-amber-500/10 border-amber-500/20';
      case 'task':
        return 'bg-emerald-500/10 border-emerald-500/20';
      case 'update':
        return 'bg-purple-500/10 border-purple-500/20';
      case 'system':
      default:
        return 'bg-sky-500/10 border-sky-500/20';
    }
  };

  return (
    <div className={`relative ${showOnMobile ? 'block' : 'hidden md:block'}`} ref={dropdownRef}>
      {/* Glowing Notification Trigger */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={`p-2.5 rounded-xl border relative transition-all cursor-pointer ${
          isOpen
            ? 'bg-brand-purple/15 border-brand-purple/30 text-brand-purple shadow-[0_0_15px_rgba(139,92,246,0.25)]'
            : 'border-white/5 bg-white/[0.02] text-gray-400 hover:text-white hover:bg-white/5 hover:border-white/10'
        }`}
        title="View Notifications"
      >
        <Bell className={`w-4 h-4 ${unreadCount > 0 ? 'animate-bounce' : ''}`} />
        <AnimatePresence>
          {unreadCount > 0 && (
            <motion.span
              initial={{ scale: 0 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0 }}
              className="absolute -top-1 -right-1 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-brand-purple text-[9px] font-bold text-white shadow-[0_0_10px_rgba(139,92,246,0.6)] font-mono border border-black"
            >
              {unreadCount}
            </motion.span>
          )}
        </AnimatePresence>
      </button>

      {/* Aesthetic blur-backed dropdown */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.95 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 mt-3 w-80 md:w-96 rounded-2xl border border-white/10 bg-[#07070a]/90 backdrop-blur-2xl shadow-[0_20px_50px_rgba(0,0,0,0.85)] overflow-hidden z-[100]"
          >
            {/* Context Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-white/5 bg-white/[0.015]">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-brand-purple" />
                <h3 className="text-xs font-mono font-bold uppercase tracking-widest text-white">Alert Hub</h3>
              </div>
              <div className="flex items-center gap-1">
                {unreadCount > 0 && (
                  <button
                    onClick={markAllAsRead}
                    className="p-1 px-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/5 text-[9px] font-mono uppercase tracking-wider text-gray-400 hover:text-white transition-all flex items-center gap-1 cursor-pointer"
                    title="Mark all as read"
                  >
                    <CheckCheck className="w-3 h-3" /> All
                  </button>
                )}
                <button
                  onClick={clearAll}
                  className="p-1 px-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/5 text-[9px] font-mono uppercase tracking-wider text-gray-400 hover:text-rose-400 transition-all flex items-center gap-1 cursor-pointer"
                  title="Clear storage alerts"
                >
                  <Trash2 className="w-3 h-3" /> Clear
                </button>
              </div>
            </div>

            {/* Notifications Body List */}
            <div className="max-h-[360px] overflow-y-auto divide-y divide-white/5 custom-scrollbar">
              {notifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 px-5 text-center">
                  <div className="p-3.5 rounded-2xl bg-white/[0.01] border border-white/5 text-gray-600 mb-3 animate-pulse">
                    <Inbox className="w-8 h-8" />
                  </div>
                  <h4 className="text-xs font-semibold text-gray-300">Clean Slate</h4>
                  <p className="text-[10px] text-gray-500 mt-1 max-w-[200px] leading-relaxed">
                    Finish batch templates or tick tasks to populate notification milestones.
                  </p>
                </div>
              ) : (
                notifications.map((notif) => (
                  <div
                    key={notif.id}
                    onClick={() => handleNotificationClick(notif.id, notif.type)}
                    className={`flex items-start gap-3.5 p-4.5 hover:bg-white/[0.02] transition-colors cursor-pointer group relative ${
                      !notif.read ? 'bg-brand-purple/[0.012]' : ''
                    }`}
                  >
                    {/* Unread dot signal */}
                    {!notif.read && (
                      <span className="absolute top-4.5 left-2 w-1.5 h-1.5 rounded-full bg-brand-purple shadow-[0_0_8px_rgba(139,92,246,0.8)]" />
                    )}

                    {/* Left Icon */}
                    <div className={`p-2 rounded-xl border shrink-0 ${getColorClassForType(notif.type)}`}>
                      {getIconForType(notif.type)}
                    </div>

                    {/* Details content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h4 className={`text-xs font-semibold text-white leading-snug group-hover:text-brand-purple transition-colors truncate ${
                          !notif.read ? 'font-bold' : 'font-normal opacity-80'
                        }`}>
                          {notif.title}
                        </h4>
                        <span className="text-[8px] font-mono text-gray-500 shrink-0">
                          {new Date(notif.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <p className="text-[10px] text-gray-400 leading-normal mt-1 opacity-80">
                        {notif.message}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer Control panel */}
            <div className="p-3 border-t border-white/5 bg-white/5 flex items-center justify-between">
              <button
                onClick={() => {
                  navigate({ to: '/settings' });
                  setIsOpen(false);
                }}
                className="w-full py-1.5 rounded-xl border border-white/5 bg-white/[0.02] hover:bg-white/10 text-[9px] font-mono uppercase tracking-widest text-gray-400 hover:text-white transition-all flex items-center justify-center gap-1 cursor-pointer"
              >
                <SettingsIcon className="w-3 h-3" /> Notification Preferences
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
