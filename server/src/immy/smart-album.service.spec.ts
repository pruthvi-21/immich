import { forbiddenRules } from 'src/immy/smart-album.service.js';

describe(forbiddenRules.name, () => {
  it('allows ordinary rules', () => {
    expect(forbiddenRules({ isFavorite: { eq: true }, or: [{ city: { eq: 'Paris' } }] })).toEqual([]);
  });

  it('finds rules an album may not use, in "any of" groups too', () => {
    expect(
      forbiddenRules({
        albumIds: { any: ['00000000-0000-4000-8000-000000000000'] },
        or: [{ hasAlbums: { eq: true } }],
      }),
    ).toEqual(['albumIds', 'hasAlbums']);
  });
});
