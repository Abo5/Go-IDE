import {z} from 'zod';

/**
 * Logical file types referenced by manifests. NOT raw MIME — the registry maps
 * a logical type to one or more accepted MIME types so manifests stay portable.
 */
export const FILE_TYPES = [
  'image',
  'image/png',
  'image/jpeg',
  'image/heic',
  'pdf',
  'file/pdf',
  'docx',
  'file/docx',
  'xlsx',
  'file/xlsx',
  'text',
  'text/plain',
  'url',
  'file/any',
] as const;

export type FileType = (typeof FILE_TYPES)[number];

export const FileTypeSchema = z.enum(FILE_TYPES);

/**
 * A FilePointer references a staged file. The actual bytes live in the
 * App Group container (iOS) or in a temp dir (tests). Handlers receive
 * pointers, never raw bytes — keeps RN bridge cheap.
 */
export interface FilePointer {
  readonly id: string;
  readonly path: string;
  readonly mime: string;
  readonly sizeBytes: number;
  readonly displayName: string;
  readonly stagedAt: number; // epoch ms
}

export const FilePointerSchema = z.object({
  id: z.string().min(1),
  path: z.string().min(1),
  mime: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  displayName: z.string().min(1),
  stagedAt: z.number().int().positive(),
});

export const FILE_TYPE_TO_MIME: Record<string, readonly string[]> = {
  image: ['image/png', 'image/jpeg', 'image/heic', 'image/heif', 'image/webp'],
  'image/png': ['image/png'],
  'image/jpeg': ['image/jpeg'],
  'image/heic': ['image/heic', 'image/heif'],
  pdf: ['application/pdf'],
  'file/pdf': ['application/pdf'],
  docx: [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ],
  'file/docx': [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ],
  xlsx: [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ],
  'file/xlsx': [
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ],
  text: ['text/plain', 'text/markdown'],
  'text/plain': ['text/plain'],
  url: ['text/uri-list'],
  'file/any': ['*/*'],
};

export function fileTypeAcceptsMime(type: FileType, mime: string): boolean {
  const accepted = FILE_TYPE_TO_MIME[type] ?? [];
  if (accepted.includes('*/*')) {return true;}
  return accepted.includes(mime.toLowerCase());
}
