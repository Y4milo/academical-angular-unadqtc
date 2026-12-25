/** Why a file cannot be shown in the viewer, when the reason is the file itself. */
export type FileProblem = 'missing' | 'empty' | 'damaged' | 'locked' | 'unsupported';

/** Empty, or without the «%PDF» mark in its first kilobyte: not worth handing to PDF.js. */
export function problemOfBytes(bytes: ArrayBuffer): FileProblem | null {
  if (bytes.byteLength === 0) return 'empty';
  const start = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 1024));
  for (let i = 0; i + 3 < start.length; i++) {
    if (start[i] === 0x25 && start[i + 1] === 0x50 && start[i + 2] === 0x44 && start[i + 3] === 0x46) return null;
  }

  return 'damaged';
}

/** The PDF.js error that speaks about the file; null when the viewer itself could not start. */
export function problemOfError(error: unknown): FileProblem | null {
  const name = (error as { name?: string } | null)?.name ?? '';
  if (name === 'PasswordException') return 'locked';

  return name === 'InvalidPDFException' || name === 'FormatError' ? 'damaged' : null;
}
