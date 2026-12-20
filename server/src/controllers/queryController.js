import { validateQueryPayload } from '../lib/validate.js';

export function createQueryController({ rag, config }) {
  return {
    async ask(req, res) {
      const payload = validateQueryPayload(req.body, config);
      const result = await rag.answerQuestion(payload);
      res.status(200).json(result);
    },
  };
}
