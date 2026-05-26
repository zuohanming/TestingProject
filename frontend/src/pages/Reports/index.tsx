/**
 * 测试报告页 — 专业汇报级报告
 */
import { useEffect, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import {
  Button, Card, Image, Space, Spin, Tag, Timeline, Typography, message,
  Row, Col, Divider, Table, Collapse, Empty, Progress, Tooltip, Badge,
} from 'antd';
import {
  CheckCircleFilled, CloseCircleFilled, ClockCircleOutlined,
  PlayCircleOutlined, StopOutlined, ArrowLeftOutlined,
  DownloadOutlined, FileTextOutlined,
  CheckOutlined, ThunderboltOutlined,
  EnvironmentOutlined, AimOutlined, FileImageOutlined,
  NodeIndexOutlined, FieldTimeOutlined, UserOutlined,
  CodeOutlined, BarChartOutlined,
} from '@ant-design/icons';
import { executionsApi, screenshotsApi } from '../../api';
import type { Execution } from '../../types';

const { Title, Text, Paragraph } = Typography;

const STATUS_CONFIG: Record<string, { color: string; label: string; icon: React.ReactNode; bg: string; gradient: string }> = {
  pending:   { color: '#94a3b8', label: '等待中', icon: <ClockCircleOutlined />,       bg: '#f8fbff', gradient: 'linear-gradient(135deg, #f8fbff 0%, #edf6ff 100%)' },
  running:   { color: '#1677ff', label: '运行中', icon: <ThunderboltOutlined />,        bg: '#e6f4ff', gradient: 'linear-gradient(135deg, #f8fbff 0%, #d8ecff 100%)' },
  passed:    { color: '#10b981', label: '通过',   icon: <CheckCircleFilled />,           bg: '#ecfdf5', gradient: 'linear-gradient(135deg, #f8fbff 0%, #dcfce7 100%)' },
  failed:    { color: '#ef4444', label: '失败',   icon: <CloseCircleFilled />,           bg: '#fff1f2', gradient: 'linear-gradient(135deg, #f8fbff 0%, #ffe4e6 100%)' },
  error:     { color: '#dc2626', label: '异常',   icon: <CloseCircleFilled />,           bg: '#fff1f2', gradient: 'linear-gradient(135deg, #f8fbff 0%, #fecaca 100%)' },
  cancelled: { color: '#64748b', label: '已取消', icon: <CloseCircleFilled />,           bg: '#f8fbff', gradient: 'linear-gradient(135deg, #f8fbff 0%, #e2e8f0 100%)' },
};

const TYPE_LABEL: Record<string, string> = {
  api: 'API 接口测试',
  ui: 'UI 自动化测试',
  suite: '测试套件',
};

const ACTION_LABEL: Record<string, string> = {
  navigate: '导航',
  click: '点击',
  fill: '输入',
  type: '键入',
  wait: '等待',
  screenshot: '截图',
  assert_text: '断言文本',
  assert_visible: '断言可见',
};

const ACTION_ICON: Record<string, React.ReactNode> = {
  navigate: <EnvironmentOutlined />,
  click: <AimOutlined />,
  fill: <CodeOutlined />,
  type: <CodeOutlined />,
  wait: <ClockCircleOutlined />,
  screenshot: <FileImageOutlined />,
  assert_text: <CheckOutlined />,
  assert_visible: <CheckOutlined />,
};

// 步骤序号圆圈
function StepBadge({ step, passed }: { step: number; passed: boolean }) {
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      width: 28, height: 28, borderRadius: '50%',
      background: passed ? 'linear-gradient(135deg, #52c41a, #73d13d)' : 'linear-gradient(135deg, #ff4d4f, #ff7875)',
      color: '#fff', fontWeight: 700, fontSize: 13, flexShrink: 0,
      boxShadow: passed ? '0 2px 8px rgba(82,196,26,0.35)' : '0 2px 8px rgba(255,77,79,0.35)',
    }}>
      {step}
    </span>
  );
}

export default function Reports() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const executionId = searchParams.get('id');
  const [execution, setExecution] = useState<Execution | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!executionId) return;
    setLoading(true);
    executionsApi.get(Number(executionId))
      .then((res) => setExecution(res.data))
      .finally(() => setLoading(false));
  }, [executionId]);

  if (!executionId) {
    return (
      <div style={{ maxWidth: 500, margin: '120px auto', textAlign: 'center' }}>
        <FileTextOutlined style={{ fontSize: 64, color: '#d9d9d9', marginBottom: 16 }} />
        <Paragraph type="secondary">请从执行历史页面点击「详情」查看报告</Paragraph>
        <Button type="primary" onClick={() => navigate('/executions')}>前往执行历史</Button>
      </div>
    );
  }
  if (loading) return <Spin size="large" style={{ display: 'block', margin: '100px auto' }} />;
  if (!execution) return <Empty description="未找到执行记录" style={{ marginTop: 120 }} />;

  const result = (execution.result || {}) as Record<string, unknown>;
  const cfg = STATUS_CONFIG[execution.status] || STATUS_CONFIG.pending;

  const startedAt = execution.started_at ? new Date(execution.started_at) : null;
  const finishedAt = execution.finished_at ? new Date(execution.finished_at) : null;
  const durationMs = startedAt && finishedAt ? finishedAt.getTime() - startedAt.getTime() : null;
  const fmtDuration = (ms: number | null) => {
    if (ms == null) return '-';
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(1)}s`;
  };

  const passRate = (() => {
    if (execution.case_type === 'suite') {
      const total = result.total as number;
      if (!total) return null;
      return Math.round(((result.passed as number || 0) / total) * 100);
    }
    return result.passed ? 100 : 0;
  })();

  const fmtTime = (d: Date | null) =>
    d ? d.toLocaleDateString('zh-CN') + ' ' + d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '-';

  const handleExport = async (format: string) => {
    try {
      const res = await executionsApi.export(execution.id, format);
      const mime: Record<string, string> = { html: 'text/html', pdf: 'application/pdf', json: 'application/json' };
      const ext = format === 'json' ? 'json' : format;
      const blob = format === 'json'
        ? new Blob([JSON.stringify(res.data, null, 2)], { type: mime[format] })
        : new Blob([res.data], { type: mime[format] });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `execution_${execution.id}.${ext}`;
      a.click(); URL.revokeObjectURL(url);
      message.success(`${format.toUpperCase()} 报告已导出`);
    } catch { message.error(`导出 ${format.toUpperCase()} 失败`); }
  };

  // 统计信息
  const stepResults = (result.step_results as Array<Record<string, unknown>>) || [];
  const totalSteps = stepResults.length;
  const passedSteps = stepResults.filter(s => s.passed).length;
  const failedSteps = totalSteps - passedSteps;

  return (
    <div style={{ maxWidth: 1160, margin: '0 auto' }}>
      {/* ====== 顶部导航栏 ====== */}
      <div className="page-header">
        <div>
          <h2>测试报告</h2>
          <p style={{ color: 'var(--color-text-muted)', fontSize: 13, marginTop: 2 }}>
            查看执行结果、步骤明细与原始响应数据
          </p>
        </div>
        <Space size="small">
          <Button icon={<DownloadOutlined />} onClick={() => handleExport('html')}>导出 HTML</Button>
          <Button icon={<FileTextOutlined />} onClick={() => handleExport('pdf')}>导出 PDF</Button>
          <Button onClick={() => handleExport('json')}>导出 JSON</Button>
        </Space>
      </div>
      <div style={{ marginBottom: 16 }}>
        <Button type="link" icon={<ArrowLeftOutlined />} onClick={() => navigate('/executions')} style={{ padding: 0 }}>
          返回执行历史
        </Button>
      </div>

      {/* ====== 报告头部横幅 ====== */}
      <Card
        style={{
          marginBottom: 24, borderRadius: 18, overflow: 'hidden',
          boxShadow: 'var(--shadow-card)',
        }}
        styles={{ body: { padding: 0 } }}
      >
        <div style={{
          background: cfg.gradient, padding: '32px 40px',
          borderBottom: `4px solid ${cfg.color}`,
        }}>
          <Row justify="space-between" align="middle">
            <Col>
              <Space size="large" align="center">
                <span style={{ fontSize: 56, lineHeight: 1 }}>{cfg.icon}</span>
                <div>
                  <div style={{ fontSize: 13, color: '#8c8c8c', letterSpacing: 2, textTransform: 'uppercase', marginBottom: 4 }}>
                    Automated Test Report
                  </div>
                  <Title level={2} style={{ margin: 0, fontWeight: 700 }}>
                    测试报告
                    <span style={{ color: '#999', fontSize: 18, fontWeight: 400, marginLeft: 8 }}>#{execution.id}</span>
                  </Title>
                  <Space size="small" style={{ marginTop: 8 }}>
                    <Tag style={{ borderRadius: 6, fontSize: 13, padding: '2px 12px', border: 'none', background: 'rgba(255,255,255,0.7)' }}>
                      {TYPE_LABEL[execution.case_type] || execution.case_type}
                    </Tag>
                    <Badge status={cfg.color === '#52c41a' ? 'success' : cfg.color === '#ff4d4f' || cfg.color === '#cf1322' ? 'error' : cfg.color === '#1890ff' ? 'processing' : 'default'} text={cfg.label} />
                  </Space>
                </div>
              </Space>
            </Col>
            <Col style={{ textAlign: 'center' }}>
              {passRate != null && (
                <div style={{ position: 'relative', display: 'inline-block' }}>
                  <Progress
                    type="circle"
                    percent={passRate}
                    size={100}
                    strokeColor={passRate >= 80 ? { '0%': '#52c41a', '100%': '#95de64' } : { '0%': '#ff4d4f', '100%': '#ff7875' }}
                    format={(pct) => <span style={{ fontSize: 24, fontWeight: 700, color: (pct ?? 0) >= 80 ? '#52c41a' : '#ff4d4f' }}>{pct}%</span>}
                  />
                </div>
              )}
            </Col>
          </Row>
        </div>

        {/* 四列关键指标 */}
        <Row style={{ padding: '20px 40px', background: '#fff' }}>
          {[
            { label: '总耗时', value: fmtDuration(durationMs), icon: <FieldTimeOutlined />, color: durationMs && durationMs > 30000 ? '#faad14' : '#52c41a' },
            { label: '开始时间', value: fmtTime(startedAt), icon: <PlayCircleOutlined />, color: '#1677ff' },
            { label: '结束时间', value: fmtTime(finishedAt), icon: <StopOutlined />, color: '#8c8c8c' },
            { label: '触发用户', value: execution.triggered_by ? `UID: ${execution.triggered_by}` : '-', icon: <UserOutlined />, color: '#722ed1' },
          ].map((item, i) => (
            <Col span={6} key={i}>
              <div style={{ textAlign: 'center', padding: '0 12px', borderRight: i < 3 ? '1px solid #f0f0f0' : 'none' }}>
                <div style={{ color: '#8c8c8c', fontSize: 12, marginBottom: 4 }}>{item.label}</div>
                <Space size={4} align="center">
                  <span style={{ color: item.color, fontSize: 16 }}>{item.icon}</span>
                  <span style={{ fontSize: 15, fontWeight: 600, color: '#262626' }}>{item.value}</span>
                </Space>
              </div>
            </Col>
          ))}
        </Row>
      </Card>

      {/* ====== UI 测试步骤 ====== */}
      {execution.case_type === 'ui' && (
        <>
          {/* 步骤统计卡片 */}
          <Row gutter={16} style={{ marginBottom: 24 }}>
            {[
              { title: '总步骤', value: totalSteps, icon: <NodeIndexOutlined />, bg: '#f0f5ff', color: '#2f54eb' },
              { title: '通过', value: passedSteps, icon: <CheckCircleFilled />, bg: '#f6ffed', color: '#52c41a' },
              { title: '失败', value: failedSteps, icon: <CloseCircleFilled />, bg: '#fff2f0', color: '#ff4d4f' },
              { title: '截图', value: ((result.screenshots as Array<unknown>) || []).length, icon: <FileImageOutlined />, bg: '#fff7e6', color: '#fa8c16' },
            ].map((s, i) => (
              <Col span={6} key={i}>
                <Card
                  size="small"
                  style={{ borderRadius: 10, border: 'none', background: s.bg, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}
                  styles={{ body: { padding: '16px 20px' } }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span style={{ fontSize: 28, color: s.color, opacity: 0.7 }}>{s.icon}</span>
                    <div>
                      <div style={{ fontSize: 12, color: '#8c8c8c' }}>{s.title}</div>
                      <div style={{ fontSize: 28, fontWeight: 700, color: s.color, lineHeight: 1.2 }}>{String(s.value)}</div>
                    </div>
                  </div>
                </Card>
              </Col>
            ))}
          </Row>

          {/* 步骤时间线 */}
          <Card
            title={
              <Space>
                <BarChartOutlined />
                <span>测试步骤执行明细</span>
              </Space>
            }
            style={{ borderRadius: 10, border: 'none', boxShadow: '0 2px 12px rgba(0,0,0,0.04)', marginBottom: 24 }}
            styles={{ body: { padding: '24px 32px' } }}
          >
            {stepResults.length > 0 ? (
              <Timeline
                items={stepResults.map((s, i) => ({
                  dot: <StepBadge step={i + 1} passed={!!s.passed} />,
                  children: (
                    <Card
                      size="small"
                      style={{
                        borderRadius: 8, marginBottom: i < stepResults.length - 1 ? 4 : 0,
                        border: `1px solid ${s.passed ? '#d9f7be' : '#ffccc7'}`,
                        background: s.passed ? '#fcfff5' : '#fffbf0',
                        boxShadow: 'none',
                      }}
                      styles={{ body: { padding: '12px 16px' } }}
                    >
                      <Row justify="space-between" align="middle">
                        <Col flex="auto">
                          <Space size="middle" align="center">
                            <span style={{ color: s.passed ? '#52c41a' : '#ff4d4f', fontSize: 16 }}>
                              {ACTION_ICON[s.action as string] || <CodeOutlined />}
                            </span>
                            <div>
                              <Space size={4} align="center">
                                <Text strong style={{ fontSize: 14 }}>
                                  {ACTION_LABEL[s.action as string] || (s.action as string)?.toUpperCase()}
                                </Text>
                                {(s.action === 'fill' || s.action === 'type') && s.value ? (
                                  <Tag
                                    color="blue"
                                    style={{ borderRadius: 4, fontSize: 12, marginLeft: 4 }}
                                  >
                                    {(s.value as string).substring(0, 60)}
                                  </Tag>
                                ) : null}
                                {s.action === 'click' && s.selector ? (
                                  <Text type="secondary" style={{ fontSize: 11 }} ellipsis={{ tooltip: s.selector as string }}>
                                    {(s.selector as string).substring(0, 40)}
                                  </Text>
                                ) : null}
                              </Space>
                              {s.description ? (
                                <div style={{ marginTop: 2 }}>
                                  <Text type="secondary" style={{ fontSize: 12 }}>{s.description as string}</Text>
                                </div>
                              ) : null}
                            </div>
                          </Space>
                        </Col>
                        <Col>
                          <Space size="small">
                            {s.message ? (
                              <Tooltip title={s.message as string}>
                                <Text type="danger" style={{ fontSize: 11, maxWidth: 200 }} ellipsis>
                                  {s.message as string}
                                </Text>
                              </Tooltip>
                            ) : null}
                            <Tag
                              color={s.passed ? 'success' : 'error'}
                              style={{ borderRadius: 4, fontSize: 12, margin: 0 }}
                            >
                              {s.passed ? '通过' : '失败'}
                            </Tag>
                            <Text type="secondary" style={{ fontSize: 12, fontFamily: 'monospace' }}>
                              {s.elapsed_ms as number}ms
                            </Text>
                          </Space>
                        </Col>
                      </Row>
                    </Card>
                  ),
                }))}
              />
            ) : (
              <Empty description="暂无步骤数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            )}
          </Card>

          {/* 截图画廊 */}
          {(result.screenshots as Array<{ file: string; name: string }>)?.length > 0 && (
            <Card
              title={
                <Space>
                  <FileImageOutlined />
                  <span>测试截图</span>
                  <Tag style={{ borderRadius: 10 }}>{(result.screenshots as Array<unknown>).length} 张</Tag>
                </Space>
              }
              style={{ borderRadius: 10, border: 'none', boxShadow: '0 2px 12px rgba(0,0,0,0.04)', marginBottom: 24 }}
              styles={{ body: { padding: '24px' } }}
            >
              <Image.PreviewGroup>
                <Row gutter={[12, 12]}>
                  {(result.screenshots as Array<{ file: string; name: string }>).map((ss, i) => {
                    const filename = ss.file.replace(/\\/g, '/').split('/').pop() || ss.file;
                    const url = screenshotsApi.getUrl(filename);
                    return (
                      <Col span={8} key={i}>
                        <Card
                          size="small"
                          hoverable
                          style={{ borderRadius: 8, overflow: 'hidden' }}
                          styles={{ body: { padding: 0 } }}
                        >
                          <Image
                            src={url}
                            alt={ss.name}
                            width="100%"
                            height={160}
                            style={{ objectFit: 'cover', display: 'block' }}
                            preview={{ mask: <FileImageOutlined style={{ fontSize: 24 }} /> }}
                          />
                          <div style={{ padding: '8px 12px', background: '#fafafa' }}>
                            <Text style={{ fontSize: 12 }}>{ss.name}</Text>
                          </div>
                        </Card>
                      </Col>
                    );
                  })}
                </Row>
              </Image.PreviewGroup>
            </Card>
          )}
        </>
      )}

      {/* ====== API 测试结果 ====== */}
      {execution.case_type === 'api' && (
        <>
          <Row gutter={16} style={{ marginBottom: 24 }}>
            {[
              {
                title: 'HTTP 状态码',
                value: result.status_code || '-',
                icon: <CodeOutlined />,
                color: (result.status_code as number) >= 200 && (result.status_code as number) < 300 ? '#52c41a' : '#ff4d4f',
                bg: (result.status_code as number) >= 200 && (result.status_code as number) < 300 ? '#f6ffed' : '#fff2f0',
              },
              {
                title: '响应耗时',
                value: result.elapsed_ms != null ? `${result.elapsed_ms}ms` : '-',
                icon: <FieldTimeOutlined />,
                color: (result.elapsed_ms as number) > 5000 ? '#faad14' : '#52c41a',
                bg: (result.elapsed_ms as number) > 5000 ? '#fffbe6' : '#f6ffed',
              },
              {
                title: '测试结果',
                value: result.passed ? '通过' : '失败',
                icon: result.passed ? <CheckCircleFilled /> : <CloseCircleFilled />,
                color: result.passed ? '#52c41a' : '#ff4d4f',
                bg: result.passed ? '#f6ffed' : '#fff2f0',
              },
              {
                title: '断言数量',
                value: ((result.assertion_results as Array<unknown>) || []).length,
                icon: <CheckOutlined />,
                color: '#2f54eb',
                bg: '#f0f5ff',
              },
            ].map((s, i) => (
              <Col span={6} key={i}>
                <Card
                  size="small"
                  style={{ borderRadius: 10, border: 'none', background: s.bg, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}
                  styles={{ body: { padding: '16px 20px' } }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span style={{ fontSize: 28, color: s.color, opacity: 0.7 }}>{s.icon}</span>
                    <div>
                      <div style={{ fontSize: 12, color: '#8c8c8c' }}>{s.title}</div>
                      <div style={{ fontSize: 28, fontWeight: 700, color: s.color, lineHeight: 1.2 }}>{String(s.value)}</div>
                    </div>
                  </div>
                </Card>
              </Col>
            ))}
          </Row>

          <Card
            title={
              <Space>
                <CheckOutlined />
                <span>断言详情</span>
              </Space>
            }
            style={{ borderRadius: 10, border: 'none', boxShadow: '0 2px 12px rgba(0,0,0,0.04)', marginBottom: 24 }}
          >
            {(result.assertion_results as Array<Record<string, unknown>>)?.length > 0 ? (
              <Table
                dataSource={(result.assertion_results as Array<Record<string, unknown>>).map((a, i) => ({ ...a, key: i }))}
                columns={[
                  {
                    title: '#', key: 'idx', width: 50,
                    render: (_: unknown, __: unknown, i: number) => (
                      <span style={{ color: '#999', fontSize: 11 }}>{i + 1}</span>
                    ),
                  },
                  {
                    title: '结果', dataIndex: 'passed', key: 'passed', width: 80,
                    render: (v: boolean) => v
                      ? <Badge status="success" text="通过" />
                      : <Badge status="error" text="失败" />,
                  },
                  { title: '详情', dataIndex: 'message', key: 'message' },
                ]}
                pagination={false}
                size="middle"
                showHeader={false}
              />
            ) : (
              <Empty description="无断言数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            )}
          </Card>

          {result.response_body != null && (
            <Card
              title={
                <Space>
                  <CodeOutlined />
                  <span>响应内容</span>
                </Space>
              }
              style={{ borderRadius: 10, border: 'none', boxShadow: '0 2px 12px rgba(0,0,0,0.04)', marginBottom: 24 }}
            >
              <pre style={{
                background: '#1a1a2e', color: '#e0e0e0', padding: 20, borderRadius: 8,
                maxHeight: 500, overflow: 'auto', fontSize: 13, lineHeight: 1.7,
                fontFamily: "'JetBrains Mono', 'Fira Code', 'Cascadia Code', 'Consolas', monospace",
                margin: 0,
                border: '1px solid #333',
              }}>
                {typeof result.response_body === 'string'
                  ? (() => { try { return JSON.stringify(JSON.parse(result.response_body as string), null, 2); } catch { return result.response_body as string; } })()
                  : JSON.stringify(result.response_body, null, 2)}
              </pre>
            </Card>
          )}
        </>
      )}

      {/* ====== 套件结果 ====== */}
      {execution.case_type === 'suite' && (
        <>
          <Row gutter={16} style={{ marginBottom: 24 }}>
            {[
              { title: '总用例数', value: result.total as number, icon: <FileTextOutlined />, color: '#2f54eb', bg: '#f0f5ff' },
              { title: '通过', value: result.passed as number, icon: <CheckCircleFilled />, color: '#52c41a', bg: '#f6ffed' },
              { title: '失败', value: (result.total as number || 0) - (result.passed as number || 0), icon: <CloseCircleFilled />, color: '#ff4d4f', bg: '#fff2f0' },
              { title: '通过率', value: `${passRate ?? 0}%`, icon: <BarChartOutlined />, color: (passRate ?? 0) >= 80 ? '#52c41a' : '#ff4d4f', bg: (passRate ?? 0) >= 80 ? '#f6ffed' : '#fff2f0' },
            ].map((s, i) => (
              <Col span={6} key={i}>
                <Card
                  size="small"
                  style={{ borderRadius: 10, border: 'none', background: s.bg, boxShadow: '0 2px 8px rgba(0,0,0,0.04)' }}
                  styles={{ body: { padding: '16px 20px' } }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <span style={{ fontSize: 28, color: s.color, opacity: 0.7 }}>{s.icon}</span>
                    <div>
                      <div style={{ fontSize: 12, color: '#8c8c8c' }}>{s.title}</div>
                      <div style={{ fontSize: 28, fontWeight: 700, color: s.color, lineHeight: 1.2 }}>{s.value as React.ReactNode}</div>
                    </div>
                  </div>
                </Card>
              </Col>
            ))}
          </Row>

          <Card
            title={
              <Space>
                <NodeIndexOutlined />
                <span>用例执行明细</span>
              </Space>
            }
            style={{ borderRadius: 10, border: 'none', boxShadow: '0 2px 12px rgba(0,0,0,0.04)', marginBottom: 24 }}
          >
            {(result.case_results as Array<Record<string, unknown>>)?.length > 0 ? (
              (result.case_results as Array<Record<string, unknown>>).map((cr, i) => {
                const crPassed = (cr.report as Record<string, unknown>)?.passed;
                const crElapsed = (cr.report as Record<string, unknown>)?.elapsed_ms as number | undefined;
                return (
                  <Card
                    key={i}
                    size="small"
                    style={{
                      marginBottom: i < ((result.case_results as Array<unknown>).length - 1) ? 8 : 0,
                      borderRadius: 8,
                      border: `1px solid ${crPassed ? '#d9f7be' : '#ffccc7'}`,
                      background: crPassed ? '#fcfff5' : '#fffbf0',
                    }}
                    title={
                      <Space>
                        {crPassed
                          ? <CheckCircleFilled style={{ color: '#52c41a' }} />
                          : <CloseCircleFilled style={{ color: '#ff4d4f' }} />
                        }
                        <Text strong>{cr.name as string}</Text>
                        <Tag style={{ borderRadius: 4, fontSize: 11 }}>{cr.type as string}</Tag>
                      </Space>
                    }
                    extra={
                      <Text type="secondary" style={{ fontSize: 12, fontFamily: 'monospace' }}>
                        {crElapsed != null ? `${crElapsed}ms` : '-'}
                      </Text>
                    }
                  >
                    {cr.report ? (
                      <Collapse
                        size="small"
                        ghost
                        items={[{
                          key: 'detail',
                          label: <Text type="secondary" style={{ fontSize: 12 }}>查看详细结果</Text>,
                          children: (
                            <pre style={{
                              fontSize: 12, background: '#1a1a2e', color: '#e0e0e0',
                              padding: 12, borderRadius: 6, overflow: 'auto', maxHeight: 300,
                              fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
                            }}>
                              {JSON.stringify(cr.report, null, 2)}
                            </pre>
                          ),
                        }]}
                      />
                    ) : (
                      <Text type="secondary">无详细结果</Text>
                    )}
                  </Card>
                );
              })
            ) : (
              <Empty description="暂无明细数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />
            )}
          </Card>
        </>
      )}

      {/* ====== 原始数据（折叠） ====== */}
      <Divider style={{ margin: '32px 0 16px' }} />
      <Collapse
        size="small"
        ghost
        expandIconPlacement="end"
        items={[{
          key: 'raw',
          label: (
            <Space>
              <CodeOutlined />
              <Text type="secondary">原始结果 JSON</Text>
            </Space>
          ),
          children: (
            <pre style={{
              background: '#f7f8fa', padding: 16, borderRadius: 8,
              maxHeight: 400, overflow: 'auto', fontSize: 12,
              border: '1px solid #eee',
              fontFamily: "'JetBrains Mono', 'Fira Code', 'Consolas', monospace",
            }}>
              {JSON.stringify(result, null, 2)}
            </pre>
          ),
        }]}
      />

      {/* 底部信息 */}
      <div style={{ textAlign: 'center', padding: '24px 0 40px', color: 'var(--color-text-muted)', fontSize: 12 }}>
        Generated by 自动化测试平台 · {new Date().toLocaleDateString('zh-CN')}
      </div>
    </div>
  );
}
