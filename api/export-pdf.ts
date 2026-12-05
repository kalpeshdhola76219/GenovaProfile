import express from 'express';
import dotenv from 'dotenv';
import { handleExportPdfRequest } from '../server/pdfExporter.ts';

dotenv.config();

const exportApp = express();
exportApp.set('trust proxy', true);

exportApp.use(
  express.json({
    limit: '1mb',
    verify: (req, _res, buf) => {
      (req as any).rawBody = buf;
    },
  })
);

// Convert JSON parse and 1MB payload-size errors cleanly into 400 responses
exportApp.use(
  (err: any, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err) {
      if (err.type === 'entity.too.large' || err.status === 413 || err.statusCode === 413) {
        return res.status(400).json({
          success: false,
          error: 'Request payload exceeds the 1MB size limit.',
        });
      }
      if (err instanceof SyntaxError || err.type === 'entity.parse.failed') {
        return res.status(400).json({
          success: false,
          error: 'Invalid JSON payload in request body.',
        });
      }
      return res.status(400).json({
        success: false,
        error: 'Invalid export request.',
      });
    }
    next();
  }
);

exportApp.post(['/api/export-pdf', '/'], (req, res) => {
  void handleExportPdfRequest(req, res);
});

exportApp.all('*', (_req, res) => {
  res.status(405).json({ success: false, error: 'Method not allowed.' });
});

export default exportApp;
