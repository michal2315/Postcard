import { Injectable } from '@angular/core';
import { drawStamp, type Stamp } from './stamp-drawing.js';
import { studyLogo } from './logo-study.js';

/**
 * Turns any logo into an engraved postage stamp in the logo's own colour and shape.
 * The feedback widget puts it on the thank-you postcard. Apps can use it for their own fun too.
 *
 *     const stamp = await inject(LogoStamps).createStamp('logos/summer.svg');
 *     // <img [src]="stamp.imageUrl" [width]="stamp.width" [height]="stamp.height" alt="Summer stamp" />
 *
 * The paper is almost white: on a white page, give the image a `drop-shadow` filter so its holes show.
 * See-through logos get a stamp cut around their outline, so upload those without a white box behind them.
 */
@Injectable({ providedIn: 'root' })
export class LogoStamps {
  /** Fails when the logo can't be loaded or is empty. */
  async createStamp(logoUrl: string): Promise<Stamp> {
    // An image inside an image can't load other files, so the logo itself has to be part of the stamp.
    const embeddedLogoUrl = await embed(logoUrl);
    return drawStamp(embeddedLogoUrl, await studyLogo(embeddedLogoUrl));
  }
}

async function embed(logoUrl: string): Promise<string> {
  if (logoUrl.startsWith('data:')) {
    return logoUrl;
  }
  const response = await fetch(logoUrl);
  if (!response.ok) {
    throw new Error(`Couldn't load the logo ${logoUrl}`);
  }
  const file = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
