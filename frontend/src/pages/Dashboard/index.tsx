/**
 * 仪表盘页 — Vue 清新企业风格
 * - 顶部摘要卡片行（彩色图标 + 渐变背景）
 * - 项目卡片网格（Indigo 强调 + 彩色阴影）
 */
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, Col, Progress, Row, Statistic } from 'antd';
import {
  ProjectOutlined,
  ApiOutlined,
  ChromeOutlined,
  CheckCircleOutlined,
  PlayCircleOutlined,
  AppstoreOutlined,
} from '@ant-design/icons';
import { dashboardApi, projectsApi } from '../../api';
import type { Project } from '../../types';

interface ProjectStats {
  api_testcases_count: number;
  ui_testcases_count: number;
  suites_count: number;
  total_executions: number;
  passed_executions: number;
  failed_executions: number;
}

/* ── 摘要卡片样式 ── */
const summaryCard = (bg: string): React.CSSProperties => ({
  background: `linear-gradient(135deg, ${bg} 0%, #FFFFFF 100%)`,
  borderRadius: 16,
  border: '1px solid #E2E8F0',
  padding: '20px 24px',
  display: 'flex',
  alignItems: 'center',
  gap: 16,
  boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
});

export default function Dashboard() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [statsMap, setStatsMap] = useState<Record<number, ProjectStats>>({});
  const navigate = useNavigate();

  useEffect(() => {
    projectsApi.list().then(async (res) => {
      const list: Project[] = res.data;
      setProjects(list);
      const map: Record<number, ProjectStats> = {};
      await Promise.all(
        list.map(async (p) => {
          try {
            const sr = await dashboardApi.stats(p.id);
            map[p.id] = sr.data;
          } catch {
            map[p.id] = {
              api_testcases_count: 0,
              ui_testcases_count: 0,
              suites_count: 0,
              total_executions: 0,
              passed_executions: 0,
              failed_executions: 0,
            };
          }
        })
      );
      setStatsMap(map);
    });
  }, []);

  const passRate = (s: ProjectStats) =>
    s.total_executions > 0 ? Math.round((s.passed_executions / s.total_executions) * 100) : 0;

  const totalStats = projects.reduce(
    (acc, p) => {
      const s = statsMap[p.id];
      if (!s) return acc;
      acc.api += s.api_testcases_count;
      acc.ui += s.ui_testcases_count;
      acc.suites += s.suites_count;
      acc.executions += s.total_executions;
      acc.passed += s.passed_executions;
      acc.failed += s.failed_executions;
      return acc;
    },
    { api: 0, ui: 0, suites: 0, executions: 0, passed: 0, failed: 0 }
  );

  const totalPassRate = totalStats.executions > 0
    ? Math.round((totalStats.passed / totalStats.executions) * 100)
    : 0;

  const summaries = [
    { label: '项目总数', value: projects.length, icon: <ProjectOutlined />, color: '#4F46E5', bg: '#EEF2FF' },
    { label: '接口用例', value: totalStats.api, icon: <ApiOutlined />, color: '#7C3AED', bg: '#F5F3FF' },
    { label: 'UI 用例', value: totalStats.ui, icon: <ChromeOutlined />, color: '#06B6D4', bg: '#ECFEFF' },
    { label: '执行次数', value: totalStats.executions, icon: <PlayCircleOutlined />, color: '#10B981', bg: '#ECFDF5' },
  ];

  return (
    <div style={{ animation: 'fadeIn 350ms ease' }}>
      {/* ── 标题 ── */}
      <div className="page-header">
        <div>
          <h2>仪表盘</h2>
          <p style={{ color: '#94A3B8', fontSize: 13, marginTop: 2 }}>
            自动化测试平台 · 运行概览
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <span style={{ color: '#64748B', fontSize: 13, fontWeight: 500 }}>整体通过率</span>
          <Progress
            type="circle"
            percent={totalPassRate}
            size={48}
            strokeColor={
              totalPassRate >= 80
                ? { '0%': '#4F46E5', '100%': '#7C3AED' }
                : totalPassRate >= 50
                ? { '0%': '#F59E0B', '100%': '#FBBF24' }
                : { '0%': '#EF4444', '100%': '#F87171' }
            }
            railColor="#E2E8F0"
            strokeWidth={6}
            format={(p) => (
              <span style={{ fontSize: 13, fontWeight: 700, fontFamily: 'JetBrains Mono, Fira Code, monospace' }}>
                {p}%
              </span>
            )}
          />
        </div>
      </div>

      {/* ── 摘要卡片行 ── */}
      <Row gutter={[16, 16]} style={{ marginBottom: 24 }}>
        {summaries.map((s) => (
          <Col xs={12} sm={12} md={6} key={s.label}>
            <div style={summaryCard(s.bg)}>
              <div style={{
                width: 44, height: 44, borderRadius: 12,
                background: `linear-gradient(135deg, ${s.color}15, ${s.color}25)`,
                display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 20, color: s.color,
              }}>
                {s.icon}
              </div>
              <div>
                <div style={{ fontSize: 11, color: '#94A3B8', fontWeight: 600, textTransform: 'uppercase', letterSpacing: 0.5 }}>
                  {s.label}
                </div>
                <div style={{
                  fontSize: 26, fontWeight: 800, color: '#0F172A',
                  fontFamily: 'JetBrains Mono, Fira Code, monospace',
                  lineHeight: 1.2,
                }}>
                  {s.value}
                </div>
              </div>
            </div>
          </Col>
        ))}
      </Row>

      {/* ── 项目卡片 ── */}
      <Row gutter={[16, 16]}>
        {projects.map((p, i) => {
          const s = statsMap[p.id];
          const rate = s ? passRate(s) : 0;
          return (
            <Col xs={24} sm={12} lg={8} xl={6} key={p.id}>
              <Card
                title={
                  <span style={{ color: '#0F172A', fontWeight: 700, fontSize: 15 }}>
                    {p.name}
                  </span>
                }
                extra={
                  <a onClick={() => navigate(`/api-testcases?project_id=${p.id}`)}
                    style={{ fontSize: 13, fontWeight: 600, color: '#4F46E5' }}>
                    进入 →
                  </a>
                }
                hoverable
                style={{
                  animation: `fadeIn ${250 + i * 70}ms ease both`,
                  borderTop: '3px solid #4F46E5',
                }}
              >
                <p style={{ color: '#94A3B8', fontSize: 13, minHeight: 32, marginBottom: 12 }}>
                  {p.description || '暂无描述'}
                </p>

                {s ? (
                  <>
                    <Row gutter={8}>
                      <Col span={6}>
                        <Statistic
                          title={<span style={{ fontSize: 10, color: '#94A3B8', fontWeight: 600 }}>接口</span>}
                          value={s.api_testcases_count}
                          styles={{ content: { fontSize: 16, fontFamily: 'JetBrains Mono, Fira Code, monospace', fontWeight: 700, color: '#4F46E5' } }}
                        />
                      </Col>
                      <Col span={6}>
                        <Statistic
                          title={<span style={{ fontSize: 10, color: '#94A3B8', fontWeight: 600 }}>UI</span>}
                          value={s.ui_testcases_count}
                          styles={{ content: { fontSize: 16, fontFamily: 'JetBrains Mono, Fira Code, monospace', fontWeight: 700, color: '#7C3AED' } }}
                        />
                      </Col>
                      <Col span={6}>
                        <Statistic
                          title={<span style={{ fontSize: 10, color: '#94A3B8', fontWeight: 600 }}>套件</span>}
                          value={s.suites_count}
                          styles={{ content: { fontSize: 16, fontFamily: 'JetBrains Mono, Fira Code, monospace', fontWeight: 700, color: '#06B6D4' } }}
                        />
                      </Col>
                      <Col span={6}>
                        <Statistic
                          title={<span style={{ fontSize: 10, color: '#94A3B8', fontWeight: 600 }}>执行</span>}
                          value={s.total_executions}
                          styles={{ content: { fontSize: 16, fontFamily: 'JetBrains Mono, Fira Code, monospace', fontWeight: 700 } }}
                        />
                      </Col>
                    </Row>

                    <div style={{ marginTop: 14 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 5 }}>
                        <span style={{ fontSize: 11, color: '#94A3B8', fontWeight: 600 }}>通过率</span>
                        <span style={{
                          fontSize: 13, fontWeight: 700,
                          fontFamily: 'JetBrains Mono, Fira Code, monospace',
                          color: rate >= 80 ? '#10B981' : rate >= 50 ? '#F59E0B' : '#EF4444',
                        }}>
                          {rate}%
                        </span>
                      </div>
                      <Progress
                        percent={rate}
                        showInfo={false}
                        size="small"
                        strokeColor={
                          rate >= 80
                            ? { '0%': '#4F46E5', '100%': '#7C3AED' }
                            : rate >= 50
                            ? { '0%': '#F59E0B', '100%': '#FBBF24' }
                            : { '0%': '#EF4444', '100%': '#F87171' }
                        }
                        railColor="#E2E8F0"
                      />
                    </div>

                    <div style={{ marginTop: 10, display: 'flex', gap: 16, fontSize: 12 }}>
                      <span style={{ color: '#10B981', display: 'flex', alignItems: 'center', gap: 4 }}>
                        <CheckCircleOutlined /> 通过 {s.passed_executions}
                      </span>
                      <span style={{ color: '#EF4444' }}>✕ 失败 {s.failed_executions}</span>
                    </div>
                  </>
                ) : (
                  <Row gutter={8} style={{ marginTop: 4 }}>
                    {['接口', 'UI', '套件', '执行'].map((l) => (
                      <Col span={6} key={l}>
                        <Statistic title={l} value="-" styles={{ content: { color: '#C0C0C0' } }} />
                      </Col>
                    ))}
                  </Row>
                )}
              </Card>
            </Col>
          );
        })}
      </Row>

      {projects.length === 0 && (
        <Card style={{ textAlign: 'center', padding: 60 }}>
          <AppstoreOutlined style={{ fontSize: 48, color: '#CBD5E1', marginBottom: 12 }} />
          <p style={{ color: '#94A3B8', fontSize: 15 }}>暂无项目，请先创建项目</p>
        </Card>
      )}
    </div>
  );
}
