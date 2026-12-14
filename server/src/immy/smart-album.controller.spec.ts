import request from 'supertest';
import { SmartAlbumController } from 'src/immy/smart-album.controller.js';
import { SmartAlbumService } from 'src/immy/smart-album.service.js';
import { factory } from 'test/small.factory.js';
import { ControllerContext, controllerSetup, mockBaseService } from 'test/utils.js';

describe(SmartAlbumController.name, () => {
  let ctx: ControllerContext;
  const service = mockBaseService(SmartAlbumService);

  beforeAll(async () => {
    ctx = await controllerSetup(SmartAlbumController, [{ provide: SmartAlbumService, useValue: service }]);
    return () => ctx.close();
  });

  beforeEach(() => {
    service.resetAllMocks();
    ctx.reset();
  });

  it('needs signing in', async () => {
    await request(ctx.getHttpServer()).get('/immy/smart-albums');
    expect(ctx.authenticate).toHaveBeenCalled();
  });

  it('needs rules to create one', async () => {
    const { status } = await request(ctx.getHttpServer()).post('/immy/smart-albums').send({ albumName: 'Trips' });
    expect(status).toBe(400);
  });

  it('checks the rules are a search filter', async () => {
    const { status } = await request(ctx.getHttpServer())
      .post('/immy/smart-albums/preview')
      .send({ filter: { notARule: true } });
    expect(status).toBe(400);
  });

  it('needs a valid album id', async () => {
    const { status, body } = await request(ctx.getHttpServer())
      .put('/immy/smart-albums/123')
      .send({ filter: { isFavorite: { eq: true } } });
    expect(status).toBe(400);
    expect(body).toEqual(factory.responses.validationError([{ path: ['id'], message: 'Invalid UUID' }]));
  });

  it('previews with 200', async () => {
    service.preview.mockResolvedValue({ count: 3 });
    const { status, body } = await request(ctx.getHttpServer())
      .post('/immy/smart-albums/preview')
      .send({ filter: { isFavorite: { eq: true } } });
    expect(status).toBe(200);
    expect(body).toEqual({ count: 3 });
  });
});
