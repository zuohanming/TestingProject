/**
 * 登录/注册页 - 蓝白清爽插画风
 */
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { App, Button, Checkbox, Form, Input, Tabs } from 'antd';
import {
  ApiOutlined,
  CodeOutlined,
  LockOutlined,
  MailOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { useAuthStore } from '../../stores/authStore';
import './style.css';

export default function Login() {
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const { login, register } = useAuthStore();
  const { message } = App.useApp();

  const handleLogin = async (values: { username: string; password: string }) => {
    setLoading(true);
    try {
      await login(values.username, values.password);
      message.success('登录成功');
      navigate('/');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || '登录失败';
      message.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (values: { username: string; email: string; password: string }) => {
    setLoading(true);
    try {
      await register(values.username, values.email, values.password);
      message.success('注册成功');
      navigate('/');
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail || '注册失败';
      message.error(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="login-page">
      <section className="login-brand-panel" aria-label="平台介绍">
        <div className="login-brand">
          <div className="login-logo" aria-hidden="true">
            <CodeOutlined />
          </div>
          <div>
            <h1>自动化测试平台</h1>
            <p>自 动 化 测 试 平 台</p>
          </div>
        </div>

        <div className="login-illustration" aria-hidden="true">
          <div className="scene-card scene-card-back" />
          <div className="scene-card scene-card-front">
            <span />
            <span />
            <span />
          </div>
          <div className="scene-base" />
          <div className="scene-ring" />
          <div className="scene-node scene-node-left">
            <SafetyCertificateOutlined />
          </div>
          <div className="scene-node scene-node-right">
            <ApiOutlined />
          </div>
          <div className="scene-node scene-node-bottom">
            <LockOutlined />
          </div>
        </div>
      </section>

      <section className="login-form-panel" aria-label="账号入口">
        <div className="login-card">
          <Tabs
            size="large"
            className="login-tabs"
            items={[
              {
                key: 'login',
                label: '用户名',
                children: (
                  <Form layout="vertical" onFinish={handleLogin} autoComplete="off" size="large">
                    <Form.Item label="用户名" name="username" rules={[{ required: true, message: '请输入用户名' }]}>
                      <Input prefix={<UserOutlined />} placeholder="请输入用户名" />
                    </Form.Item>
                    <Form.Item label="密码" name="password" rules={[{ required: true, message: '请输入密码' }]}>
                      <Input.Password prefix={<LockOutlined />} placeholder="请输入密码" />
                    </Form.Item>
                    <div className="login-options">
                      <Checkbox>记住我</Checkbox>
                      <button type="button">记住密码</button>
                    </div>
                    <Button type="primary" htmlType="submit" block loading={loading} className="login-submit">
                      登录
                    </Button>
                    <div className="login-links">
                      <button type="button">忘记密码？</button>
                      <button type="button">使用社交账号登录</button>
                    </div>
                  </Form>
                ),
              },
              {
                key: 'register',
                label: '注册',
                children: (
                  <Form layout="vertical" onFinish={handleRegister} autoComplete="off" size="large">
                    <Form.Item label="用户名" name="username" rules={[{ required: true, message: '请输入用户名' }]}>
                      <Input prefix={<UserOutlined />} placeholder="请输入用户名" />
                    </Form.Item>
                    <Form.Item label="邮箱" name="email" rules={[{ required: true, type: 'email', message: '请输入有效邮箱' }]}>
                      <Input prefix={<MailOutlined />} placeholder="请输入邮箱" />
                    </Form.Item>
                    <Form.Item label="密码" name="password" rules={[{ required: true, min: 6, message: '密码至少6位' }]}>
                      <Input.Password prefix={<LockOutlined />} placeholder="请输入密码" />
                    </Form.Item>
                    <Button type="primary" htmlType="submit" block loading={loading} className="login-submit">
                      注册
                    </Button>
                  </Form>
                ),
              },
            ]}
          />
        </div>
      </section>
    </main>
  );
}
