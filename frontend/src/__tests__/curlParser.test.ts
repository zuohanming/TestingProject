import { describe, it, expect } from 'vitest';
import { parseCurl } from '../utils/curlParser';

describe('parseCurl', () => {
  it('应提取基本 GET 请求的 URL（无引号）', () => {
    const result = parseCurl('curl https://api.example.com/users');
    expect(result.method).toBe('GET');
    expect(result.url).toBe('https://api.example.com/users');
  });

  it('应解析 -X 指定的方法', () => {
    const result = parseCurl("curl -X POST https://api.example.com/users -H 'Content-Type: application/json'");
    expect(result.method).toBe('POST');
    expect(result.url).toBe('https://api.example.com/users');
  });

  it('应解析 --request 指定的方法', () => {
    const result = parseCurl("curl --request DELETE https://api.example.com/users/1 --header 'Accept: text/plain'");
    expect(result.method).toBe('DELETE');
    expect(result.url).toBe('https://api.example.com/users/1');
  });

  it('应提取请求头（-H）', () => {
    const result = parseCurl(
      `curl -X GET 'https://api.example.com/users' -H 'Content-Type: application/json' -H 'Authorization: Bearer token123'`
    );
    expect(result.headers).toEqual({
      'Content-Type': 'application/json',
      'Authorization': 'Bearer token123',
    });
  });

  it('应提取请求头（--header）', () => {
    const result = parseCurl(
      `curl 'https://api.example.com/users' --header 'Accept: application/json'`
    );
    expect(result.headers).toEqual({ 'Accept': 'application/json' });
  });

  it('遇到重复请求头时保留第一个', () => {
    const result = parseCurl(
      `curl 'https://api.example.com' -H 'X-Custom: first' -H 'X-Custom: second'`
    );
    expect(result.headers['X-Custom']).toBe('first');
  });

  it('应提取 --data 单引号请求体并默认方法为 POST', () => {
    const result = parseCurl(
      `curl 'https://api.example.com/users' --data '{"name":"test","email":"a@b.com"}'`
    );
    expect(result.method).toBe('POST');
    expect(result.body).toBe('{\n  "name": "test",\n  "email": "a@b.com"\n}');
  });

  it('应提取 --data-raw 请求体', () => {
    const result = parseCurl(
      `curl -X PUT 'https://api.example.com/users/1' --data-raw '{"name":"updated"}'`
    );
    expect(result.method).toBe('PUT');
    expect(result.body).toBe('{\n  "name": "updated"\n}');
  });

  it('应提取 -d 请求体', () => {
    const result = parseCurl(
      `curl 'https://api.example.com/login' -d 'username=admin&password=123'`
    );
    expect(result.method).toBe('POST');
    expect(result.body).toBe('username=admin&password=123');
  });

  it('JSON 请求体应格式化为易读格式', () => {
    const result = parseCurl(
      `curl 'https://api.example.com' -d '{"nested":{"a":1,"b":2}}'`
    );
    expect(result.body).toBe('{\n  "nested": {\n    "a": 1,\n    "b": 2\n  }\n}');
  });

  it('非 JSON 请求体应原样保留', () => {
    const result = parseCurl(
      `curl 'https://api.example.com' -d 'plain text body'`
    );
    expect(result.body).toBe('plain text body');
  });

  it('应从 URL 中提取查询参数', () => {
    const result = parseCurl('curl https://api.example.com/users?page=1&size=10');
    expect(result.url).toBe('https://api.example.com/users');
    expect(result.params).toEqual({ page: '1', size: '10' });
  });

  it('应对查询参数值做 URL 解码', () => {
    const result = parseCurl('curl https://api.example.com/search?q=hello%20world&lang=zh');
    expect(result.params).toEqual({ q: 'hello world', lang: 'zh' });
  });

  it('应处理无值的查询参数', () => {
    const result = parseCurl('curl https://api.example.com/api?debug');
    expect(result.params).toEqual({ debug: '' });
  });

  it('应去除反斜杠换行符拼接', () => {
    const result = parseCurl(
      "curl https://api.example.com/users \\\n  -H 'Content-Type: application/json' \\\n  -d '{\"test\":true}'"
    );
    expect(result.method).toBe('POST');
    expect(result.headers['Content-Type']).toBe('application/json');
  });

  it('应处理 Windows 风格换行（\\r\\n）的反斜杠拼接', () => {
    const result = parseCurl(
      "curl 'https://api.example.com/api' \\\r\n  -X PATCH"
    );
    expect(result.method).toBe('PATCH');
  });

  it('默认 GET 无请求体返回空对象', () => {
    const result = parseCurl('curl https://httpbin.org/get');
    expect(result.method).toBe('GET');
    expect(result.url).toBe('https://httpbin.org/get');
    expect(result.body).toBe('');
    expect(result.headers).toEqual({});
    expect(result.params).toEqual({});
  });

  it('curl 关键字大小写不敏感', () => {
    const result = parseCurl('CURL https://api.example.com/users');
    expect(result.method).toBe('GET');
    expect(result.url).toBe('https://api.example.com/users');
  });

  it('应处理同时有请求体和 -X GET 的 curl（不覆盖方法）', () => {
    const result = parseCurl(
      `curl -X GET https://api.example.com/api -d 'some data'`
    );
    expect(result.method).toBe('GET');
    expect(result.body).toBe('some data');
  });
});
