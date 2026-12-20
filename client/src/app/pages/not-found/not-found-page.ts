import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RandomPostcard } from '../../shared/random-postcard/random-postcard';

/** Shown for an address that doesn't exist. */
@Component({
  selector: 'pc-not-found-page',
  imports: [RouterLink, RandomPostcard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './not-found-page.html',
  styleUrl: './not-found-page.css',
})
export class NotFoundPage {}
