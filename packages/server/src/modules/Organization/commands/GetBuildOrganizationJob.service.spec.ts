import { HttpStatus } from '@nestjs/common';
import { GetBuildOrganizationBuildJob } from './GetBuildOrganizationJob.service';

describe('GetBuildOrganizationBuildJob', () => {
  const makeService = (job: any) => {
    const queue = { getJob: jest.fn().mockResolvedValue(job) } as any;
    return new GetBuildOrganizationBuildJob(queue);
  };

  it('returns details for the user who owns the build job', async () => {
    const service = makeService({
      id: 'job-1',
      data: { userId: 7 },
      progress: 42,
      getState: jest.fn().mockResolvedValue('active'),
    });

    await expect(service.getJobDetails('job-1', 7)).resolves.toEqual({
      id: 'job-1',
      state: 'active',
      progress: 42,
      isCompleted: false,
      isRunning: true,
      isWaiting: false,
      isFailed: false,
    });
  });

  it.each([undefined, { data: { userId: 8 } }])(
    "does not disclose a missing or another user's job",
    async (job) => {
      const service = makeService(job);

      await expect(service.getJobDetails('job-1', 7)).rejects.toMatchObject({
        errorType: 'JOB.NOT_FOUND',
        message: 'Job not found',
        httpStatus: HttpStatus.NOT_FOUND,
      });
    },
  );
});
