import type { ErrorKind, ErrorSource, FeedbackKind, Reporter, TrackedAppId } from '@postcard/shared';

/**
 * Hand-written sample content the mock data is built from.
 * Everything here is made up.
 */

export const SAMPLE_REPORTERS: readonly Reporter[] = [
  { userId: 'u-01', fullName: 'Noa Levi', department: 'Operations' },
  { userId: 'u-02', fullName: 'Daniel Cohen', department: 'Research' },
  { userId: 'u-03', fullName: 'Maya Friedman', department: 'Product' },
  { userId: 'u-04', fullName: 'Itay Shapiro', department: 'Engineering' },
  { userId: 'u-05', fullName: 'Shira Katz', department: 'Support' },
  { userId: 'u-06', fullName: 'Omer Ben-David', department: 'Operations' },
  { userId: 'u-07', fullName: 'Yael Mizrahi', department: 'Research' },
  { userId: 'u-08', fullName: 'Eitan Rosen', department: 'Engineering' },
  { userId: 'u-09', fullName: 'Tamar Avraham', department: 'Design' },
  { userId: 'u-10', fullName: 'Lior Peretz', department: 'Support' },
  { userId: 'u-11', fullName: 'Gal Biton', department: 'Product' },
  { userId: 'u-12', fullName: 'Roni Dahan', department: 'Operations' },
];

export const SAMPLE_BROWSERS: readonly { userAgent: string; label: string }[] = [
  {
    label: 'Chrome 141 / Windows 11',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36',
  },
  {
    label: 'Edge 141 / Windows 11',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36 Edg/141.0.0.0',
  },
  {
    label: 'Firefox 145 / Windows 11',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:145.0) Gecko/20100101 Firefox/145.0',
  },
];

export interface SampleErrorGroup {
  kind: ErrorKind;
  /** Set when whoever caught it would name what broke (the extension, or the back end naming a service). */
  source?: ErrorSource;
  message: string;
  route: string;
}

export interface AppSampleContent {
  routes: readonly string[];
  apiPaths: readonly string[];
  feedbackMessages: Record<FeedbackKind, readonly string[]>;
  pickableElements: readonly string[];
  errorGroups: readonly SampleErrorGroup[];
  aiSubjects: readonly string[];
  aiSuggestions: readonly string[];
}

export const SAMPLE_CONTENT: Record<TrackedAppId, AppSampleContent> = {
  summer: {
    routes: ['/summaries', '/summaries/:summaryId', '/folders/:folderId', '/search', '/settings'],
    apiPaths: ['/api/summaries', '/api/summaries/generate', '/api/folders/tree', '/api/search', '/api/export/word'],
    feedbackMessages: {
      bug: [
        'The summary stopped halfway and the spinner never went away.',
        'Export to Word lost all the bullet points.',
        'Search results still show summaries I deleted yesterday.',
        'The folder tree jumps back to the top every time I rename a folder.',
      ],
      confusing: [
        "Not sure what 'regenerate with focus' actually changes.",
        'Where did my shared summaries go?',
        'The timeline icons have no labels, so I have to guess.',
      ],
      idea: [
        'Let me pin a summary to the top of a folder.',
        'A dark mode would be great for night shifts.',
        'Could the summary show who else has read it?',
      ],
      other: ['Thanks, this saved me an hour today!', 'Is there a list of keyboard shortcuts somewhere?'],
    },
    pickableElements: ['Regenerate button', 'Folder tree', 'Summary title', 'Export menu', 'Timeline'],
    errorGroups: [
      { kind: 'error', message: "TypeError: Cannot read properties of undefined (reading 'sections')", route: '/summaries/:summaryId' },
      { kind: 'http', message: 'POST /api/summaries/generate failed with 504 Gateway Timeout', route: '/summaries/:summaryId' },
      { kind: 'rage-click', message: "Rapid clicks on 'Regenerate'", route: '/summaries/:summaryId' },
      { kind: 'dead-click', message: "Click on 'Share' did nothing", route: '/summaries' },
      { kind: 'http', source: 'postgres', message: 'GET /api/folders/tree failed with 500 Internal Server Error', route: '/folders/:folderId' },
      { kind: 'error', source: 'extension', message: "Summer extension: Cannot read properties of null (reading 'selectionText')", route: '/summaries' },
    ],
    aiSubjects: ['Weekly operations update', 'Q4 research findings', 'Incident review: login outage', 'Budget planning meeting'],
    aiSuggestions: [
      'The team agreed to move the launch to next Tuesday.',
      'Three open risks remain, all owned by Engineering.',
      'Budget is on track; travel spend is 12% under plan.',
    ],
  },
  smalltalk: {
    routes: ['/chats', '/chats/:chatId', '/groups/:groupId', '/contacts', '/settings/notifications'],
    apiPaths: ['/api/messages', '/api/chats', '/api/groups', '/api/presence', '/api/uploads/voice'],
    feedbackMessages: {
      bug: [
        'Messages arrive twice when I switch from Wi-Fi to mobile data.',
        'Voice notes start playing from the middle.',
        'The typing indicator stays on forever.',
        'The unread badge says 3, but every chat is read.',
      ],
      confusing: ['What does the grey tick mean?', "I can't tell whether a group is muted."],
      idea: ['Let me reply to a specific message in a group.', 'Schedule a message to send later.', 'Pin my most important chats.'],
      other: ['Love the new emoji picker!', 'Notifications feel much faster this week.'],
    },
    pickableElements: ['Send button', 'Chat list', 'Voice note player', 'Group header', 'Emoji picker'],
    errorGroups: [
      { kind: 'error', message: "TypeError: Cannot read properties of null (reading 'lastMessage')", route: '/chats/:chatId' },
      { kind: 'http', message: 'POST /api/messages failed with 413 Payload Too Large', route: '/chats/:chatId' },
      { kind: 'rage-click', message: "Rapid clicks on 'Send'", route: '/chats/:chatId' },
      { kind: 'dead-click', message: "Click on 'Mute group' did nothing", route: '/groups/:groupId' },
      { kind: 'error', message: 'Unhandled promise rejection: WebSocket closed before the connection was established', route: '/chats' },
      { kind: 'http', source: 'redis', message: 'GET /api/presence failed with 503 Service Unavailable', route: '/chats' },
      { kind: 'error', source: 'extension', message: 'Summer extension: Could not capture the page: the tab was closed', route: '/chats/:chatId' },
    ],
    aiSubjects: ['Smart reply in team chat', 'Smart reply in direct message', 'Chat summary for a long thread'],
    aiSuggestions: ['Sounds good, see you at 10!', "Thanks, I'll take a look this afternoon.", 'Can we move this to tomorrow?'],
  },
  redbook: {
    routes: ['/inbox', '/inbox/:messageId', '/compose', '/folders/:folderId', '/search'],
    apiPaths: ['/api/mail/inbox', '/api/mail/send', '/api/mail/attachments', '/api/mail/search', '/api/drafts'],
    feedbackMessages: {
      bug: [
        'Attachments over 10 MB fail without any error message.',
        'Reply-all drops everyone who was in CC.',
        "Search can't find emails with Hebrew subjects.",
        'My draft disappeared after the session timed out.',
      ],
      confusing: ["'Archive' and 'Move to folder' look exactly the same.", 'What does the red flag do?'],
      idea: ['Snooze an email until tomorrow morning.', 'Undo send for a few seconds.', 'Show attachment previews in the list.'],
      other: ['The new signature editor is great.', 'Can we get a printable view?'],
    },
    pickableElements: ['Send button', 'Attachment chip', 'Reply-all button', 'Folder list', 'Search box'],
    errorGroups: [
      { kind: 'error', message: "TypeError: Cannot read properties of undefined (reading 'recipients')", route: '/compose' },
      { kind: 'http', message: 'POST /api/mail/attachments failed with 413 Payload Too Large', route: '/compose' },
      { kind: 'http', source: 'elastic', message: 'GET /api/mail/search failed with 500 Internal Server Error', route: '/search' },
      { kind: 'rage-click', message: "Rapid clicks on 'Send'", route: '/compose' },
      { kind: 'dead-click', message: "Click on 'Print' did nothing", route: '/inbox/:messageId' },
      { kind: 'error', source: 'extension', message: 'Summer extension: Unhandled promise rejection: Extension context invalidated', route: '/inbox/:messageId' },
    ],
    aiSubjects: ['Re: Contract renewal', 'Re: Team offsite plans', 'Fwd: Security training reminder'],
    aiSuggestions: [
      "Thanks for the update, I'll review the contract by Thursday.",
      'Count me in for the offsite. Any dietary options?',
      "Done, I've completed the training.",
    ],
  },
  oneshot: {
    routes: ['/gallery', '/gallery/:imageId', '/editor/:imageId', '/albums/:albumId', '/upload'],
    apiPaths: ['/api/images', '/api/images/upload', '/api/albums', '/api/thumbnails', '/api/editor/save'],
    feedbackMessages: {
      bug: [
        'Upload gets stuck at 99% for big photos.',
        'The crop tool saves the old version of the image.',
        'Thumbnails look blurry on my laptop screen.',
        'The album cover resets after I reorder photos.',
      ],
      confusing: ['Does delete remove the photo from every album?', "What's the difference between Share and Publish?"],
      idea: ['Bulk download an album as a zip file.', 'Let me add captions to images.', 'Sort the gallery by the date the photo was taken.'],
      other: ['Uploads are so much faster now, thanks!', 'Where can I see how much storage I have left?'],
    },
    pickableElements: ['Upload button', 'Crop tool', 'Album cover', 'Thumbnail grid', 'Share menu'],
    errorGroups: [
      { kind: 'error', message: "RangeError: Invalid array length in thumbnail worker", route: '/gallery' },
      { kind: 'http', message: 'POST /api/images/upload failed with 413 Payload Too Large', route: '/upload' },
      { kind: 'http', message: 'POST /api/editor/save failed (no response)', route: '/editor/:imageId' },
      { kind: 'rage-click', message: "Rapid clicks on 'Save crop'", route: '/editor/:imageId' },
      { kind: 'dead-click', message: "Click on 'Set as cover' did nothing", route: '/albums/:albumId' },
      { kind: 'http', source: 'mongo', message: 'GET /api/albums/covers failed with 500 Internal Server Error', route: '/albums/:albumId' },
      { kind: 'error', source: 'extension', message: "Summer extension: TypeError: Cannot read properties of undefined (reading 'src')", route: '/gallery' },
    ],
    aiSubjects: ['Generated caption: beach photo', 'Generated caption: team photo', 'Generated alt text: chart screenshot'],
    aiSuggestions: [
      'A sunset over the sea with a sailboat on the horizon.',
      'Eight people smiling in front of the office.',
      'A bar chart showing monthly sign-ups growing steadily.',
    ],
  },
};


export const SURVEY_QUESTIONS: readonly { question: string; answers: readonly string[] }[] = [
  { question: 'How often did you use the app this week?', answers: ['Every day', 'A few times', 'Once', 'Not at all'] },
  { question: 'How easy was it to use?', answers: ['1', '2', '3', '4', '5'] },
  { question: 'Would you recommend it to a colleague?', answers: ['Yes', 'Maybe', 'No'] },
  { question: 'What should we improve first?', answers: ['Speed', 'Search', 'Design', 'Reliability'] },
];
