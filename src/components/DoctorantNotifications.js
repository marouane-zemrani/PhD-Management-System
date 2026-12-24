import React, { useEffect, useState } from 'react';
import NotificationItem from './NotificationItem'; // Adjust the path as necessary

const DoctorantNotifications = ({ user }) => {
    const [notifications, setNotifications] = useState([]);

    useEffect(() => {
        const fetchNotifications = async () => {
            const response = await fetch('/api/notifications');
            const data = await response.json();
            if (response.ok) setNotifications(data);
        };

        fetchNotifications();
    }, [user.id]);

    return (
        <div className="p-6 bg-gray-100 rounded-lg shadow-md">
            <h2 className="text-2xl font-bold mb-4">Mes notifications</h2>
            {notifications.length === 0 ? (
                <p className="text-gray-500">Aucune notification.</p>
            ) : (
                notifications.map((notification) => (
                    <NotificationItem key={notification.id} notification={notification} />
                ))
            )}
        </div>
    );
};

export default DoctorantNotifications;
