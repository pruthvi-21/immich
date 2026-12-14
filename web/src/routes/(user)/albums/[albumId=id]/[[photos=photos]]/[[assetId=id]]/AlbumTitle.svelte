<script lang="ts">
  import { shortcut } from '#lib/actions/shortcut.ts';
  import { updateAlbumInfoMutation } from '#lib/queries/album.query.ts';
  import { executeMutation } from '#lib/queries/client.ts';
  import { Icon, Textarea } from '@immich/ui';
  import { mdiCogOutline } from '@mdi/js';
  import { t } from 'svelte-i18n';
  import { fromAction } from 'svelte/attachments';

  type Props = {
    id: string;
    albumName: string;
    isEditor: boolean;
    // Immy: smart albums are filled by their rules.
    isSmart?: boolean;
  };

  let { id, albumName, isEditor, isSmart = false }: Props = $props();

  let newAlbumName = $derived(albumName);

  const handleUpdate = async () => {
    newAlbumName = newAlbumName.replaceAll('\n', ' ').trim();

    if (newAlbumName === albumName) {
      return;
    }

    await executeMutation(
      () => updateAlbumInfoMutation({ error: { toast: 'errors.unable_to_save_album' } }),
      [{ id, updateAlbumDto: { albumName: newAlbumName } }],
    );
  };

  const textClasses = 'text-2xl lg:text-6xl text-primary';
</script>

<div class="mb-2 flex items-center gap-3">
  <div class="min-w-0 grow">
    {#if isEditor}
      <Textarea
        bind:value={newAlbumName}
        variant="ghost"
        title={$t('edit_title')}
        onblur={handleUpdate}
        placeholder={$t('add_a_title')}
        class={textClasses}
        {@attach fromAction(shortcut, () => ({
          shortcut: { key: 'Enter' },
          onShortcut: (event) => event.currentTarget.blur(),
        }))}
      />
    {:else}
      <div class={textClasses}>{newAlbumName}</div>
    {/if}
  </div>
  {#if isSmart}
    <span
      class="shrink-0 text-gray-500 dark:text-gray-400"
      title={$t('smart_album_filled_by_rules')}
      data-testid="album-smart"
    >
      <Icon icon={mdiCogOutline} size="32" aria-label={$t('smart_album')} />
    </span>
  {/if}
</div>
