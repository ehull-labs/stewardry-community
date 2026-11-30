import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { Readable } from 'stream';
import { FilesystemArchiveStore } from './FilesystemArchiveStore';
import { S3ArchiveStore } from './S3ArchiveStore';
import { UnconfiguredArchiveStore } from './UnconfiguredArchiveStore';

describe('organisation archive stores', () => {
  let dir: string;
  let source: string;
  let target: string;

  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'archive-store-'));
    source = path.join(dir, 'source');
    target = path.join(dir, 'target');
    fs.writeFileSync(source, 'dump bytes');
  });
  afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

  describe('on the filesystem', () => {
    const storeIn = () =>
      new FilesystemArchiveStore(path.join(dir, 'archives'));

    it('gives back what was put', async () => {
      const store = storeIn();
      await store.put('org/one.gz', source);
      await store.download('org/one.gz', target);

      expect(fs.readFileSync(target, 'utf8')).toBe('dump bytes');
    });

    it('keeps dumps readable by the server only', async () => {
      const store = storeIn();
      await store.put('org/one.gz', source);
      const stored = path.join(dir, 'archives', 'org', 'one.gz');

      expect(fs.statSync(stored).mode & 0o777).toBe(0o600);
    });

    it('leaves nothing behind when the copy fails', async () => {
      const store = storeIn();

      await expect(
        store.put('org/one.gz', path.join(dir, 'no-such-file')),
      ).rejects.toThrow();
      expect(fs.readdirSync(path.join(dir, 'archives', 'org'))).toEqual([]);
    });

    it('fails to download what is not there', async () => {
      await expect(storeIn().download('nope.gz', target)).rejects.toThrow();
    });

    it('deletes, and deleting twice is fine', async () => {
      const store = storeIn();
      await store.put('org/one.gz', source);
      await store.delete('org/one.gz');
      await store.delete('org/one.gz');

      await expect(store.download('org/one.gz', target)).rejects.toThrow();
    });

    it('refuses a key that leaves its directory', async () => {
      await expect(storeIn().put('../escape.gz', source)).rejects.toThrow();
      expect(fs.existsSync(path.join(dir, 'escape.gz'))).toBe(false);
    });
  });

  describe('on S3', () => {
    /** A real client reads the body, so the file is open and done with. */
    const readingBody = async (command: any) => {
      for await (const _chunk of command.input.Body) {
        // Discarded.
      }
      return {};
    };
    const client = (send: jest.Mock) =>
      new S3ArchiveStore({ send } as any, 'the-bucket');

    it('uploads to the bucket with the file length', async () => {
      const send = jest.fn(readingBody);
      await client(send).put('org/one.gz', source);

      const { input } = send.mock.calls[0][0];
      expect(input.Bucket).toBe('the-bucket');
      expect(input.Key).toBe('org/one.gz');
      expect(input.ContentLength).toBe('dump bytes'.length);
    });

    it('passes on a refused upload', async () => {
      const send = jest.fn(async (command: any) => {
        await readingBody(command);
        throw new Error('denied');
      });

      await expect(client(send).put('k', source)).rejects.toThrow('denied');
    });

    it('downloads to the file', async () => {
      const send = jest.fn().mockResolvedValue({
        Body: Readable.from([Buffer.from('dump bytes')]),
      });
      await client(send).download('k', target);

      expect(fs.readFileSync(target, 'utf8')).toBe('dump bytes');
    });

    it('deletes the object', async () => {
      const send = jest.fn().mockResolvedValue({});
      await client(send).delete('k');

      expect(send.mock.calls[0][0].input).toEqual({
        Bucket: 'the-bucket',
        Key: 'k',
      });
    });
  });

  it('with no storage configured, refuses before anything happens', async () => {
    const store = new UnconfiguredArchiveStore();

    await expect(store.put('k', source)).rejects.toThrow(/storage/i);
    await expect(store.download('k', target)).rejects.toThrow(/storage/i);
  });
});
