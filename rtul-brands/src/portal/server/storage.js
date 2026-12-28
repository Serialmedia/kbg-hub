// Where the files are: a private Vercel Blob store. Nothing in it has a public address. Uploads go straight from the
// browser to the store, at an address signed for that one file; downloads pass through this server, which checks who is asking.
import { BlobNotFoundError, del, get, head, issueSignedToken, presignUrl } from '@vercel/blob';

process.env.VERCEL_BLOB_RETRIES ??= '2';

export const storage = {
  /** An address the browser can PUT one file to, for an hour. */
  async uploadAddress(path, bytes) {
    const validUntil = Date.now() + 3600e3;
    const token = await issueSignedToken({ pathname: path, operations: ['put'], maximumSizeInBytes: bytes, validUntil });
    const { presignedUrl } = await presignUrl(token, { operation: 'put', pathname: path, access: 'private', maximumSizeInBytes: bytes, addRandomSuffix: false, allowOverwrite: false, validUntil });
    return presignedUrl;
  },
  /** How big a stored file is, or 0 when it isn't there. */
  async size(path) {
    try { return (await head(path)).size; } catch (e) { if (e instanceof BlobNotFoundError) return 0; throw e; }
  },
  /** The file's bytes as a stream, or null. */
  async read(path) { return (await get(path, { access: 'private' }))?.stream || null; },
  async remove(paths) { if (paths.length) await del(paths); },
};
