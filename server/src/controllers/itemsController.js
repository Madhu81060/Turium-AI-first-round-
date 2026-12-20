import { AppError } from '../lib/errors.js';
import { validateIngestPayload } from '../lib/validate.js';

export function createItemsController({ db, rag, config }) {
  return {
    async ingest(req, res) {
      const payload = validateIngestPayload(req.body, config);
      const saved =
        payload.type === 'url'
          ? await rag.ingestUrl(payload)
          : await rag.ingestNote(payload);

      res.status(201).json({ item: saved });
    },

    list(_req, res) {
      const items = db.listItems();
      res.status(200).json({ items, total: items.length });
    },

    getById(req, res) {
      const item = db.getItemById(req.params.id);
      if (!item) {
        throw new AppError(404, 'ITEM_NOT_FOUND', 'Saved item not found.');
      }
      res.status(200).json({ item });
    },

    remove(req, res) {
      const removed = db.deleteItem(req.params.id);
      if (!removed) {
        throw new AppError(404, 'ITEM_NOT_FOUND', 'Saved item not found.');
      }
      res.status(200).json({ deleted: true, id: req.params.id });
    },
  };
}
