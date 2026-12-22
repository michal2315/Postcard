// A stand-in app for trying postcard-common's Angular side by hand: not part of the package.
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { RouterLink, RouterOutlet, provideRouter } from '@angular/router';
import { PostcardFeedbackWidget, postcardInterceptor, providePostcard } from 'postcard-common/angular';

@Component({
  selector: 'demo-chatroom',
  template: `
    <h1>Chatroom</h1>
    <p>{{ status() }}</p>
    <div style="display: flex; gap: 8px; flex-wrap: wrap">
      <button id="throw" (click)="throwError()">Throw an error</button>
      <button id="fail" (click)="callFailing()">Call a failing API</button>
      <button id="ok" (click)="callOk()">Call a working API</button>
      <button id="dead">Mute group</button>
      <button id="slow" (click)="slow()">Send</button>
    </div>
    <section class="summary" style="margin-top: 24px; padding: 16px; border: 1px solid #ccc; width: 400px">
      <h2>Summary</h2><p>Half the messages are missing here.</p>
    </section>
  `,
})
class ChatroomPage {
  private readonly http = inject(HttpClient);
  protected readonly status = signal('Ready');
  protected throwError(): void {
    const chatroom: { lastMessage?: { text: string } } = {};
    this.status.set(chatroom.lastMessage!.text);
  }
  protected callFailing(): void {
    this.http.get('/api/summaries/169?token=secret').subscribe({ error: () => this.status.set('The API failed') });
  }
  protected callOk(): void {
    this.http.get('/api/ok').subscribe(() => this.status.set('The API answered'));
  }
  protected slow(): void {
    this.status.set(`Sending… ${Date.now()}`);
  }
}

@Component({
  selector: 'demo-root',
  imports: [RouterOutlet, RouterLink, PostcardFeedbackWidget],
  template: `
    <nav style="padding: 12px; background: #e7f3fd"><a routerLink="/chatrooms/6650f1c2a9b4e1d2c3f4a5b6">Ops chat</a></nav>
    <main style="padding: 16px"><router-outlet /></main>
    <postcard-feedback-widget />
  `,
})
class DemoRoot {}

/** Draws a stand-in screenshot; the real apps use html-to-image. */
async function fakeScreenshot(): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 360;
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#e7f3fd';
  context.fillRect(0, 0, 640, 360);
  context.fillStyle = '#1c3d8f';
  context.font = '28px sans-serif';
  context.fillText(`Screenshot of ${location.pathname}`, 24, 60);
  return canvas.toDataURL('image/png');
}

bootstrapApplication(DemoRoot, {
  providers: [
    provideRouter([
      { path: 'chatrooms/:chatroomId', component: ChatroomPage },
      { path: '**', redirectTo: 'chatrooms/6650f1c2a9b4e1d2c3f4a5b6' },
    ]),
    provideHttpClient(withInterceptors([postcardInterceptor])),
    providePostcard({
      project: 'smalltalk',
      environment: 'prd59',
      release: '2026.12.21',
      userMonitorUrl: '/api/event',
      postcardUrl: '',
      getUser: () => ({ email: 'noa@tavor.invalid', displayName: 'Noa Levi', uniqueId: 'u-01' }),
      captureScreenshot: fakeScreenshot,
      // Try another one with ?logo=<address>
      logoUrl: new URLSearchParams(location.search).get('logo') ?? 'logo.svg',
    }),
  ],
}).catch((error: unknown) => console.error(error));
