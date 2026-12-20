import express from 'express';

export function createQueryRouter(queryController) {
  const router = express.Router();

  router.post('/query', queryController.ask);

  return router;
}
