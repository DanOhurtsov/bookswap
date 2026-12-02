'use client'

import { useRef } from 'react'
import { AVATAR_RULES, type Me } from '@bookswap/shared'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type { AvatarUpload } from '../model/use-avatar-upload'
import { ProfileAvatar } from './ProfileParts'

/** A quiet text action under the photo (canvas `.linkbtn`): 44 px tall, no box. */
const TEXT_ACTION =
  'm-0 inline-flex min-h-11 cursor-pointer items-center border-0 bg-transparent px-1.5 text-[15px] font-semibold disabled:cursor-not-allowed disabled:opacity-60'

/**
 * The photo in the edit card. A chosen file is only previewed, as it is; the form's «Зберегти» sends it,
 * and the server squares and re-encodes it, so the stored photo may be cropped unlike the preview.
 *
 * Canvas sizes: a phone centres an 88 px photo over «Змінити фото» as a text action; a tablet puts a
 * 72 px photo beside an outline button, above the fields; a desktop stacks a 96 px photo over the
 * button, in a column beside the fields.
 */
export function AvatarPicker({ user, avatar }: { user: Me; avatar: AvatarUpload }) {
  const fileInput = useRef<HTMLInputElement>(null)
  const busy = avatar.busy !== null

  return (
    <div className="flex shrink-0 flex-col items-center gap-1 md:flex-row md:flex-wrap md:gap-4 lg:w-36 lg:flex-col lg:flex-nowrap lg:gap-2">
      <ProfileAvatar
        user={{ displayName: user.displayName, avatarUrl: avatar.shownUrl }}
        className="size-[88px] md:size-[72px] lg:size-24"
        fallbackClassName="text-[30px] font-bold md:text-[26px] lg:text-[34px]"
      />
      {/* Opened by «Змінити фото»: a file input cannot be styled as the canvas's button. */}
      <input
        ref={fileInput}
        type="file"
        accept={AVATAR_RULES.types.join(',')}
        aria-label="Фото профілю"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0]

          // The same file picked again after an error must still fire `change`.
          event.target.value = ''
          if (file !== undefined) avatar.choose(file)
        }}
      />
      <div className="flex flex-col items-center md:items-start lg:items-center">
        <Button
          type="button"
          variant="outline"
          className={cn(
            // On a phone the canvas draws it as a text action, from a tablet up as an outline button.
            'h-11 px-3 text-[15px] font-semibold max-md:border-0 max-md:bg-transparent max-md:text-(--canvas-accent) max-md:shadow-none max-md:hover:bg-transparent max-md:hover:text-(--canvas-accent-hover)',
          )}
          disabled={busy}
          onClick={() => fileInput.current?.click()}
        >
          {avatar.busy === 'upload' ? 'Завантажую фото…' : 'Змінити фото'}
        </Button>
        {avatar.shownUrl !== null && (
          <button
            type="button"
            data-ui="button"
            className={cn(TEXT_ACTION, 'text-sm text-(--canvas-muted) hover:text-(--canvas-text)')}
            disabled={busy}
            onClick={avatar.remove}
          >
            {avatar.busy === 'remove' ? 'Видаляю фото…' : 'Видалити фото'}
          </button>
        )}
      </div>
      {avatar.error !== null && (
        <p
          className="field__error m-0 basis-full text-center md:text-left lg:text-center"
          role="alert"
        >
          {avatar.error}
        </p>
      )}
    </div>
  )
}
