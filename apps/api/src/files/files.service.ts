import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync } from 'node:fs';
import { readdir, unlink, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { ConfigService } from '@nestjs/config';

const ALLOWED_MIME: Record<string, string> = {
  'application/pdf': '.pdf',
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
};

export interface StoredFile {
  url: string;
  fileName: string;
  originalName: string;
  mimeType: string;
  size: number;
}

@Injectable()
export class FilesService {
  private readonly root: string;
  private readonly maxBytes: number;

  constructor(private readonly config: ConfigService) {
    this.root = resolve(process.cwd(), this.config.get<string>('UPLOAD_DIR') || './uploads');
    this.maxBytes = (this.config.get<number>('MAX_UPLOAD_MB') || 5) * 1024 * 1024;
  }

  get uploadRoot() {
    return this.root;
  }

  async save(
    file: { buffer: Buffer; originalname: string; mimetype: string; size: number } | undefined,
    hospitalId: string,
  ): Promise<StoredFile> {
    if (!file?.buffer?.length) throw new BadRequestException('No file provided');
    if (file.size > this.maxBytes) {
      throw new BadRequestException(`File exceeds the ${Math.round(this.maxBytes / 1024 / 1024)}MB limit`);
    }
    const ext = ALLOWED_MIME[file.mimetype];
    if (!ext) throw new BadRequestException('Only PDF, PNG, JPG or WEBP files are allowed');

    const dir = join(this.root, hospitalId);
    mkdirSync(dir, { recursive: true });
    const fileName = `${randomUUID()}${ext}`;
    await writeFile(join(dir, fileName), file.buffer);

    return {
      url: `/files/${hospitalId}/${fileName}`,
      fileName,
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
    };
  }

  resolveSafe(hospitalId: string, fileName: string): string {
    if (!/^[A-Za-z0-9._-]+$/.test(fileName) || fileName.startsWith('.')) {
      throw new BadRequestException('Invalid file name');
    }
    if (!/^[A-Za-z0-9_-]+$/.test(hospitalId)) {
      throw new BadRequestException('Invalid hospital reference');
    }
    const full = resolve(this.root, hospitalId, fileName);
    const base = resolve(this.root, hospitalId);
    if (!full.startsWith(base + (process.platform === 'win32' ? '\\' : '/'))) {
      throw new BadRequestException('Invalid file path');
    }
    if (!existsSync(full)) throw new NotFoundException('File not found');
    return full;
  }

  stream(path: string) {
    return createReadStream(path);
  }

  async remove(hospitalId: string, fileName: string) {
    const path = this.resolveSafe(hospitalId, fileName);
    await unlink(path);
    return { success: true };
  }

  async list(hospitalId: string) {
    const dir = join(this.root, hospitalId);
    if (!existsSync(dir)) return [];
    const entries = await readdir(dir);
    return entries
      .filter((name) => !name.startsWith('.'))
      .map((name) => {
        const ext = extname(name).toLowerCase();
        return {
          fileName: name,
          url: `/files/${hospitalId}/${name}`,
          mimeType:
            ext === '.pdf'
              ? 'application/pdf'
              : ext === '.png'
                ? 'image/png'
                : ext === '.webp'
                  ? 'image/webp'
                  : 'image/jpeg',
        };
      });
  }
}
