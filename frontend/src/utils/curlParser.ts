/**
 * 从 curl 命令字符串中提取 method / url / headers / body / params
 */
export interface CurlParsed {
  method: string;
  url: string;
  headers: Record<string, string>;
  body: string;
  params: Record<string, string>;
}

export function parseCurl(input: string): CurlParsed {
  const s = stripBackslashNewlines(input).trim();

  // 去掉开头的 "curl "
  const cmd = s.replace(/^curl\s+/i, '');

  // 提取方法
  let method = 'GET';
  const methodMatch = cmd.match(/(?:-X|--request)\s+['"]?(\w+)['"]?/i);
  if (methodMatch) {
    method = methodMatch[1].toUpperCase();
  }

  // 提取所有头部
  const headers: Record<string, string> = {};
  const headerRegex = /(?:-H|--header)\s+['"]([^'"]+)['"]/gi;
  let hMatch: RegExpExecArray | null;
  while ((hMatch = headerRegex.exec(cmd)) !== null) {
    const raw = hMatch[1];
    const colonIdx = raw.indexOf(':');
    if (colonIdx > 0) {
      const key = raw.slice(0, colonIdx).trim();
      const val = raw.slice(colonIdx + 1).trim();
      if (key && !headers[key]) {
        headers[key] = val;
      }
    }
  }

  // 提取请求体
  let body = '';
  const dataRegex = /(?:--data-raw|--data|-d)\s+'([^']*)'/gi;
  const dataMatch = dataRegex.exec(cmd);
  if (dataMatch) {
    body = dataMatch[1];
  } else {
    const dqRegex = /(?:--data-raw|--data|-d)\s+"([^"]*)"/gi;
    const dqMatch = dqRegex.exec(cmd);
    if (dqMatch) {
      body = dqMatch[1];
    }
  }

  // 有数据体但未指定方法时默认 POST
  if (!methodMatch && body) {
    method = 'POST';
  }

  // 提取 URL
  let url = '';
  const urlMatch = cmd.match(/(https?:\/\/\S+?)(?:\s|$)/i);
  if (urlMatch) {
    url = stripQuotes(urlMatch[1]).replace(/\\$/, '');
  }

  // 从 URL 中提取查询参数
  const params: Record<string, string> = {};
  const qIdx = url.indexOf('?');
  if (qIdx >= 0) {
    const qs = url.slice(qIdx + 1);
    url = url.slice(0, qIdx);
    for (const pair of qs.split('&')) {
      const [k, v] = pair.split('=');
      if (k) params[decodeURIComponent(k)] = v ? decodeURIComponent(v) : '';
    }
  }

  // 格式化 body 为 pretty JSON
  let formattedBody = body;
  if (body) {
    try {
      formattedBody = JSON.stringify(JSON.parse(body), null, 2);
    } catch {
      formattedBody = body;
    }
  }

  return { method, url, headers, body: formattedBody, params };
}

function stripQuotes(s: string): string {
  if ((s.startsWith("'") && s.endsWith("'")) || (s.startsWith('"') && s.endsWith('"'))) {
    return s.slice(1, -1);
  }
  return s;
}

function stripBackslashNewlines(input: string): string {
  return input.replace(/\\\r?\n\s*/g, ' ');
}
