import express from 'express';
import { config } from './config';
import { cors } from './middleware/cors';
import { errorHandler, notFoundHandler } from './middleware/errors';
import { requestLog } from './middleware/requestLog';
import activityRoutes from './routes/activity';
import adminRoutes from './routes/admin';
import assetRoutes from './routes/assets';
import authRoutes from './routes/auth';
import documentRoutes from './routes/documents';
import exportRoutes from './routes/exports';
import notificationRoutes from './routes/notifications';
import organizationRoutes from './routes/organizations';
import reportRoutes from './routes/reports';
import searchRoutes from './routes/search';
import ticketRoutes from './routes/tickets';
import userRoutes from './routes/users';
import './types';

export function createApp() {
  const app = express();

  app.use(cors);
  app.use(express.json({ limit: config.bodyLimit }));
  app.use(requestLog);

  app.get('/api/health', (_req, res) => {
    const payload: Record<string, unknown> = { status: 'ok', name: config.appName, version: config.version };
    if (config.debug) {
      payload.runtime = { node: process.version, platform: process.platform, uptime: process.uptime() };
      payload.config = config;
    }
    res.json(payload);
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/exports', exportRoutes);
  app.use('/api/users', userRoutes);
  app.use('/api/organizations', organizationRoutes);
  app.use('/api/assets', assetRoutes);
  app.use('/api/tickets', ticketRoutes);
  app.use('/api/documents', documentRoutes);
  app.use('/api/search', searchRoutes);
  app.use('/api/reports', reportRoutes);
  app.use('/api/activity', activityRoutes);
  app.use('/api/notifications', notificationRoutes);
  app.use('/api/admin', adminRoutes);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
