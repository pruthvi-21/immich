import request from 'supertest';
import { ImmyFeaturesController } from 'src/immy/features.controller.js';
import { ControllerContext, controllerSetup } from 'test/utils.js';

describe(ImmyFeaturesController.name, () => {
  let ctx: ControllerContext;

  beforeAll(async () => {
    ctx = await controllerSetup(ImmyFeaturesController, []);
    return () => ctx.close();
  });

  beforeEach(() => {
    ctx.reset();
  });

  describe('GET /immy/features', () => {
    it('is answered without signing in', async () => {
      const { status, body } = await request(ctx.getHttpServer()).get('/immy/features');
      expect(status).toBe(200);
      expect(body).toEqual({ features: expect.any(Array) });
    });
  });
});
