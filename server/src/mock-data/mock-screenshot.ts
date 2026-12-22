import type { FeedbackDetail, TrackedAppId } from '@postcard/shared';

const SCREENSHOT_COLORS: Record<TrackedAppId, { header: string; accent: string; background: string }> = {
  summer: { header: '#ffc94a', accent: '#ff4056', background: '#fff8e6' },
  smalltalk: { header: '#14b89a', accent: '#0a7f69', background: '#eefaf6' },
  redbook: { header: '#fa2d2d', accent: '#e00012', background: '#fff2f2' },
  oneshot: { header: '#1c3d8f', accent: '#7950f2', background: '#eef5ff' },
};

/**
 * Draws a fake "screenshot" of the page the feedback was sent from,
 * so the detail view has something to show until real screenshots exist.
 */
export function drawMockScreenshot(feedback: Omit<FeedbackDetail, 'jira'>): string {
  const colors = SCREENSHOT_COLORS[feedback.appId];
  const appName = feedback.appId.charAt(0).toUpperCase() + feedback.appId.slice(1);
  const listRows = [0, 1, 2, 3, 4]
    .map((rowIndex) => `<rect x="24" y="${96 + rowIndex * 56}" width="220" height="40" rx="6" fill="#ffffff"/>`)
    .join('');
  const pickedOutline = feedback.pickedElementsSummary
    ? `<rect x="300" y="300" width="160" height="40" rx="8" fill="none" stroke="${colors.accent}" stroke-width="3" stroke-dasharray="8 5"/>
       <text x="300" y="362" font-size="14" fill="${colors.accent}">${escapeXml(feedback.pickedElementsSummary)}</text>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450" font-family="Segoe UI, Arial, sans-serif">
  <rect width="800" height="450" fill="${colors.background}"/>
  <rect width="800" height="56" fill="${colors.header}"/>
  <text x="24" y="35" font-size="20" font-weight="700" fill="#ffffff">${appName}</text>
  <text x="776" y="35" font-size="14" fill="#ffffff" text-anchor="end">${escapeXml(feedback.reporter.fullName)}</text>
  ${listRows}
  <rect x="276" y="96" width="500" height="180" rx="10" fill="#ffffff"/>
  <rect x="300" y="120" width="300" height="16" rx="4" fill="#e3e3ea"/>
  <rect x="300" y="150" width="420" height="12" rx="4" fill="#ececf2"/>
  <rect x="300" y="172" width="380" height="12" rx="4" fill="#ececf2"/>
  <rect x="300" y="194" width="400" height="12" rx="4" fill="#ececf2"/>
  ${pickedOutline}
  <text x="400" y="430" font-size="12" fill="#9b9bb1" text-anchor="middle">Mock screenshot of ${escapeXml(feedback.route)}</text>
</svg>`;
}

function escapeXml(text: string): string {
  return text.replace(/[<>&"']/g, (character) => `&#${character.charCodeAt(0)};`);
}
