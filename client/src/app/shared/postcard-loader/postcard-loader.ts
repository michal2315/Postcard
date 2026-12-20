import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RandomPostcard } from '../random-postcard/random-postcard';

/**
 * Shown while data loads: a moving vintage postcard, a different one each time.
 * It waits a moment before appearing, so quick loads don't flash it.
 */
@Component({
  selector: 'pc-postcard-loader',
  imports: [RandomPostcard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<pc-random-postcard class="postcard" kind="loading" />`,
  styleUrl: './postcard-loader.css',
  host: { role: 'status', '[class.compact]': 'compact()' },
})
export class PostcardLoader {
  /** Smaller, for side panels and lists inside a page. */
  readonly compact = input(false);
}
