import { Queue } from 'bullmq';
import { HttpStatus, Injectable } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { OrganizationBuildQueue } from '../Organization.types';
import { ServiceError } from '@/modules/Items/ServiceError';

@Injectable()
export class GetBuildOrganizationBuildJob {
  constructor(
    @InjectQueue(OrganizationBuildQueue)
    private readonly organizationBuildQueue: Queue,
  ) {}

  /**
   * Gets the build job details by job ID.
   * @param {string} jobId - The ID of the job to retrieve.
   * @returns {Promise<any>} - Returns the job details.
   */
  async getJobDetails(jobId: string, userId: number): Promise<any> {
    const job = await this.organizationBuildQueue.getJob(jobId);

    // A build-job id is not an authorization boundary. Treat a missing job and
    // a job owned by someone else identically so callers cannot enumerate
    // provisioning progress or infer another user's workspace activity.
    if (!job || job.data?.userId !== userId) {
      throw new ServiceError(
        'JOB.NOT_FOUND',
        'Job not found',
        undefined,
        HttpStatus.NOT_FOUND,
      );
    }
    const state = await job.getState();

    return {
      id: job.id,
      state,
      progress: job.progress,
      isCompleted: state === 'completed',
      isRunning: state === 'active',
      isWaiting: state === 'waiting' || state === 'waiting-children',
      isFailed: state === 'failed',
    };
  }
}
