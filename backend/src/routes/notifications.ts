import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { getPreferences, listTemplates, renderMessage, sampleContext, savePreferences } from '../services/notifications';
import { deepMerge } from '../utils/merge';
import { badRequest, optionalString } from '../utils/validation';

const router = Router();
router.use(authenticate);

router.get('/preferences', (req, res) => {
  res.json({ preferences: getPreferences(req.user!.id) });
});

router.put('/preferences', (req, res) => {
  const current = getPreferences(req.user!.id);
  const settings = deepMerge(current.settings, req.body.settings || {});
  const preferences = savePreferences(req.user!.id, {
    settings,
    signature_template:
      req.body.signature_template === undefined
        ? current.signature_template
        : optionalString(req.body.signature_template, 'signature_template', 1000),
    webhook_url:
      req.body.webhook_url === undefined ? current.webhook_url : optionalString(req.body.webhook_url, 'webhook_url', 500),
  });
  res.json({ preferences });
});

router.post('/preview', (req, res) => {
  const user = req.user!;
  const preferences = getPreferences(user.id);
  const templates = listTemplates(user.orgId);
  const template = templates.find((item) => item.template_key === req.body.templateKey) ?? templates[0];
  if (!template) throw badRequest('No message templates are configured');
  const signature = req.body.signature_template ?? preferences.signature_template;
  res.json({ preview: renderMessage(template.subject, template.body, signature, sampleContext(user)) });
});

router.post('/webhook/test', async (req, res) => {
  const preferences = getPreferences(req.user!.id);
  const url = req.body.url || preferences.webhook_url;
  if (!url) throw badRequest('No webhook URL is configured');
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ event: 'kitroom.test', sentAt: new Date().toISOString(), user: req.user!.email }),
  });
  const text = await response.text();
  res.json({ delivered: response.ok, status: response.status, response: text.slice(0, 2000) });
});

export default router;
