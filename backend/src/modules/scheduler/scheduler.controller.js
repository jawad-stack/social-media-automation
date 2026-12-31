import {
  cancelPublishingJob,
  listPublishingQueue,
  retryPublishingJob,
  scheduleContentItem,
} from './scheduler.service.js';
import { runPublishingQueueWorker } from '../publishing/publishing.service.js';
import { runWeeklyContentGenerationJob } from '../jobs/jobs.service.js';

export async function handleScheduleContent(req, res, next) {
  try {
    const result = await scheduleContentItem(req.user.id, req.body);
    res.status(201).json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
}

export async function handleListQueue(req, res, next) {
  try {
    const jobs = await listPublishingQueue(req.user.id, req.query);
    res.status(200).json({ success: true, data: { jobs } });
  } catch (error) {
    next(error);
  }
}

export async function handleCancelJob(req, res, next) {
  try {
    const job = await cancelPublishingJob(req.user.id, req.params.jobId);
    res.status(200).json({ success: true, data: { job } });
  } catch (error) {
    next(error);
  }
}

export async function handleRetryJob(req, res, next) {
  try {
    const job = await retryPublishingJob(req.user.id, req.params.jobId);
    res.status(200).json({ success: true, data: { job } });
  } catch (error) {
    next(error);
  }
}

export async function handleRunQueueNow(_req, res, next) {
  try {
    const summary = await runPublishingQueueWorker();
    res.status(200).json({ success: true, data: summary });
  } catch (error) {
    next(error);
  }
}

export async function handleGenerateWeek(req, res, next) {
  try {
    const summary = await runWeeklyContentGenerationJob({
      platforms: req.body?.platforms,
      ignorePause: req.body?.ignorePause !== false,
    });
    res.status(200).json({ success: true, data: summary });
  } catch (error) {
    next(error);
  }
}
