import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

type PostcardKind = 'not-found' | 'no-results' | 'loading';

/** The pictures are in public/postcards. To add one, save it there and put its name in this list. */
const POSTCARDS: Record<PostcardKind, { description: string; pictures: string[] }> = {
  'not-found': {
    description: '404 page not found',
    pictures: ['hot-air-balloons', 'lighthouse', 'plane-and-banner', 'road-trip'],
  },
  'no-results': {
    description: 'No results found',
    pictures: ['sunset-sea', 'shooting-star', 'snowy-postbox', 'autumn-bench'],
  },
  // These ones move: the animation is inside the picture file.
  loading: {
    description: 'Loading',
    pictures: ['plane-and-banner', 'road-trip', 'lighthouse', 'steam-train', 'london-bus', 'campfire'],
  },
};

const lastShownPicture: Partial<Record<PostcardKind, string>> = {};

/** Picks a random picture, but never the same one twice in a row. */
function pickPicture(kind: PostcardKind): string {
  const choices = POSTCARDS[kind].pictures.filter((picture) => picture !== lastShownPicture[kind]);
  const picture = choices[Math.floor(Math.random() * choices.length)];
  lastShownPicture[kind] = picture;
  return picture;
}

/** A vintage postcard for the 404 page, an empty list or the loader. A different one each time it appears. */
@Component({
  selector: 'pc-random-postcard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<img [src]="pictureUrl()" [alt]="description()" width="360" height="240" />`,
  styleUrl: './random-postcard.css',
})
export class RandomPostcard {
  readonly kind = input.required<PostcardKind>();

  protected readonly pictureUrl = computed(() => `/postcards/${this.kind()}/${pickPicture(this.kind())}.svg`);
  protected readonly description = computed(() => POSTCARDS[this.kind()].description);
}
