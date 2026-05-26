import { useEffect, useState } from 'react';
import { Table, Tag } from 'antd';
import { systemLogsApi } from '../../api';

interface LogItem {
  id: number; user_id: number | null; method: string; path: string;
  status_code: number; elapsed_ms: number; created_at: string;
}

const METHOD_COLORS: Record<string, string> = { GET: 'green', POST: 'blue', PUT: 'orange', DELETE: 'red', PATCH: 'purple' };

export default function SystemLogs() {
  const [logs, setLogs] = useState<LogItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLoading(true);
    systemLogsApi.list().then((res) => setLogs(res.data)).finally(() => setLoading(false));
  }, []);

  const columns = [
    { title: 'ID', dataIndex: 'id', key: 'id', width: 70 },
    { title: '用户', dataIndex: 'user_id', key: 'user_id', width: 70, render: (v: number | null) => v ?? '-' },
    { title: '方法', dataIndex: 'method', key: 'method', width: 80, render: (v: string) => <Tag color={METHOD_COLORS[v]}>{v}</Tag> },
    { title: '路径', dataIndex: 'path', key: 'path', ellipsis: true },
    {
      title: '状态码', dataIndex: 'status_code', key: 'status_code', width: 80,
      render: (v: number) => <Tag color={v < 400 ? 'success' : 'error'}>{v}</Tag>,
    },
    { title: '耗时', dataIndex: 'elapsed_ms', key: 'elapsed_ms', width: 80, render: (v: number) => v + 'ms' },
    { title: '时间', dataIndex: 'created_at', key: 'created_at', width: 180, render: (v: string) => new Date(v).toLocaleString() },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>系统日志</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: 2 }}>
            查看接口请求、响应状态与耗时记录
          </p>
        </div>
      </div>
      <Table rowKey="id" columns={columns} dataSource={logs} loading={loading} />
    </div>
  );
}
