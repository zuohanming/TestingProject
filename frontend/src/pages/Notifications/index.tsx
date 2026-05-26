/**
 * 通知中心 — Vue 清新企业风格
 */
import { useEffect, useState } from 'react';
import { Button, Card, Space, Tag, message } from 'antd';
import { BellOutlined } from '@ant-design/icons';
import { notificationsApi } from '../../api';

interface NotifItem {
  id: number; title: string; content: string; is_read: boolean; created_at: string;
}

export default function Notifications() {
  const [notifs, setNotifs] = useState<NotifItem[]>([]);
  const [loading, setLoading] = useState(false);

  const fetch = async () => {
    setLoading(true);
    try {
      const res = await notificationsApi.list();
      setNotifs(res.data);
    } catch { message.error('获取通知失败'); }
    finally { setLoading(false); }
  };

  useEffect(() => { fetch(); }, []);

  const markAll = async () => {
    await notificationsApi.markAllRead();
    fetch();
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>通知中心</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: 2 }}>
            系统消息与告警通知
          </p>
        </div>
        <Button onClick={markAll} loading={loading}>全部已读</Button>
      </div>

      {notifs.length === 0 && !loading ? (
        <Card style={{ textAlign: 'center', padding: 60 }}>
          <BellOutlined style={{ fontSize: 48, color: 'var(--color-text-muted)', marginBottom: 12 }} />
          <p style={{ color: 'var(--color-text-muted)', fontSize: 15 }}>暂无通知</p>
        </Card>
      ) : (
        notifs.map((n) => (
          <Card
            key={n.id}
            size="small"
            style={{
              marginBottom: 8,
              background: n.is_read ? 'var(--color-bg-card)' : 'rgba(79,70,229,0.04)',
              borderColor: n.is_read ? 'var(--color-border)' : 'rgba(79,70,229,0.2)',
              animation: 'fadeIn 250ms ease',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
              <div style={{ flex: 1 }}>
                <Space>
                  <span style={{ fontWeight: 600, color: n.is_read ? 'var(--color-text)' : 'var(--color-primary)' }}>
                    {n.title}
                  </span>
                  {!n.is_read && <Tag color="processing">新</Tag>}
                </Space>
                <div style={{ color: 'var(--color-text-secondary)', fontSize: 13, marginTop: 4 }}>
                  {n.content}
                  <span style={{ color: 'var(--color-text-muted)', marginLeft: 8, fontSize: 12 }}>
                    · {new Date(n.created_at).toLocaleString()}
                  </span>
                </div>
              </div>
              {!n.is_read && (
                <Button type="link" size="small" onClick={async () => {
                  await notificationsApi.markRead(n.id);
                  fetch();
                }}>标记已读</Button>
              )}
            </div>
          </Card>
        ))
      )}
    </div>
  );
}
