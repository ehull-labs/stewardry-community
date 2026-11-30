import { UnitOfWork } from './UnitOfWork.service';

/** A transaction whose commit and rollback settle only when told to. */
const fakeTransaction = () => {
  const settle: { commit?: () => void; rollback?: () => void } = {};
  const trx = {
    commit: jest.fn(
      () => new Promise<void>((resolve) => (settle.commit = resolve)),
    ),
    rollback: jest.fn(
      () => new Promise<void>((resolve) => (settle.rollback = resolve)),
    ),
  };
  const knex = { transaction: jest.fn(async () => trx) };
  const uow = new UnitOfWork(() => knex as any);
  return { trx, knex, settle, uow };
};

const flush = () => new Promise((resolve) => setImmediate(resolve));

describe('UnitOfWork.withTransaction', () => {
  it('resolves only once the commit has finished', async () => {
    const { trx, settle, uow } = fakeTransaction();
    let resolved = false;
    const running = uow
      .withTransaction(async () => 'done')
      .then((value) => {
        resolved = true;
        return value;
      });

    await flush();
    expect(trx.commit).toHaveBeenCalledTimes(1);
    expect(resolved).toBe(false);

    settle.commit!();
    await expect(running).resolves.toBe('done');
  });

  it('rejects when the commit fails', async () => {
    const { trx, uow } = fakeTransaction();
    trx.commit.mockRejectedValueOnce(new Error('commit failed'));

    await expect(uow.withTransaction(async () => 'done')).rejects.toThrow(
      'commit failed',
    );
  });

  it('rolls back, then rethrows the work’s error', async () => {
    const { trx, settle, uow } = fakeTransaction();
    let settled = false;
    const running = uow
      .withTransaction(async () => {
        throw new Error('work failed');
      })
      .finally(() => (settled = true));
    running.catch(() => undefined);

    await flush();
    expect(trx.rollback).toHaveBeenCalledTimes(1);
    expect(trx.commit).not.toHaveBeenCalled();
    expect(settled).toBe(false);

    settle.rollback!();
    await expect(running).rejects.toThrow('work failed');
  });

  it('keeps the work’s error when the rollback also fails', async () => {
    const { trx, uow } = fakeTransaction();
    trx.rollback.mockRejectedValueOnce(new Error('rollback failed'));

    await expect(
      uow.withTransaction(async () => {
        throw new Error('work failed');
      }),
    ).rejects.toThrow('work failed');
  });

  it('leaves a transaction it was given to its owner', async () => {
    const { trx, knex, uow } = fakeTransaction();

    await uow.withTransaction(async () => 'done', trx as any);

    expect(knex.transaction).not.toHaveBeenCalled();
    expect(trx.commit).not.toHaveBeenCalled();
  });
});
