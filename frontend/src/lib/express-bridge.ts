import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import type { NextRequest } from 'next/server';

type ExpressHandler = (req: unknown, res: unknown) => void;

function toBuffer(chunk: Uint8Array | string, encoding?: BufferEncoding | (() => void)): Buffer {
  if (typeof chunk === 'string') {
    return Buffer.from(chunk, typeof encoding === 'string' ? encoding : 'utf8');
  }
  return Buffer.from(chunk);
}

export async function invokeExpress(app: ExpressHandler, request: NextRequest): Promise<Response> {
  const url = new URL(request.url);
  const fullPath = `${url.pathname}${url.search}`;

  const rawBody =
    request.method !== 'GET' && request.method !== 'HEAD'
      ? Buffer.from(await request.arrayBuffer())
      : null;

  const reqStream = new PassThrough() as PassThrough & {
    url: string;
    originalUrl: string;
    method: string;
    headers: Record<string, string>;
    httpVersion: string;
    httpVersionMajor: number;
    httpVersionMinor: number;
    socket: { remoteAddress: string; encrypted: boolean };
    connection: { remoteAddress: string; encrypted: boolean };
  };

  const reqHeaders: Record<string, string> = {};
  request.headers.forEach((value, key) => {
    reqHeaders[key.toLowerCase()] = value;
  });

  reqStream.url = fullPath;
  reqStream.originalUrl = fullPath;
  reqStream.method = request.method;
  reqStream.headers = reqHeaders;
  reqStream.httpVersion = '1.1';
  reqStream.httpVersionMajor = 1;
  reqStream.httpVersionMinor = 1;
  const ip = reqHeaders['x-forwarded-for']?.split(',')[0]?.trim() || '127.0.0.1';
  reqStream.socket = { remoteAddress: ip, encrypted: url.protocol === 'https:' };
  reqStream.connection = reqStream.socket;

  if (rawBody && rawBody.length > 0) {
    reqStream.end(rawBody);
  } else {
    reqStream.end();
  }

  return new Promise<Response>((resolve, reject) => {
    const res = new EventEmitter() as EventEmitter & {
      statusCode: number;
      statusMessage: string;
      headersSent: boolean;
      finished: boolean;
      writableEnded: boolean;
      locals: Record<string, unknown>;
      _headers: Map<string, string | string[]>;
      setHeader(name: string, value: number | string | readonly string[]): unknown;
      getHeader(name: string): string | string[] | undefined;
      getHeaderNames(): string[];
      getHeaders(): Record<string, string | string[]>;
      hasHeader(name: string): boolean;
      removeHeader(name: string): void;
      writeHead(statusCode: number, reasonOrHeaders?: string | Record<string, unknown>, maybeHeaders?: Record<string, unknown>): unknown;
      write(chunk: Uint8Array | string, encoding?: BufferEncoding | (() => void), cb?: () => void): boolean;
      end(chunk?: Uint8Array | string | (() => void), encoding?: BufferEncoding | (() => void), cb?: () => void): unknown;
      flushHeaders(): void;
    };

    const chunks: Buffer[] = [];
    let settled = false;

    res.statusCode = 200;
    res.statusMessage = 'OK';
    res.headersSent = false;
    res.finished = false;
    res.writableEnded = false;
    res.locals = {};
    res._headers = new Map();

    res.setHeader = (name, value) => {
      const normalized = Array.isArray(value) ? value.map(String) : String(value);
      res._headers.set(name.toLowerCase(), normalized);
      return res;
    };
    res.getHeader = (name) => res._headers.get(name.toLowerCase());
    res.getHeaderNames = () => Array.from(res._headers.keys());
    res.getHeaders = () => Object.fromEntries(res._headers.entries());
    res.hasHeader = (name) => res._headers.has(name.toLowerCase());
    res.removeHeader = (name) => {
      res._headers.delete(name.toLowerCase());
    };
    res.flushHeaders = () => {
      res.headersSent = true;
    };
    res.writeHead = (statusCode, reasonOrHeaders, maybeHeaders) => {
      res.statusCode = statusCode;
      const hdrs = typeof reasonOrHeaders === 'string' ? maybeHeaders : reasonOrHeaders;
      if (typeof reasonOrHeaders === 'string') res.statusMessage = reasonOrHeaders;
      if (hdrs && typeof hdrs === 'object') {
        for (const [k, v] of Object.entries(hdrs)) {
          if (v !== undefined) res.setHeader(k, v as string | string[]);
        }
      }
      res.headersSent = true;
      return res;
    };
    res.write = (chunk, encoding, cb) => {
      res.headersSent = true;
      if (chunk) {
        chunks.push(toBuffer(chunk, encoding));
      }
      if (typeof encoding === 'function') encoding();
      else if (typeof cb === 'function') cb();
      return true;
    };
    res.end = (chunk, encoding, cb) => {
      if (typeof chunk === 'function') {
        cb = chunk;
      } else if (chunk) {
        chunks.push(toBuffer(chunk, encoding));
      }
      if (typeof encoding === 'function') cb = encoding;

      res.headersSent = true;
      res.finished = true;
      res.writableEnded = true;
      res.emit('finish');
      res.emit('close');
      if (typeof cb === 'function') cb();

      if (!settled) {
        settled = true;
        const headers = new Headers();
        res._headers.forEach((val, key) => {
          if (Array.isArray(val)) {
            val.forEach((v) => headers.append(key, v));
          } else {
            headers.set(key, val);
          }
        });
        const bodyBuf = chunks.length > 0 ? Buffer.concat(chunks) : null;
        const noBody = res.statusCode === 204 || res.statusCode === 304 || request.method === 'HEAD';
        resolve(new Response(noBody ? null : bodyBuf, { status: res.statusCode, headers }));
      }
      return res;
    };

    try {
      app(reqStream, res);
    } catch (err) {
      if (!settled) {
        settled = true;
        reject(err);
      }
    }
  });
}
