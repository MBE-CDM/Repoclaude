import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { Client, type SFTPWrapper } from 'ssh2';
import type { Fimp01Config, SftpConfig } from './config.js';

/** CI-IMP-B : dépôt vers le Hub et collecte de ses fichiers retour. */
export interface HubTarget {
  readonly description: string;
  /** Dépôt atomique : écriture sous <nom>.tmp puis renommage ; renvoie la taille vérifiée. */
  deposit(localFile: string, name: string): Promise<{ size: number }>;
  listReturns(): Promise<{ name: string; mtime: number }[]>;
  fetchReturn(name: string): Promise<Buffer>;
  close(): Promise<void>;
}

class LocalTarget implements HubTarget {
  constructor(private inDir: string, private outDir: string) {}
  get description() { return `répertoire ${this.inDir}`; }
  async deposit(localFile: string, name: string) {
    fs.mkdirSync(this.inDir, { recursive: true });
    const tmp = path.join(this.inDir, `${name}.tmp`);
    fs.copyFileSync(localFile, tmp);
    fs.renameSync(tmp, path.join(this.inDir, name));
    return { size: fs.statSync(path.join(this.inDir, name)).size };
  }
  async listReturns() {
    if (!fs.existsSync(this.outDir)) return [];
    return fs.readdirSync(this.outDir).filter(isReturnFile).map(name => ({ name, mtime: fs.statSync(path.join(this.outDir, name)).mtimeMs }));
  }
  async fetchReturn(name: string) { return fs.readFileSync(path.join(this.outDir, path.basename(name))); }
  async close() {}
}

export const isReturnFile = (n: string) => /^import_impayes_(errors|archive)_.+\.csv$/i.test(n);

class SftpTarget implements HubTarget {
  private conn?: Client;
  private sftp?: SFTPWrapper;
  constructor(private c: SftpConfig) {}
  get description() { return `sftp://${this.c.user}@${this.c.host}:${this.c.port ?? 22}${this.c.inDir}`; }

  private async open(): Promise<SFTPWrapper> {
    if (this.sftp) return this.sftp;
    const c = this.c;
    const conn = new Client();
    await new Promise<void>((resolve, reject) => {
      conn.once('ready', () => resolve()).once('error', reject).connect({
        host: c.host, port: c.port ?? 22, username: c.user, readyTimeout: 20000,
        privateKey: c.privateKeyFile ? fs.readFileSync(c.privateKeyFile) : undefined,
        passphrase: c.passphraseEnv ? process.env[c.passphraseEnv] : undefined,
        password: c.passwordEnv ? process.env[c.passwordEnv] : undefined,
        hostVerifier: c.hostKeySha256 ? (key: Buffer) => createHash('sha256').update(key).digest('base64').replace(/=+$/, '') === c.hostKeySha256!.replace(/^SHA256:/, '').replace(/=+$/, '') : undefined,
      } as any);
    });
    this.conn = conn;
    this.sftp = await new Promise<SFTPWrapper>((res, rej) => conn.sftp((e, s) => (e ? rej(e) : res(s))));
    return this.sftp;
  }

  async deposit(localFile: string, name: string) {
    const s = await this.open();
    const dir = this.c.inDir.replace(/\/$/, '');
    const tmp = `${dir}/${name}.tmp`, final = `${dir}/${name}`;
    await new Promise<void>((res, rej) => s.fastPut(localFile, tmp, e => (e ? rej(e) : res())));
    // Redépôt à l'identique : un fichier existant est remplacé.
    await new Promise<void>(res => s.unlink(final, () => res()));
    await new Promise<void>((res, rej) => s.rename(tmp, final, e => (e ? rej(e) : res())));
    const st = await new Promise<{ size: number }>((res, rej) => s.stat(final, (e, a) => (e ? rej(e) : res(a))));
    return { size: st.size };
  }

  async listReturns() {
    const s = await this.open();
    const list = await new Promise<any[]>((res, rej) => s.readdir(this.c.outDir, (e, l) => (e ? rej(e) : res(l))));
    return list.filter(f => isReturnFile(f.filename)).map(f => ({ name: f.filename, mtime: f.attrs.mtime * 1000 }));
  }

  async fetchReturn(name: string) {
    const s = await this.open();
    const chunks: Buffer[] = [];
    await new Promise<void>((res, rej) => s.createReadStream(`${this.c.outDir.replace(/\/$/, '')}/${path.posix.basename(name)}`).on('data', (d: Buffer) => chunks.push(d)).on('error', rej).on('close', () => res()));
    return Buffer.concat(chunks);
  }

  async close() { this.conn?.end(); this.conn = undefined; this.sftp = undefined; }
}

export function openTarget(cfg: Fimp01Config): HubTarget {
  if (cfg.localTarget) return new LocalTarget(cfg.localTarget.inDir, cfg.localTarget.outDir);
  return new SftpTarget(cfg.sftp!);
}
