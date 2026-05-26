/* ===== 用户与认证 ===== */

/** 用户信息 */
export interface User {
  id: number;
  username: string;
  email: string;
  role: string;       // admin | member | viewer
}

/* ===== 项目与环境 ===== */

/** 项目 */
export interface Project {
  id: number;
  name: string;
  description: string;
  modules?: string[];
  global_variables?: Record<string, string>;
  created_by: number;
  created_at: string;
  updated_at: string;
}

/** 环境配置（base_url + 变量 + 请求头） */
export interface Environment {
  id: number;
  project_id: number;
  name: string;
  base_url: string;
  variables: Record<string, string>;
  headers: Record<string, string>;
  created_at: string;
  updated_at: string;
}

/* ===== API 接口用例 ===== */

/** 断言规则 */
export interface Assertion {
  type: 'status_code' | 'json_path' | 'header';
  path?: string;                           // JSONPath 表达式
  operator?: 'exists' | 'equals' | 'contains';
  value?: unknown;
}

/** 后置提取规则 */
export interface ExtractRule {
  name: string;                            // 变量名
  source: 'response_body' | 'response_headers' | 'status_code';
  path: string;                            // JSONPath / Header名
}

/** API 接口用例 */
export interface ApiTestCase {
  id: number;
  project_id: number;
  name: string;
  description: string;
  method: string;                          // GET | POST | PUT | PATCH | DELETE
  url: string;
  headers: Record<string, string>;
  params: Record<string, string>;
  body: Record<string, unknown>;
  assertions: Assertion[];                 // 断言列表
  variables: Record<string, unknown>;      // 用例级变量（{{变量名}} 引用）
  extract_rules: ExtractRule[];            // 后置提取规则（接口关联）
  created_by: number;
  created_at: string;
  updated_at: string;
}

/* ===== UI 自动化用例 ===== */

/** UI 测试步骤 */
export interface UiStep {
  action: 'navigate' | 'click' | 'fill' | 'type' | 'assert_text' | 'assert_visible' | 'wait' | 'screenshot';
  selector?: string;                       // 元素选择器（CSS / text=xxx / role=xxx）
  value?: string;                          // 输入值或预期文本
  description?: string;                    // 步骤描述
}

/** UI 自动化用例 */
export interface UiTestCase {
  id: number;
  project_id: number;
  name: string;
  description: string;
  module?: string | null;
  target_url: string;                      // 目标页面 URL
  steps: UiStep[];                         // 测试步骤列表
  variables: Record<string, unknown>;      // 用例级变量（{{变量名}} 引用）
  extract_rules: ExtractRule[];            // 后置提取规则
  created_by: number;
  created_at: string;
  updated_at: string;
}

/** Module tree node for UI test case organization */
export interface ModuleTreeNode {
  key: string;
  title: string;
  type: 'all' | 'project' | 'module';
  projectId?: number;
  module?: string | null;
  isLeaf?: boolean;
  children?: ModuleTreeNode[];
  count?: number;
}

/* ===== 测试套件 ===== */

/** 套件中引用的用例（类型 + ID） */
export interface CaseIdRef {
  type: 'api' | 'ui';
  id: number;
}

/** 测试套件（可混合包含 API 和 UI 用例） */
export interface TestSuite {
  id: number;
  project_id: number;
  name: string;
  description: string;
  case_ids: CaseIdRef[];                   // 关联的用例列表
  created_by: number;
  created_at: string;
  updated_at: string;
}

/* ===== 执行记录 ===== */

/** 测试执行记录 */
export interface Execution {
  id: number;
  project_id: number;
  case_type: 'api' | 'ui' | 'suite';
  case_id: number | null;
  suite_id: number | null;
  status: 'pending' | 'running' | 'passed' | 'failed' | 'error' | 'cancelled';
  env_id: number | null;
  result: Record<string, unknown>;         // 执行结果详情（JSONB）
  started_at: string | null;
  finished_at: string | null;
  triggered_by: number;
  created_at: string;
}

/* ===== 告警规则 ===== */

/** 告警规则（失败率阈值） */
export interface AlertRule {
  id: number;
  project_id: number;
  name: string;
  threshold: number;                       // 失败率阈值（百分比）
  enabled: boolean;
  created_by: number;
}

/* ===== RBAC 权限 ===== */

/** 角色 */
export interface Role {
  id: number;
  name: string;
  description: string;
  is_system: boolean;                      // 系统角色不可删除
  resource_ids: number[];                  // 关联的资源 ID 列表
}

/** 资源（菜单或权限点） */
export interface Resource {
  id: number;
  name: string;
  code: string;                            // 权限码（如 project:create）
  description: string;
  parent_id: number | null;                // 父级资源（菜单嵌套）
  is_menu: boolean;                        // 是否为左侧菜单
  menu_path: string | null;                // 菜单对应的前端路由
  menu_icon: string | null;                // 菜单图标名称
  sort_order: number;
  children?: Resource[];                   // 子资源（递归结构）
}
