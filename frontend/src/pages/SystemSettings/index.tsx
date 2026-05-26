import { useEffect, useState } from 'react';
import { Button, Card, Form, InputNumber, message, Spin } from 'antd';
import { systemSettingsApi } from '../../api';

export default function SystemSettings() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [defaults, setDefaults] = useState<Record<string, { value: string; description: string }>>({});
  const [form] = Form.useForm();

  useEffect(() => {
    systemSettingsApi.get().then((res) => {
      setDefaults(res.data.defaults);
      form.setFieldsValue(res.data.settings);
    }).finally(() => setLoading(false));
  }, [form]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await systemSettingsApi.update(form.getFieldsValue());
      message.success('设置已保存');
    } catch { message.error('保存失败'); }
    finally { setSaving(false); }
  };

  if (loading) return <Spin size="large" style={{ display: 'block', margin: '100px auto' }} />;

  const labelMap: Record<string, string> = {
    jwt_expiry_minutes: 'JWT过期时间(分钟)',
    max_retries: '默认最大重试次数',
    cleanup_days: '执行记录保留天数',
    max_concurrent_executions: '单项目最大并发执行数',
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2>系统设置</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: 2 }}>
            配置平台保留周期与系统级参数
          </p>
        </div>
        <Button type="primary" loading={saving} onClick={handleSave}>保存设置</Button>
      </div>
      <Card>
        <Form form={form} layout="vertical" style={{ maxWidth: 500 }}>
          {Object.keys(labelMap).map((key) => (
            <Form.Item key={key} name={key} label={labelMap[key]}
              extra={defaults[key]?.description}
            >
              <InputNumber style={{ width: '100%' }} min={1} max={key === 'cleanup_days' ? 365 : 100} />
            </Form.Item>
          ))}
        </Form>
      </Card>
    </div>
  );
}
