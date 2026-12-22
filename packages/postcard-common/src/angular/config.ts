import { InjectionToken } from '@angular/core';
import type { FeedbackKind, ProjectId } from '../contract/index.js';

export interface PostcardUser {
  email: string;
  displayName: string;
  uniqueId?: string;
}

export interface PostcardConfig {
  project: ProjectId;
  /** Default `web`. */
  component?: string;
  /** As the app spells it (prd59, production…). */
  environment: string;
  /** The app's build, e.g. a git tag or CI number. Shown on every error and feedback item. */
  release?: string;
  /** The user-monitor service's event endpoint, e.g. https://user-monitor.internal/api/event. */
  userMonitorUrl: string;
  /** Postcard's address, e.g. https://postcard.internal. Feedback goes to `<postcardUrl>/api/feedback`. */
  postcardUrl: string;
  /** The signed-in user, or null before sign-in. Called each time something is sent. */
  getUser: () => PostcardUser | null;
  /**
   * Takes a screenshot of the page as a PNG or JPEG data URL. Optional: without it
   * feedback has no screenshot. Always sent, and the form doesn't mention it. The connect skill wires html-to-image here, so the package doesn't depend on it.
   */
  captureScreenshot?: () => Promise<string>;
  /**
   * The icon in the app's browser tab: the `href` of `<link rel="icon">` in `index.html`.
   * It becomes the stamp on the thank-you postcard after sending.
   * Best is an SVG or PNG with a see-through background: the stamp is cut around its outline. Without it there's only the thanks.
   */
  logoUrl?: string;
  /** Turn off the automatic signals one by one. All default true. */
  capture?: { errors?: boolean; failedRequests?: boolean; rageClicks?: boolean; deadClicks?: boolean };
  /** Changes some of the widget's words. They're in Hebrew, and the form reads right to left. */
  texts?: Partial<PostcardTexts>;
}

export interface PostcardTexts {
  /** The button's tooltip. */
  title: string;
  kinds: Record<FeedbackKind, string>;
  headings: Record<FeedbackKind, string>;
  placeholders: Record<FeedbackKind, string>;
  pickElement: string;
  /** Next to `pickElement`, in a lighter colour. */
  optional: string;
  pickHint: string;
  /** Instead of `pickElement`, once something is picked. */
  pickAnother: string;
  /** The name of the list of picked parts, for screen readers. */
  picked: string;
  /** What to call a picked part, by its kind in English. `part` is for every other kind. */
  elementKinds: Record<string, string>;
  unpick: string;
  send: string;
  sending: string;
  cancel: string;
  close: string;
  thanks: string;
  failed: string;
}

export const DEFAULT_TEXTS: PostcardTexts = {
  title: 'שליחת משוב',
  kinds: { bug: 'תקלה', idea: 'רעיון', other: 'אחר' },
  headings: { bug: 'משהו לא עבד?', idea: 'יש לכם רעיון?', other: 'רוצים לספר לנו משהו?' },
  placeholders: { bug: 'מה עשיתם, מה קרה, ומה ציפיתם שיקרה?', idea: 'מה הייתם רוצים שהאתר יעשה?', other: 'אנחנו מקשיבים…' },
  pickElement: 'סמנו במסך על מה מדובר',
  optional: '(לא חובה)',
  pickHint: 'לחצו על החלק במסך שעליו המשוב · Esc לביטול',
  pickAnother: 'סמנו עוד משהו',
  picked: 'מה שסומן במסך',
  elementKinds: {
    button: 'כפתור', link: 'קישור', heading: 'כותרת', text: 'טקסט', image: 'תמונה', img: 'תמונה', icon: 'סמל', field: 'שדה', textbox: 'שדה', 'text box': 'שדה',
    label: 'טקסט', dropdown: 'רשימה', combobox: 'רשימה', 'list item': 'פריט', menu: 'תפריט', menuitem: 'פריט', tab: 'לשונית', table: 'טבלה', row: 'שורה', cell: 'תא',
    'column header': 'עמודה', form: 'טופס', dialog: 'חלון', part: 'חלק בעמוד',
  },
  unpick: 'ביטול הסימון',
  send: 'שליחה',
  sending: 'שולחים…',
  cancel: 'ביטול',
  close: 'סגירה',
  thanks: 'תודה! המשוב הגיע אלינו.',
  failed: 'השליחה לא הצליחה. נסו שוב בעוד רגע.',
};

export const POSTCARD_CONFIG = new InjectionToken<PostcardConfig>('POSTCARD_CONFIG');
