import express from 'express';

export function createItemsRouter(itemsController) {
  const router = express.Router();

  router.post('/ingest', itemsController.ingest);
  router.get('/items', itemsController.list);
  router.get('/items/:id', itemsController.getById);
  router.delete('/items/:id', itemsController.remove);

  return router;
}
