import { createContext, useContext, useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import toast from 'react-hot-toast';
import { useAuth } from './AuthContext';
import api from '../api/axios';

const SocketContext = createContext(null);

export function SocketProvider({ children }) {
  const { token, user } = useAuth();
  const [socket, setSocket] = useState(null);
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);

  useEffect(() => {
    if (!token || !user) {
      setSocket(null);
      setOnlineUsers([]);
      setUnreadNotifications(0);
      setUnreadMessages(0);
      return;
    }

    // Load initial badge counts
    api
      .get('/notifications')
      .then(({ data }) => setUnreadNotifications(data.unreadCount || 0))
      .catch(() => {});
    api
      .get('/messages/unread-count')
      .then(({ data }) => setUnreadMessages(data.unreadCount || 0))
      .catch(() => {});

    const socketUrl =
      (import.meta.env.VITE_SOCKET_URL || '').replace(/\/+$/, '') ||
      window.location.origin;

    const newSocket = io(socketUrl, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    newSocket.on('users:online', (ids) => {
      setOnlineUsers(ids);
    });

    newSocket.on('notification:new', (notification) => {
      setUnreadNotifications((prev) => prev + 1);
      const senderName = notification.sender?.name || 'Someone';
      const label =
        notification.type === 'like'
          ? 'liked your post'
          : notification.type === 'reaction'
            ? 'reacted to your post'
            : notification.type === 'comment'
              ? 'commented on your post'
              : notification.type === 'reply'
                ? 'replied to your comment'
                : notification.type === 'comment_like'
                  ? 'liked your comment'
                  : notification.type === 'repost'
                    ? 'reposted your post'
                    : notification.type === 'mention'
                      ? 'mentioned you in a post'
                      : notification.type === 'follow'
                        ? 'started following you'
                        : notification.type === 'follow_request'
                          ? 'requested to follow you'
                          : notification.type === 'follow_accepted'
                            ? 'accepted your follow request'
                            : 'sent you a notification';
      toast(`${senderName} ${label}`, { icon: '🔔' });
    });

    newSocket.on('message:new', (msg) => {
      if (msg.recipient?._id === user._id || msg.recipient === user._id) {
        if (!window.location.pathname.startsWith('/messages')) {
          setUnreadMessages((prev) => prev + 1);
          toast(`New message from ${msg.sender?.name || 'a friend'}`, { icon: '💬' });
        }
      }
    });

    setSocket(newSocket);

    return () => {
      newSocket.disconnect();
    };
  }, [token, user]);

  return (
    <SocketContext.Provider
      value={{
        socket,
        onlineUsers,
        isUserOnline: (userId) => onlineUsers.includes(userId),
        unreadNotifications,
        setUnreadNotifications,
        unreadMessages,
        setUnreadMessages,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
}

export function useSocket() {
  return useContext(SocketContext);
}
