import fs from 'node:fs';
import type { SourceConfig } from './config.js';

/**
 * CI-IMP-A : accès en lecture seule à l'Infocentre.
 * Les requêtes utilisent des binds nommés (:dateExtraction, :codesSociete) convertis
 * au format du pilote ; une liste est développée en autant de paramètres.
 */
export interface SourceSession {
  query(sql: string, binds: Record<string, unknown>): Promise<{ columns: string[]; rows: Record<string, unknown>[] }>;
  close(): Promise<void>;
}

type Style = 'dollar' | 'question' | 'colon' | 'at';
const STYLE: Record<SourceConfig['engine'], Style> = { postgres: 'dollar', mysql: 'question', mariadb: 'question', sqlite: 'question', db2: 'question', oracle: 'colon', mssql: 'at' };

/** Remplace :nom par des paramètres positionnels (hors chaînes et commentaires). */
export function bindNamed(sql: string, binds: Record<string, unknown>, style: Style): { sql: string; params: unknown[] } {
  const params: unknown[] = [];
  const ph = () => { params.push(undefined); const n = params.length; return style === 'dollar' ? `$${n}` : style === 'colon' ? `:p${n}` : style === 'at' ? `@p${n}` : '?'; };
  let out = '', i = 0;
  while (i < sql.length) {
    const c = sql[i];
    if (c === "'" ) { const j = sql.indexOf("'", i + 1); const e = j < 0 ? sql.length : j + 1; out += sql.slice(i, e); i = e; continue; }
    if (sql.startsWith('--', i)) { const j = sql.indexOf('\n', i); const e = j < 0 ? sql.length : j; out += sql.slice(i, e); i = e; continue; }
    if (sql.startsWith('/*', i)) { const j = sql.indexOf('*/', i); const e = j < 0 ? sql.length : j + 2; out += sql.slice(i, e); i = e; continue; }
    const m = c === ':' && sql[i - 1] !== ':' && sql[i + 1] !== ':' ? /^:([A-Za-z_]\w*)/.exec(sql.slice(i)) : null;
    if (m && m[1] in binds) {
      const v = binds[m[1]];
      if (Array.isArray(v)) {
        if (!v.length) throw new Error(`Liste vide pour :${m[1]}`);
        out += v.map(x => { const p = ph(); params[params.length - 1] = x; return p; }).join(', ');
      } else { out += ph(); params[params.length - 1] = v; }
      i += m[0].length; continue;
    }
    out += c; i++;
  }
  return { sql: out, params };
}

const password = (c: SourceConfig) => (c.passwordEnv ? process.env[c.passwordEnv] : undefined);

export async function openSource(c: SourceConfig): Promise<SourceSession> {
  const style = STYLE[c.engine];
  const run = (exec: (sql: string, params: unknown[]) => Promise<{ columns: string[]; rows: any[] }>) =>
    (sql: string, binds: Record<string, unknown>) => { const b = bindNamed(sql, binds, style); return exec(b.sql, b.params); };

  switch (c.engine) {
    case 'sqlite': {
      const { default: Database } = await import('better-sqlite3');
      const db = new Database(c.file!, { readonly: true, fileMustExist: true });
      return {
        query: run(async (sql, p) => { const st = db.prepare(sql); return { columns: st.columns().map(x => x.name), rows: st.all(...(p as any[])) as any[] }; }),
        close: async () => { db.close(); },
      };
    }
    case 'postgres': {
      const { default: pg } = await import('pg');
      const cl = new pg.Client({ host: c.host, port: c.port ?? 5432, database: c.database, user: c.user, password: password(c), ssl: c.ssl ? { rejectUnauthorized: true } : undefined });
      await cl.connect();
      await cl.query('SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY');
      if (c.schema) await cl.query(`SET search_path TO "${c.schema.replace(/"/g, '')}"`);
      return { query: run(async (sql, p) => { const r = await cl.query(sql, p as any[]); return { columns: r.fields.map(f => f.name), rows: r.rows }; }), close: () => cl.end() };
    }
    case 'mysql': case 'mariadb': {
      const m = await import('mysql2/promise');
      const cn = await m.createConnection({ host: c.host, port: c.port ?? 3306, database: c.schema ?? c.database, user: c.user, password: password(c), ssl: c.ssl ? {} : undefined, dateStrings: true });
      await cn.query('SET SESSION TRANSACTION READ ONLY');
      return { query: run(async (sql, p) => { const [rows, fields] = await cn.query(sql, p); return { columns: (fields as any[]).map(f => f.name), rows: rows as any[] }; }), close: () => cn.end() };
    }
    case 'mssql': {
      const { default: sql } = await import('mssql');
      const pool = await new sql.ConnectionPool({ server: c.host!, port: c.port ?? 1433, database: c.database, user: c.user, password: password(c), options: { encrypt: !!c.ssl, trustServerCertificate: !c.ssl, readOnlyIntent: true } as any }).connect();
      return {
        query: run(async (text, p) => { const rq = pool.request(); p.forEach((v, i) => rq.input(`p${i + 1}`, v as any)); const r = await rq.query(text); return { columns: Object.keys(r.recordset?.columns ?? {}), rows: r.recordset ?? [] }; }),
        close: () => pool.close(),
      };
    }
    case 'oracle': {
      const { default: oracledb } = await import('oracledb');
      const cn = await oracledb.getConnection({ user: c.user, password: password(c), connectString: c.connectString ?? `${c.host}:${c.port ?? 1521}/${c.database}` });
      if (c.schema) await cn.execute(`ALTER SESSION SET CURRENT_SCHEMA = ${c.schema.replace(/[^\w$#]/g, '')}`);
      await cn.execute('SET TRANSACTION READ ONLY');
      return {
        query: run(async (sql, p) => { const r = await cn.execute(sql, p as any[], { outFormat: oracledb.OUT_FORMAT_OBJECT }); return { columns: r.metaData?.map(m => m.name) ?? [], rows: (r.rows ?? []) as any[] }; }),
        close: async () => { await cn.rollback(); await cn.close(); },
      };
    }
    case 'db2': {
      let ibm: any;
      try { ibm = (await import('ibm_db' as string)).default; } catch (e: any) { throw new Error(`Pilote DB2 (ibm_db) indisponible : ${String(e.message).split('\n')[0]}`); }
      const cn = await ibm.open(`DATABASE=${c.database};HOSTNAME=${c.host};PORT=${c.port ?? 50000};PROTOCOL=TCPIP;UID=${c.user};PWD=${password(c) ?? ''};${c.ssl ? 'Security=SSL;' : ''}${c.schema ? `CurrentSchema=${c.schema};` : ''}`);
      return { query: run(async (sql, p) => { const rows = await cn.query(sql, p); return { columns: Object.keys(rows[0] ?? {}), rows }; }), close: () => cn.close() };
    }
  }
}

export const readSql = (file: string) => fs.readFileSync(file, 'utf8').trim().replace(/;\s*$/, '');
